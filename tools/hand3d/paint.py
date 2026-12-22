"""피부 2K: 마디 주름, 힘줄, 핏줄, 붉은기, 얼룩, 손톱과 손톱 둘레. 색·법선·거칠기(피부 구분 포함)와 반복 피부결 타일을 만든다."""

import subprocess, time
import cv2
import numpy as np
from scipy import ndimage as ndi
from build import load_model
from paths import HERE, OUT, SOURCE
from refine import ZC, sstep
from rig import FN, Hand

S = 2048
t0 = time.time()
m = load_model()
H = Hand()
W = m["W"]
P, N, F, UV, WJ, part, nst, nails = m["P"], m["N"], m["F"], m["UV"], m["Wd"], m["part"], m["nst"], m["nails"]
ix = H.idx
u = UV[F].reshape(-1, 6).astype("<f4")
(OUT / "uv.bin").write_bytes(np.int32(len(u)).tobytes() + u.tobytes())
subprocess.check_call(["cc", "-O2", HERE / "rast.c", "-o", OUT / "rast", "-lm"])
subprocess.check_call([OUT / "rast", OUT / "uv.bin", OUT / "rast.bin", str(S)])
raw = np.fromfile(OUT / "rast.bin", dtype=np.uint8)
T = raw[: S * S * 4].view("<i4").copy()
B = raw[S * S * 4 :].view("<f4").reshape(-1, 2).copy()
ok = np.where(T >= 0)[0]
tr = F[T[ok]]
b1, b2 = B[ok, 0:1], B[ok, 1:2]
b0 = 1 - b1 - b2
interp = lambda A: b0 * A[tr[:, 0]] + b1 * A[tr[:, 1]] + b2 * A[tr[:, 2]]
p = interp(P)
n = interp(N)
n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
wj = lambda *names: interp(sum(WJ[:, ix[x]] for x in names)[:, None])[:, 0]
a3 = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1)
e1 = (UV[F[:, 1]] - UV[F[:, 0]]) * S
e2 = (UV[F[:, 2]] - UV[F[:, 0]]) * S
mpt = np.clip(np.sqrt(a3 / (np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) + 1e-9))[T[ok]], 0.03, 0.6)
pid = part[tr[:, 0]]
nail = pid > 0
st = interp(nst)
print(
    "화소",
    len(ok),
    "mm/화소",
    np.median(mpt[~nail]).round(3),
    "손톱",
    np.median(mpt[nail]).round(3),
    round(time.time() - t0, 1),
)


def noise3(q, seed):
    rng = np.random.default_rng(seed)
    G = rng.random((64, 64, 64), dtype=np.float32)
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(q), np.float32)
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                out += G[(i[:, 0] + a) % 64, (i[:, 1] + b) % 64, (i[:, 2] + c) % 64] * (
                    (f[:, 0] if a else 1 - f[:, 0])
                    * (f[:, 1] if b else 1 - f[:, 1])
                    * (f[:, 2] if c else 1 - f[:, 2])
                ).astype(np.float32)
    return out * 2 - 1


Z = lambda: np.zeros(len(ok), np.float32)
h, red, blanch, vein, crease = Z(), Z(), Z(), Z(), Z()
warp = noise3(p * 0.55, 1)
warp2 = noise3(p * 1.7, 2)


def joint_param(jn, parent):
    M = W[ix[jn]]
    Pn = W[ix[parent]]
    c = M[:3, 3]
    X = M[:3, 0]
    yb = M[:3, 1] + Pn[:3, 1]
    yb /= np.linalg.norm(yb)
    Zb = np.cross(X, yb)
    Zb /= np.linalg.norm(Zb)
    v = p - c
    y, z = v @ yb, v @ Zb
    r = np.hypot(y, z)
    return v @ X, np.arctan2(y, z) * np.clip(r, 5, 14), z, r


def folds(jn, parent, w, span, sp_, amp, k_red, mask):
    x, s, z, r = joint_param(jn, parent)
    near = (z > 0) & (np.abs(x) < w) & (np.abs(s) < span * 2.4) & mask
    if not near.any():
        return
    X, Sg = x[near], s[near]
    den = 1 - 0.55 * (X / w) ** 2
    t = Sg / np.maximum(den, 0.3) + 0.42 * warp[near] + 0.16 * warp2[near]
    env = np.exp(-((t / span) ** 2)) * np.clip(1 - (np.abs(X) / w) ** 3, 0, 1)
    u_ = t / sp_
    fr = np.abs(u_ - np.round(u_))
    val = np.exp(-((fr / 0.17) ** 2))
    depth = 0.55 + 0.45 * np.sin(np.round(u_) * 2.4 + 1.1)
    h[near] += -amp * val * env * depth + 0.10 * amp * env
    crease[near] = np.maximum(crease[near], val * env * depth)
    red[near] = np.maximum(
        red[near],
        k_red * np.exp(-((Sg / (span * 1.35)) ** 2)) * np.clip(1 - (np.abs(X) / (w * 1.05)) ** 2, 0, 1),
    )


