"""손가락 겹침·이웃 건반·검은건반 간섭을 모든 순간에서 잰다. 단위 mm, 음수면 파고든 것."""

import hashlib, json, time
import numpy as np
from scipy.spatial.transform import Rotation as Ro, Slerp
from build import load_model
from gap import Surface, signed
from keyboard import BLACK_HEIGHT, BLACK_WIDTH, BLACK_X, FRONT, KEY
from paths import ASSET, HERE, OUT
from refine import top4
from rig import FN, Hand


class Poser:
    def __init__(s, m):
        s.m = m
        s.H = Hand()
        H = s.H
        s.names = [n.replace("R_", "") for n in H.r.names]
        s.par = H.r.par
        W = m["W"]
        s.IB = [np.linalg.inv(w) for w in W]
        s.J, s.w = top4(m["Wd"])
        loc = lambda W: [W[i] if p < 0 else np.linalg.inv(W[p]) @ W[i] for i, p in enumerate(s.par)]
        s.rest = loc(W)
        s.order = []
        while len(s.order) < len(s.par):
            s.order += [i for i, p in enumerate(s.par) if i not in s.order and (p < 0 or p in s.order)]
        s.press = []
        for i, f in enumerate(FN):
            L = loc(m["press"][i]["W"])
            ids = [k for k, n in enumerate(s.names) if n.startswith(f) and not n.endswith("tip")]
            s.press.append(
                [(k, Slerp([0, 1], Ro.from_matrix([s.rest[k][:3, :3], L[k][:3, :3]]))) for k in ids]
            )
        c = [(p["c0"][1], p["c1"][1]) for p in m["press"]]
        s.touch = [a / (a - b) for a, b in c]

    def contact(s, i, t):
        return min(1.0, max(0.0, (t - s.touch[i]) / (1 - s.touch[i])))

    def pose(s, p, verts, normals=False):
        L = [x.copy() for x in s.rest]
        for i in range(5):
            t = p[i + 1]
            if t == 0:
                continue
            for k, sl in s.press[i]:
                a = s.rest[k][:3, :3]
                if 0 <= t <= 1:
                    R = sl(t).as_matrix()
                else:
                    d = Ro.from_matrix(a.T @ sl(1).as_matrix()).as_rotvec()
                    R = a @ Ro.from_rotvec(d * t).as_matrix()
                L[k][:3, :3] = R
        W = [None] * len(L)
        for i in s.order:
            W[i] = L[i] if s.par[i] < 0 else W[s.par[i]] @ L[i]
        T = np.stack([W[i] @ s.IB[i] for i in range(len(W))])
        P = s.m["P"][verts].copy()
        for i in range(5):
            k = s.contact(i, p[i + 1])
            if k > 0:
                P += k * s.m["press"][i]["D"][verts]
        A = np.einsum("vk,vkab->vab", s.w[verts], T[s.J[verts]])
        X = np.einsum("vab,vb->va", A[:, :3, :3], P) + A[:, :3, 3]
        return (X, np.einsum("vab,vb->va", A[:, :3, :3], s.m["N"][verts])) if normals else X


def finger_vertices(m, H):
    out = []
    for f in FN:
        names = [f"{f}-phalanx-distal", f"{f}-tip"] + ([f"{f}-phalanx-intermediate"] if f != "thumb" else [])
        w = m["Wd"][:, [H.idx[n] for n in names]].sum(1)
        k = w > 0.5
        pr = H.idx[f"{f}-phalanx-proximal"]
        M = m["W"][pr]
        nx = m["W"][H.idx[f"{f}-phalanx-intermediate" if f != "thumb" else f"{f}-phalanx-distal"]][:3, 3]
        L = np.linalg.norm(nx - M[:3, 3])
        y = (m["P"] - M[:3, 3]) @ M[:3, 1]
        k |= (m["Wd"][:, pr] > 0.5) & (y > 0.5 * L)
        out.append(np.where(k)[0])
    return out


NAMES = ["엄지", "검지", "중지", "약지", "새끼"]
PAIRS = [(0, 1), (0, 2), (1, 2), (2, 3), (3, 4)]
REACH = 9.0  # 이보다 먼 손가락은 재지 않고 이 값으로 적는다(mm)
KEY_GAP = 0.35  # 흰건반 사이 틈의 절반


def finger_gap(X, surfaces, a, b):
    """두 손가락의 살 표면 사이의 거리. 파고들었으면 음수"""
    there, _ = signed(X[a][0], *X[b], surfaces[b], REACH)
    back, _ = signed(X[b][0], *X[a], surfaces[a], REACH)
    return float(min(there.min(), back.min(), REACH))


def main():
    m = load_model()
    S = Poser(m)
    fingers = finger_vertices(m, S.H)
    surfaces = [Surface(v, m["F"], len(m["P"])) for v in fingers]
    source = json.loads((OUT / "moments.json").read_text())  # tests/unit/hand3d-moments.test.ts 가 앱의 움직임 규칙에서 뽑는다
    moments = {}
    for f in source["moments"]:
        moments.setdefault(tuple(np.round(f["p"], 3)), f)
    far = (9e9, "")
    finger = {p: far for p in PAIRS}
    side = idle = far
    black = {k: far for k in BLACK_X}
    t0 = time.time()
    for f in moments.values():
        X = [S.pose(f["p"], v, True) for v in fingers]
        for a, b in PAIRS:
            finger[a, b] = min(finger[a, b], (finger_gap(X, surfaces, a, b), f["tag"]))
        if f["lift"] >= 0.05:
            continue  # 손을 든 동안에는 건반과 닿을 일이 없다
        for i in range(5):
            P = X[i][0]
            if S.contact(i, f["p"][i + 1]) > 0:
                low = P[P[:, 1] < -0.05]
                if len(low):
                    room = KEY / 2 - KEY_GAP - np.abs(low[:, 0] - (i - 2) * KEY).max()
                    side = min(side, (float(room), f["tag"]))
            else:
                idle = min(idle, (float(P[:, 1].min()), f"{f['tag']} 손{i + 1}"))
            q = P[(P[:, 2] < 2 - FRONT) & (P[:, 1] < BLACK_HEIGHT)]
            for name, xs in BLACK_X.items() if len(q) else ():
                for x in xs:
                    room = np.maximum(np.abs(q[:, 0] - x) - BLACK_WIDTH / 2, q[:, 2] + FRONT).min()
                    black[name] = min(black[name], (float(room), f["tag"]))
    print(len(moments), "가지 자세", round(time.time() - t0, 1), "s")
    for (a, b), (gap, tag) in finger.items():
        print(f"  {NAMES[a]}-{NAMES[b]} 가장 가까울 때 {gap:.2f}mm ({tag})")
    print("  누른 손가락과 옆 건반 사이", side)
    print("  누르지 않은 손가락의 가장 낮은 높이", idle)
    print("  검은건반까지", black)
    result = {
        "file": ASSET.name,
        "sha256": hashlib.sha256(ASSET.read_bytes()).hexdigest(),
        "motion_sha256": source["motion_sha256"],  # 이 순간들을 만든 움직임 규칙. 지금 규칙과 다르면 시험이 빨개진다
        "poses": len(moments),
        "finger_gap_mm": {f"{a + 1}-{b + 1}": round(gap, 2) for (a, b), (gap, _) in finger.items()},
        "side_key_gap_mm": round(side[0], 2),
        "idle_height_mm": round(idle[0], 2),
        "black_key_gap_mm": {name: round(gap, 2) for name, (gap, _) in black.items()},
    }
    (HERE / "check.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
