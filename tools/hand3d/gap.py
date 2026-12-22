"""두 살 표면 사이의 진짜 거리: 점에서 삼각형까지의 가장 가까운 자리를 구하고, 그 자리의 법선으로 안팎을 가린다"""

import numpy as np
from scipy.spatial import cKDTree


def closest(p, a, b, c):
    """점 p(n,3)에서 삼각형 abc(n,3씩)까지 가장 가까운 자리의 무게중심 좌표(Ericson, Real-Time Collision Detection 5.1.5)"""
    ab, ac, ap = b - a, c - a, p - a
    dot = lambda x, y: (x * y).sum(-1)
    d1, d2 = dot(ab, ap), dot(ac, ap)
    bp = p - b
    d3, d4 = dot(ab, bp), dot(ac, bp)
    cp = p - c
    d5, d6 = dot(ab, cp), dot(ac, cp)
    vc = d1 * d4 - d3 * d2
    vb = d5 * d2 - d1 * d6
    va = d3 * d6 - d5 * d4
    e = 1e-12
    den = va + vb + vc
    den = np.where(np.abs(den) < e, e, den)
    v = vb / den
    w = vc / den
    U = np.stack([1 - v - w, v, w], -1)

    def put(m, x):
        U[m] = x[m]

    o = np.zeros_like(v)
    i = np.ones_like(v)
    s = lambda x, y, z: np.stack([x, y, z], -1)
    div = lambda x, y: x / np.where(np.abs(y) < e, e, y)
    t = np.clip(div(d4 - d3, (d4 - d3) + (d5 - d6)), 0, 1)
    put((va <= 0) & (d4 - d3 >= 0) & (d5 - d6 >= 0), s(o, 1 - t, t))
    t = np.clip(div(d2, d2 - d6), 0, 1)
    put((vb <= 0) & (d2 >= 0) & (d6 <= 0), s(1 - t, o, t))
    t = np.clip(div(d1, d1 - d3), 0, 1)
    put((vc <= 0) & (d1 >= 0) & (d3 <= 0), s(1 - t, t, o))
    put((d6 >= 0) & (d5 <= d6), s(o, o, i))
    put((d3 >= 0) & (d4 <= d3), s(o, i, o))
    put((d1 <= 0) & (d2 <= 0), s(i, o, o))
    return U


class Surface:
    """손가락 하나의 표면. verts는 전체 정점 번호, F는 전체 삼각형"""

    def __init__(s, verts, F, n):
        own = np.zeros(n, bool)
        own[verts] = True
        s.F = F[own[F].all(1)]
        at = np.full(n, -1)
        at[verts] = np.arange(len(verts))
        s.T = at[s.F]
        o = np.argsort(s.T.ravel(), kind="stable")
        v = s.T.ravel()[o]
        tri = o // 3
        cnt = np.bincount(v, minlength=len(verts))
        k = cnt.max()
        s.ring = np.full((len(verts), k), -1)
        pos = np.concatenate([np.arange(c) for c in cnt]) if len(v) else []
        s.ring[v, pos] = tri


def signed(P, X, N, S, reach=6.0, near=5):
    """점 P에서 표면 S(정점 X, 법선 N)까지의 부호 있는 거리. 멀리 있는 점은 inf"""
    d, i = cKDTree(X).query(P, k=near, distance_upper_bound=reach)
    ok = np.where(np.isfinite(d[:, 0]))[0]
    out = np.full(len(P), np.inf)
    foot = np.zeros((len(P), 3))
    if not len(ok):
        return out, foot
    i = np.where(np.isfinite(d[ok]), i[ok], i[ok][:, :1])
    T = S.ring[i].reshape(len(ok), -1)
    q = np.repeat(np.arange(len(ok)), T.shape[1])
    T = T.ravel()
    m = T >= 0
    q, T = q[m], T[m]
    key = np.unique(q * (len(S.T) + 1) + T)
    q, T = key // (len(S.T) + 1), key % (len(S.T) + 1)
    t = S.T[T]
    U = closest(P[ok][q], X[t[:, 0]], X[t[:, 1]], X[t[:, 2]])
    f = (U[:, :, None] * X[t]).sum(1)
    nn = (U[:, :, None] * N[t]).sum(1)
    v = P[ok][q] - f
    dd = np.linalg.norm(v, axis=1)
    o = np.lexsort((dd, q))
    first = np.r_[True, q[o][1:] != q[o][:-1]]
    b = o[first]
    sg = np.where((v[b] * nn[b]).sum(1) < 0, -1, 1)
    out[ok[q[b]]] = dd[b] * sg
    foot[ok[q[b]]] = f[b]
    return out, foot
