"""자세를 새 기본으로 굽는다: 관절을 돌려 피부를 옮기고, 엄지와 검지 사이에 접힌 살과 손목의 턱을 편다."""

import numpy as np
import scipy.sparse as sp


def weld(P, eps=1e-3):
    k = np.round(P / eps).astype(np.int64)
    _, inv = np.unique(k, axis=0, return_inverse=True)
    return inv.reshape(-1)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1), t


def vertex_normals(P, F, inv, n):
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    N = np.zeros((n, 3))
    for k in range(3):
        np.add.at(N, inv[F[:, k]], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return N[inv]


def bake(H, q):
    W = H.fk(q)
    P = H.skin(W)
    r = H.r
    T = np.stack([W[i] @ H.IB[i] for i in range(len(W))])
    N = np.zeros_like(r.N)
    for k in range(4):
        N += r.Wt[:, k, None] * np.einsum("nij,nj->ni", T[r.J[:, k]][:, :3, :3], r.N)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    inv = weld(H.P)
    n = inv.max() + 1
    first = np.zeros(n, int)
    first[inv] = np.arange(len(inv))
    Q = P[first]
    F = inv[r.F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    Fw = F[ok]
    E = np.vstack([Fw[:, [0, 1]], Fw[:, [1, 2]], Fw[:, [2, 0]]])
    A = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    A = ((A + A.T) > 0).astype(float)
    D = np.asarray(A.sum(1)).ravel()
    L = sp.diags(1 / np.maximum(D, 1)) @ A
    ix = H.idx
    J = lambda s: W[ix[s]][:3, 3]
    im = J("index-finger-phalanx-proximal")
    tm = J("thumb-phalanx-proximal")
    wr = J("wrist")
    tc = J("thumb-metacarpal")
    ic = J("index-finger-metacarpal")
    # 엄지-검지 사이(물갈퀴): 검지 뿌리 안쪽 ~ 엄지 관절, 그리고 손목 쪽으로 이어지는 골
    a = im * 0.62 + ic * 0.38
    b = tm
    mid = (a + b) / 2
    low = (tc + ic) / 2
    d1, _ = seg_dist(Q, a, b)
    d2, _ = seg_dist(Q, mid, low)
    m = np.maximum(1 - smoothstep(9, 24, d1), 1 - smoothstep(7, 20, d2))
    # 손가락 마디(검지 첫마디, 엄지 끝마디)는 건드리지 않는다
    wt = np.zeros(n)
    own = np.zeros((len(P),))
    for k in range(4):
        for nm in [
            "thumb-phalanx-distal",
            "thumb-tip",
            "index-finger-phalanx-intermediate",
            "index-finger-phalanx-distal",
            "index-finger-tip",
            "middle-finger-phalanx-proximal",
            "middle-finger-phalanx-intermediate",
        ]:
            own += r.Wt[:, k] * (r.J[:, k] == ix[nm])
        own += 0.8 * r.Wt[:, k] * (r.J[:, k] == ix["index-finger-phalanx-proximal"])
    np.maximum.at(wt, inv, own)
    m *= np.clip(1 - 1.6 * wt, 0, 1)
    # 위에서 본 윤곽(손의 바깥쪽)은 지킨다: 엄지 쪽 바깥(-x)으로 갈수록 덜 편다
    m *= 0.35 + 0.65 * smoothstep(-42, -30, Q[:, 0])
    # 손목 등쪽의 작은 턱
    dw = np.linalg.norm(Q - wr, axis=1)
    mw = (1 - smoothstep(18, 44, dw)) * 0.6 * (m < 0.3)
    X = Q.copy()
    for it in range(90):
        X = X + (m * 0.9)[:, None] * (L @ X - X)
    for it in range(24):
        X = X + (mw * 0.7)[:, None] * (L @ X - X)
    P2 = P + (X - Q)[inv]
    Ns = vertex_normals(P2, r.F, inv, n)
    mk = np.clip((np.maximum(m, mw))[inv] * 3, 0, 1)[:, None]
    N2 = N * (1 - mk) + Ns * mk
    N2 /= np.linalg.norm(N2, axis=1, keepdims=True)
    return W, P2, N2
