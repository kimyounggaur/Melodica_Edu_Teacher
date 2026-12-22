"""오른손 모형 만들기: 자세를 새 기본으로 굽고 → 손톱·손끝을 다듬고 → 눌림 모양(모프)과 그늘을 계산해 묶는다."""

import pickle, time
import numpy as np
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from bake import bake
from keyboard import key_depth
from paths import OUT
from pose import load_pose, solve_press
from refine import nail_plate, refine, sstep, weld, welded_normals
from rig import FN, Hand, softlow

SQUASH = 0.9  # 다 눌렀을 때 손끝 살이 눌리는 두께(mm)
NAIL_UV = {
    f: (0.012 + 0.1 * i, 0.012, 0.092, 0.11) for i, f in enumerate(FN)
}  # 손톱을 놓을 텍스처 자리(왼쪽 위 빈 곳)


def skinning(H, W0, W1, P, Wd):
    T = np.stack([W1[i] @ np.linalg.inv(W0[i]) for i in range(len(W0))])
    A = np.einsum("vj,jab->vab", Wd, T)
    return np.einsum("vab,vb->va", A, np.c_[P, np.ones(len(P))])[:, :3], A[:, :3, :3]


def ao_of(P, N, F, inv, rays=384, maxd=60.0):
    RI = RayMeshIntersector(trimesh.Trimesh(P, F, process=False))
    occ = np.zeros(len(P))
    u = (np.arange(rays) + 0.5) / rays
    ph = np.pi * (1 + 5**0.5) * np.arange(rays)
    rad = np.sqrt(u)
    loc = np.c_[rad * np.cos(ph), rad * np.sin(ph), np.sqrt(1 - u)]
    up = np.where(abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    T = np.cross(up, N)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    B = np.cross(N, T)
    o = P + N * 0.12
    for k in range(rays):
        d = T * loc[k, 0] + B * loc[k, 1] + N * loc[k, 2]
        _, ir, hit = RI.intersects_id(o, d, multiple_hits=False, return_locations=True)
        occ[ir] += np.clip(1 - np.linalg.norm(hit - o[ir], axis=1) / maxd, 0, 1) ** 0.6
    ao = 1 - occ / rays
    n = inv.max() + 1
    s = np.zeros(n)
    c = np.zeros(n)
    np.add.at(s, inv, ao)
    np.add.at(c, inv, 1)
    return (s / c)[inv]


def build(q):
    H = Hand()
    W, P, N = bake(H, q)
    r = H.r
    ix = H.idx
    tips = [softlow(H.skin(W, H.tipv[f])) for f in FN]
    M, nails = refine(H, W, P, N, r.UV, r.F, r.J, r.Wt, tips)
    Na, wa = M.N[:, 3:6], M.N[:, 6]
    M.N = M.N[:, :3]
    inv = weld(M.P)
    G = welded_normals(M.P, M.F, inv)
    l = np.zeros(len(M.P))
    for n in nails:
        a, y, rr = n.param(M.P)
        rho, _ = n.rho(a, y)
        k = (rr < n.w + 4.6) & (np.abs(a) < n.w + 7) & (y > -2) & (y < n.L + 4)
        l = np.maximum(l, np.where(k, 1 - sstep(2.6, 4.2, rho), 0))
    Ns = M.N * (1 - l[:, None]) + G * l[:, None]
    Ns = Ns * (1 - wa[:, None]) + Na * wa[:, None]
    Ns /= np.linalg.norm(Ns, axis=1, keepdims=True)
    V = [M.P]
    NN = [Ns]
    UV = [M.UV]
    F = [M.F]
    Wd = [M.Wd]
    part = [np.zeros(len(M.P), int)]
    nst = [np.zeros((len(M.P), 3))]
    o = len(M.P)
    for i, n in enumerate(nails):
        v, f, s, t, rim = nail_plate(n)
        iv = weld(v)
        w = np.zeros((len(v), len(r.names)), np.float32)
        w[:, ix[f"{n.f}-phalanx-distal"]] = 1
        x0, y0, ww, hh = NAIL_UV[n.f]
        # 끝 단면은 텍스처에서도 끝에 이어 붙인다
        tt = np.where(rim > 0, 1.0 + 0.03 * rim, np.clip(t, -0.08, 1.0))
        UV.append(np.c_[x0 + ww * (0.5 + 0.46 * s), y0 + hh * (0.07 + 0.78 * tt)])
        V.append(v)
        NN.append(welded_normals(v, f, iv))
        F.append(f + o)
        Wd.append(w)
        part.append(np.full(len(v), i + 1))
        nst.append(np.c_[s, t, rim])
        o += len(v)
    V, NN, UV, F, Wd, part, nst = [
        np.vstack(a) if np.ndim(a[0]) > 1 else np.concatenate(a) for a in (V, NN, UV, F, Wd, part, nst)
    ]
    inv = weld(V)
    ao = ao_of(V, NN, F, inv)
    print("정점", len(V), "삼각형", len(F), "AO", ao.min().round(2), ao.max().round(2))
    return dict(
        H=H, q=q, W=W, P=V, N=NN, UV=UV, F=F, Wd=Wd, part=part, nst=nst, ao=ao, nails=nails, tips=tips
    )


def presses(m):
    """손가락마다: 다 눌렀을 때의 뼈 자세와, 그때 살이 눌리는 모양. 뼈는 건반보다 SQUASH 만큼 더 내려가고 그만큼 살이 옆으로 퍼진다"""
    H, q, W = m["H"], m["q"], m["W"]
    out = []
    for i, f in enumerate(FN):
        c0 = m["tips"][i]
        depth = key_depth(c0[2])
        qq, _, c1, _ = solve_press(H, q, i, depth - SQUASH)
        W1 = H.fk(qq)
        X, A = skinning(H, W, W1, m["P"], m["Wd"])
        own = m["Wd"][:, [H.idx[k] for k in H.idx if k.startswith(f)]].sum(1) > 0.6
        pl = c1[1] + SQUASH + 0.03  # 눌린 건반의 윗면
        d = np.zeros_like(X)
        pen = pl - X[:, 1]
        c = np.array([c1[0], c1[2]])
        R = X[:, [0, 2]] - c
        rad = np.linalg.norm(R, axis=1) + 1e-9
        hit = own & (pen > -2.6) & (rad < 11)
        a = max(np.sqrt((rad[own & (pen > 0)] ** 2).max()) if (own & (pen > 0)).any() else 3.0, 3.0)
        # 닿은 면은 평평하게, 가장자리는 부드럽게 이어진다
        k = 0.55
        sq = np.where(pen > -2.6, 0.5 * (pen + np.sqrt(pen * pen + k * k)), 0) * (1 - sstep(1.2, 2.6, -pen))
        d[hit, 1] = sq[hit]
        # 밀려난 살은 둘레로 퍼진다(부피 유지 어림)
        b = (
            0.62
            * SQUASH
            * np.exp(-(((rad - a * 1.08) / (a * 0.55)) ** 2))
            * np.exp(-np.clip(X[:, 1] - pl, 0, None) / 3.4)
        )
        d[hit, 0] += (R[:, 0] / rad * b)[hit]
        d[hit, 2] += (R[:, 1] / rad * b)[hit]
        d[m["part"] > 0] *= 0
        D = np.linalg.solve(A, d[:, :, None])[:, :, 0]
        out.append(dict(W=W1, D=D, c0=c0, c1=c1, depth=depth, plane=pl, qq=qq))
        lo = (X + d)[own & (m["part"] == 0)][:, 1].min()
        print(
            f"{f:14s} 쉬는 높이 {c0[1]:.2f} 눌림 {depth:.2f} 살 두께 {pen[own].max():.2f} 닿는 면 {2*a:.1f}mm 가장 낮은 점 {lo-pl:+.2f}"
        )
    return out


def colours(m, pr):
    """정점 색: 그늘(붉은 쪽으로 어두워진다) × 핏기. 누르면 손톱과 손끝의 핏기가 빠져 하얘진다"""
    ao = m["ao"]
    k = np.minimum(1, 0.22 + 0.86 * ao**0.8)[:, None]
    dark = np.array([0.46, 0.22, 0.17])
    shade = dark + (1 - dark) * k
    rest = np.ones((len(ao), 3))
    m["dcol"] = []
    press = []
    for i, n in enumerate(m["nails"]):
        on = m["part"] == i + 1
        s, t, rim = m["nst"][on].T
        fr = rim > 0
        rest[on] = np.where(fr[:, None], [0.97, 0.95, 0.93], [0.955, 0.665, 0.655])
        tgt = np.ones((len(ao), 3)) * rest
        far = sstep(0.30, 0.72, t) * (1 - 0.25 * s**2)
        warm = sstep(0.02, 0.30, t) * (1 - sstep(0.34, 0.62, t))
        tgt[on] = np.where(
            fr[:, None],
            rest[on],
            rest[on]
            + (np.array([1.0, 0.965, 0.95]) - rest[on]) * far[:, None]
            - np.array([0.0, 0.07, 0.06]) * warm[:, None],
        )
        press.append(tgt)
    for i, n in enumerate(m["nails"]):
        own = m["Wd"][:, m["H"].idx[f"{n.f}-phalanx-distal"]] + m["Wd"][:, m["H"].idx[f"{n.f}-tip"]]
        e = np.linalg.norm(m["P"] - m["tips"][i], axis=1)
        z = np.clip(1 - e / 9.5, 0, 1) ** 0.8 * (own > 0.5) * (m["part"] == 0)
        rest *= 1 - (z[:, None] * np.array([0.0, 0.075, 0.085]))
        press[i] = np.where(
            (m["part"] == i + 1)[:, None], press[i], rest * (1 + z[:, None] * np.array([0.0, 0.10, 0.105]))
        )
    m["col"] = shade * rest
    for i in range(5):
        m["dcol"].append(np.clip(shade * press[i], 0, 1) - m["col"])
    neg = min(float(x.min()) for x in m["dcol"])
    m["dcol"] = [np.clip(x, 0, None) for x in m["dcol"]]
    print("핏기 변화 최대", round(max(float(x.max()) for x in m["dcol"]), 3), "잘린 음수", round(neg, 3))


def load_model():
    return pickle.loads((OUT / "model.pkl").read_bytes())


if __name__ == "__main__":
    t0 = time.time()
    m = build(load_pose()[1])
    pr = presses(m)
    colours(m, pr)
    m.pop("H")
    m["press"] = pr
    (OUT / "model.pkl").write_bytes(pickle.dumps(m))
    print(round(time.time() - t0, 1), "s")