for f in FN[1:]:
    seg = wj(f"{f}-phalanx-proximal", f"{f}-phalanx-intermediate", f"{f}-phalanx-distal", f"{f}-tip") > 0.5
    k = 0.86 if f.startswith("pinky") else 1
    folds(
        f"{f}-phalanx-intermediate", f"{f}-phalanx-proximal", 9.2 * k, 5.6 * k, 1.35, 0.26, 0.85, seg & ~nail
    )
    folds(f"{f}-phalanx-distal", f"{f}-phalanx-intermediate", 8.0 * k, 3.2 * k, 1.15, 0.17, 0.55, seg & ~nail)
seg = wj("thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip") > 0.5
folds("thumb-phalanx-distal", "thumb-phalanx-proximal", 10.5, 4.8, 1.45, 0.24, 0.75, seg & ~nail)
# 손등: 힘줄·핏줄·너클
wr = W[ix["wrist"]][:3, 3]
mm = W[ix["middle-finger-phalanx-proximal"]]
ax = mm[:3, 3] - wr
Lh = np.linalg.norm(ax)
ax /= Lh
Zd = W[ix["middle-finger-metacarpal"]][:3, 2]
Zd = Zd - ax * (Zd @ ax)
Zd /= np.linalg.norm(Zd)
Xl = np.cross(ax, Zd)
v = p - wr
al = (v @ ax) / Lh
la = v @ Xl
dors = np.clip((n @ Zd - 0.15) / 0.5, 0, 1)
hand = np.clip(
    wj("wrist", *[f"{f}-metacarpal" for f in FN[1:]], *[f"{f}-phalanx-proximal" for f in FN[1:]]) * 1.3, 0, 1
) * (~nail)
for f in FN[1:]:
    c = W[ix[f"{f}-phalanx-proximal"]][:3, 3] - wr
    a1 = (c @ ax) / Lh
    l1 = c @ Xl
    l0 = l1 * 0.26
    tt = np.clip(al / a1, 0, 1.1)
    dd = np.abs(la - (l0 + (l1 - l0) * tt**0.95))
    h += (
        1.0
        * np.exp(-((dd / 2.3) ** 2))
        * np.clip((al - 0.22) / 0.3, 0, 1)
        * np.clip((a1 * 1.02 - al) / 0.10, 0, 1)
        * dors
        * hand
    ).astype(np.float32)
    x, s, z, r = joint_param(f"{f}-phalanx-proximal", f"{f}-metacarpal")
    red = np.maximum(red, 0.26 * np.exp(-((s / 9.5) ** 2) - (x / 8.5) ** 2) * (z > 0) * hand)
    blanch = np.maximum(blanch, 0.55 * np.exp(-((s / 4.2) ** 2) - (x / 4.6) ** 2) * (z > 0) * hand)
    t = s + 0.5 * warp
    h += (
        -0.05
        * np.exp(-(((np.abs(t / 2.1 - np.round(t / 2.1))) / 0.16) ** 2))
        * np.exp(-((s / 7) ** 2) - (x / 7) ** 2)
        * (z > 0)
        * hand
    ).astype(np.float32)


def polyline(pts):
    global h, vein
    pts = np.array(pts, float)
    pts[:, 0] *= Lh
    q2 = np.c_[al * Lh, la] + np.c_[1.6 * warp, 1.6 * noise3(p * 0.3, 7)]
    dm = np.full(len(q2), 1e9)
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        ab = b - a
        tt = np.clip(((q2 - a) @ ab) / (ab @ ab), 0, 1)
        dm = np.minimum(dm, np.hypot(*(q2 - (a + tt[:, None] * ab)).T))
    h += (0.5 * np.exp(-((dm / 1.55) ** 2)) * dors * hand).astype(np.float32)
    vein = np.maximum(vein, np.exp(-((dm / 2.0) ** 2)) * dors * hand)


for l in (
    [(0.10, -14), (0.30, -11), (0.48, -13), (0.66, -6), (0.90, -9.5)],
    [(0.12, 7), (0.32, 10), (0.52, 7), (0.70, 12), (0.92, 11.5)],
    [(0.48, -13), (0.58, -3), (0.52, 7)],
    [(0.32, 10), (0.5, 20), (0.78, 25), (0.86, 29)],
    [(0.66, -6), (0.74, 4), (0.92, 2)],
):
    polyline(l)
h += 0.10 * noise3(p * 0.22, 11) + 0.035 * noise3(p * 0.9, 12)
# 손톱 둘레: 테두리까지의 거리
rho = np.full(len(ok), 9.0, np.float32)
frn = Z()
prox = Z()
for i, nl in enumerate(nails):
    k = np.where(~nail)[0]
    l = nl.local(p[k])
    k = k[
        (np.hypot(l[:, 0], l[:, 2] - ZC) < nl.w + 4.6)
        & (l[:, 1] > -4)
        & (l[:, 1] < nl.L + 4)
        & (np.abs(l[:, 0]) < nl.w + 8)
        & (
            wj(
                f"{nl.f}-phalanx-distal",
                f"{nl.f}-tip",
                f"{nl.f}-phalanx-intermediate" if i else "thumb-phalanx-proximal",
            )[k]
            > 0.5
        )
    ]
    a, y, _ = nl.param(p[k])
    d, fr = nl.rho(a, y)
    b = d < rho[k]
    rho[k[b]] = d[b]
    frn[k[b]] = fr[b]
    prox[k[b]] = (1 - sstep(nl.y0 + nl.len * 0.12, nl.y0 + nl.len * 0.4, y))[b]
skin = ~nail
cut = np.exp(-((np.clip(rho, 0, None) / 0.55) ** 2)) * skin
h += (-0.05 * np.exp(-(((rho - 1.5 + 0.35 * warp) / 0.28) ** 2)) * prox * skin * (1 - frn)).astype(
    np.float32
)  # 뿌리 살의 가는 주름
full = lambda a, fill=0: (lambda o: (o.__setitem__(ok, a), o.reshape(S, S))[1])(
    np.full(S * S, fill, np.float32)
)
mask = np.zeros(S * S, bool)
mask[ok] = True
mask = mask.reshape(S, S)
near_ = ndi.distance_transform_edt(~mask, return_distances=False, return_indices=True)
spread = lambda img: img[near_[0], near_[1]]
# 손톱판 요철: 아주 약한 세로결
hn = 0.006 * np.sin(
    st[:, 0] * 31 + 1.5 * np.sin(st[:, 0] * 7) + 0.6 * noise3(np.c_[st[:, 0] * 6, st[:, 1] * 2, pid], 31)
)
Hm = spread(full(np.where(nail, hn, h)))
mp = spread(full(mpt))
Hm = cv2.GaussianBlur(Hm, (0, 0), 0.8)
gx = np.gradient(Hm, axis=1) / mp
gy = np.gradient(Hm, axis=0) / mp
pf = spread(full(pid.astype(np.float32)))
seam = (np.abs(np.gradient(pf, axis=1)) + np.abs(np.gradient(pf, axis=0))) > 0
gx[seam] = 0
gy[seam] = 0
nz = 1 / np.sqrt(1 + gx * gx + gy * gy)
nimg = np.clip(np.stack([-gx * nz, -gy * nz, nz], -1) * 127.5 + 127.5, 0, 255).round().astype(np.uint8)
# 색
base = cv2.cvtColor(cv2.imread(str(SOURCE / "skin-base.webp")), cv2.COLOR_BGR2RGB)
base = cv2.resize(base, (S, S), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
lin = np.where(base <= 0.04045, base / 12.92, ((base + 0.055) / 1.055) ** 2.4).astype(np.float32)
# 원본 손톱 자리에 칠해져 있던 붉은 얼룩은 둘레 살색으로 메운다
old = full((((rho < 1.6) & skin)).astype(np.float32)) > 0.5
valid = mask & ~old & (pf == 0)
w_ = valid.astype(np.float32)
num = np.zeros_like(lin)
den = np.zeros((S, S), np.float32)
for sg in (6, 14, 34):
    g = cv2.GaussianBlur(w_, (0, 0), sg * S / 2048)
    a = cv2.GaussianBlur(lin * w_[..., None], (0, 0), sg * S / 2048)
    k = (den < 0.02) & (g > 0.02)
    num[k] = a[k] / g[k][:, None]
    den[k] = g[k]
lf = lin.copy()
lf[old] = num[old]
bl = cv2.GaussianBlur(old.astype(np.float32), (0, 0), 3 * S / 2048)[..., None]
ff = np.where(den[..., None] > 0, num, lin)
lf = lf * (1 - bl) + np.where(old[..., None], lf, ff) * bl
c = lf.reshape(-1, 3)[ok].copy()
soft = cv2.GaussianBlur(lf, (0, 0), S / 1024 * 3.2).reshape(-1, 3)[ok]
c[skin] = 0.25 * c[skin] + 0.75 * soft[skin]
mot = 0.55 * noise3(p * 0.10, 21) + 0.3 * noise3(p * 0.24, 22) + 0.15 * noise3(p * 0.6, 23)


def mul(rgb, k):
    global c
    c = np.where(skin[:, None], c * (1 + (np.array(rgb) - 1) * k[:, None]), c)


mul([1.03, 0.93, 0.90], np.clip(mot, 0, 1))
mul([0.97, 1.02, 1.02], np.clip(-mot, 0, 1))
mul([1.03, 0.84, 0.80], np.clip(red, 0, 1))
mul([1.10, 1.10, 1.07], np.clip(blanch, 0, 1))
mul([0.88, 0.95, 1.02], np.clip(vein, 0, 1) * 0.75)
mul([0.70, 0.52, 0.47], np.clip(crease, 0, 1) * 0.75)
tips = Z()
for f in FN:
    M = W[ix[f"{f}-phalanx-distal"]]
    y = (p - M[:3, 3]) @ M[:3, 1]
    L = np.linalg.norm(W[ix[f"{f}-tip"]][:3, 3] - M[:3, 3])
    tips = np.maximum(
        tips, np.clip((y - 0.45 * L) / (0.55 * L), 0, 1) * (wj(f"{f}-phalanx-distal", f"{f}-tip") > 0.6)
    )
mul([1.04, 0.88, 0.86], tips * 0.6)
mul([1.20, 1.30, 1.38], np.ones(len(ok)))
r_ = np.clip(rho, 0, None)
mul([1.02, 0.86, 0.83], np.exp(-(((r_ - 1.1) / 1.3) ** 2)) * 0.65 * (1 - frn))
mul([0.80, 0.60, 0.55], np.exp(-((np.clip(rho - 0.02, 0, None) / 0.22) ** 2)) * 0.75)
mul(
    [1.05, 1.03, 0.99], np.exp(-(((rho - 0.42) / 0.24) ** 2)) * prox * 0.9
)  # 붉은 살, 틈의 그늘, 뿌리의 얇은 각질
# 손톱: 핏기가 빠진 색으로 칠한다. 평소의 분홍빛은 정점 색이 입히고, 누르면 그 분홍이 빠진다
for i, nl in enumerate(nails):
    on = pid == i + 1
    s, t, rim = st[on].T
    pink = np.array([0.88, 0.715, 0.635])
    pale = np.array([0.89, 0.765, 0.685])
    lun = np.array([0.90, 0.83, 0.765])
    white = np.array([0.88, 0.83, 0.755])
    cc = pink + (pale - pink) * np.clip(np.abs(s) ** 2.4 * 0.55, 0, 1)[:, None]
    q_ = t - (0.02 + 0.23 * np.sqrt(np.clip(1 - (s / 0.74) ** 2, 0, 1)))
    cc = cc + (lun - cc) * (nl.lun * 0.62 * (1 - sstep(-0.035, 0.05, q_)) * (np.abs(s) < 0.76))[:, None]
    fe = 1.0 - 1.15 / nl.len + 0.012 * np.sin(s * 5 + i) - 0.018 * (1 - s**2)
    band = np.exp(-(((t - fe + 0.055) / 0.032) ** 2))
    cc = cc * (1 - band[:, None] * np.array([0.02, 0.10, 0.10]))
    cc = cc + (white - cc) * (sstep(-0.010, 0.012, t - fe) * 0.92)[:, None]
    cc *= (
        1
        + 0.018 * noise3(np.c_[s * 9, t * 1.6, np.full(len(s), i * 3.0)], 41)
        + 0.012 * noise3(np.c_[s * 22, t * 2.2, np.full(len(s), i * 3.0)], 42)
    )[:, None]
    cc *= 1 - 0.10 * sstep(0.86, 1.0, np.abs(s))[:, None]
    cc = np.where((rim > 0.5)[:, None], np.array([0.80, 0.735, 0.655]), cc)
    c[on] = cc
out = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)
cimg = (
    np.clip(spread(np.stack([full(out[:, k]) for k in range(3)], -1)) * 255, 0, 255).round().astype(np.uint8)
)
ro = 0.60 - 0.10 * np.clip(red, 0, 1) - 0.05 * tips + 0.06 * np.clip(mot, -1, 1) + 0.12 * crease - 0.08 * cut
ro = np.where(nail, 0.27 + 0.03 * noise3(np.c_[st[:, 0] * 8, st[:, 1] * 8, pid], 51), ro)
orm = (
    np.stack(
        [np.full((S, S), 255, np.float32), spread(full(ro * 255)), spread(full(np.where(nail, 0, 255)))], -1
    )
    .clip(0, 255)
    .round()
    .astype(np.uint8)
)
for f, im in (("color", cimg), ("normal", nimg), ("orm", orm)):
    cv2.imwrite(str(OUT / f"hand-{f}.png"), cv2.cvtColor(im, cv2.COLOR_RGB2BGR))
print("끝", round(time.time() - t0, 1))
