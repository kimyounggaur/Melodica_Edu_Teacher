"""손 메시 다듬기: 원본 손톱 껍질을 떼고, 손톱 둘레와 손끝을 촘촘히 나눈 뒤 손톱판과 손톱 주름을 새로 만든다. 단위 mm."""

import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components
from rig import FN

# 손톱 치수: 길이(뿌리~끝), 반너비(살 위를 따라 잰 값), 손끝에서 손톱 끝까지, 뿌리 반달 크기
NAIL = {
    "thumb": dict(len=14.2, w=7.1, gap=3.5, lun=1.0),
    "index-finger": dict(len=11.4, w=5.5, gap=3.0, lun=0.75),
    "middle-finger": dict(len=12.0, w=5.7, gap=3.0, lun=0.75),
    "ring-finger": dict(len=11.2, w=5.3, gap=2.9, lun=0.5),
    "pinky-finger": dict(len=9.2, w=4.4, gap=2.7, lun=0.25),
}
ZC = -1.5
RS = 7.0
ROUND = 0.34
EXP = 2.3  # 손가락 단면 중심, 펼친 너비 환산 반지름, 뿌리 쪽 둥근 구간, 둥글기


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def weld(P, eps=1e-3):
    return np.unique(np.round(P / eps).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)


def welded_normals(P, F, inv):
    n = inv.max() + 1
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    N = np.zeros((n, 3))
    for k in range(3):
        np.add.at(N, inv[F[:, k]], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return N[inv]


class Nail:
    """한 손가락의 손톱 좌표계. 펼친 너비 s, 손가락 방향 y, 살 바깥 방향 r"""

    def __init__(s, f, M, L):
        s.f = f
        s.M = M
        s.L = L
        c = NAIL[f]
        s.w = c["w"]
        s.y1 = L - c["gap"]
        s.y0 = s.y1 - c["len"]
        s.len = c["len"]
        s.lun = c["lun"]
        s.outline()

    def local(s, X):
        return (X - s.M[:3, 3]) @ s.M[:3, :3]

    def world(s, X):
        return X @ s.M[:3, :3].T + s.M[:3, 3]

    def param(s, X):
        l = s.local(X)
        th = np.arctan2(l[:, 0], l[:, 2] - ZC)
        return th * RS, l[:, 1], np.hypot(l[:, 0], l[:, 2] - ZC)

    def point(s, a, y, r):
        th = a / RS
        return s.world(np.c_[r * np.sin(th), y, r * np.cos(th) + ZC])

    def back(s, xi):
        return s.y0 + s.len * ROUND * (1 - (1 - np.abs(xi).clip(0, 1) ** EXP) ** (1 / EXP))  # 뿌리 쪽 경계선

    def front(s, xi):
        return s.y1 - 0.95 * np.abs(xi) ** 2.2  # 자른 끝 경계선

    def outline(s):
        xi = np.sin(np.linspace(-np.pi / 2, np.pi / 2, 81))
        a = np.c_[xi * s.w, s.back(xi)]
        b = np.c_[xi[::-1] * s.w, s.front(xi[::-1])]
        s.poly = np.vstack([a, b])
        s.nb = len(a)

    def rho(s, a, y):
        """손톱 테두리까지의 부호 있는 거리(바깥 +)와, 가장 가까운 테두리가 자른 끝 쪽인지(0~1)"""
        Q = np.c_[a, y]
        p = s.poly
        p2 = np.roll(p, -1, 0)
        best = np.full(len(Q), 1e9)
        for k in range(len(p)):
            ab = p2[k] - p[k]
            L2 = ab @ ab
            if L2 < 1e-12:
                continue
            t = np.clip(((Q - p[k]) @ ab) / L2, 0, 1)
            best = np.minimum(best, np.hypot(*(Q - (p[k] + t[:, None] * ab)).T))
        xi = np.abs(a) / s.w
        inside = (xi < 1) & (y > s.back(xi)) & (y < s.front(xi))
        return np.where(inside, -best, best), sstep(s.y0 + s.len * 0.60, s.y0 + s.len * 0.93, y)

    @staticmethod
    def basis(th, t):
        return np.stack([th ** (2 * i) * t**j for i in range(3) for j in range(4)], 1)

    def rfit(s, a, y):
        return s.basis(np.asarray(a) / RS, (np.asarray(y) - s.y0) / s.len) @ s.coef

    def surface(s, a, y):
        return s.rfit(np.clip(a, -s.w - 1, s.w + 1), np.clip(y, s.y0 - 2, s.y1 + 0.3))

    def fold(s, a, y):
        """손톱 둘레 살의 높낮이(mm). 손톱 밑으로는 꺼지고, 뿌리는 얇은 살, 옆은 도톰하다가 끝으로 갈수록 사라진다"""
        rho, fr = s.rho(a, y)
        t = (y - s.y0) / s.len
        amp = (0.34 + 0.10 * sstep(0.12, 0.32, t)) * (1 - 0.85 * sstep(0.36, 0.80, t))
        side = np.where(
            rho < 0.5,
            -0.85 + (amp + 0.85) * sstep(-0.42, 0.5, rho),
            amp * np.exp(-(((rho - 0.5) / 1.15) ** 2)),
        )
        free = np.where(
            rho < -0.10, -0.85 + 0.55 * sstep(-0.60, -0.10, rho), -0.30 * (1 - sstep(-0.10, 1.5, rho))
        )
        return side * (1 - fr) + free * fr  # 자른 끝은 손끝 살보다 조금 안쪽에서 살 위로 드러난다

    def fit(s, X):
        """손톱 자리의 살 표면을 매끈한 곡면 r(각도, y)으로 맞춘다"""
        a, y, r = s.param(X)
        m = (np.abs(a) < s.w + 2.2) & (y > s.y0 - 3.2) & (y < s.y1 + 0.6)
        th = a[m] / RS
        t = (y[m] - s.y0) / s.len
        A = s.basis
        c, *_ = np.linalg.lstsq(
            np.vstack([A(th, t), np.eye(12) * 0.02]), np.r_[r[m], np.zeros(12)], rcond=None
        )
        s.coef = c
        return np.abs(A(th, t) @ c - r[m]).mean()


class Mesh:
    def __init__(s, P, N, UV, F, Wd):
        s.P, s.N, s.UV, s.F, s.Wd = P, N, UV, F, Wd

    def keep(s, face_mask):
        F = s.F[face_mask]
        u, i = np.unique(F, return_inverse=True)
        return Mesh(s.P[u], s.N[u], s.UV[u], i.reshape(-1, 3), s.Wd[u])

    def clip(s, side):
        """side<=0 인 쪽만 남기고 경계의 삼각형을 평면에서 반듯하게 자른다"""
        A = [s.P, s.N, s.UV, s.Wd]
        new = []
        cache = {}
        out = []

        def cross(i, j):
            k = (min(i, j), max(i, j))
            if k not in cache:
                i, j = k
                cache[k] = len(s.P) + len(new)
                new.append((i, j, side[i] / (side[i] - side[j])))
            return cache[k]

        n = (side[s.F] <= 0).sum(1)
        out.append(s.F[n == 3])
        for f in s.F[(n == 1) | (n == 2)]:
            r = next(
                r
                for r in range(3)
                if (side[f[r]] <= 0) == (n_ := (side[f] <= 0).sum() == 1)
                and ((side[f[(r + 1) % 3]] <= 0) != n_)
                and ((side[f[(r + 2) % 3]] <= 0) != n_)
            )
            a, b, c = f[r], f[(r + 1) % 3], f[(r + 2) % 3]
            p, q = cross(a, b), cross(a, c)
            out.append(np.array([[a, p, q]] if n_ else [[p, b, c], [p, c, q]]))
        i, j, t = (np.array(v) for v in zip(*new))
        i = i.astype(int)
        j = j.astype(int)
        t = t[:, None]
        s.P, s.N, s.UV, s.Wd = [np.vstack([x, x[i] * (1 - t) + x[j] * t]) for x in A]
        s.N /= np.linalg.norm(s.N, axis=1, keepdims=True)
        s.F = np.vstack(out)
        return s.keep(np.ones(len(s.F), bool))

    def split(s, target, rounds=8):
        """변이 목표 길이보다 길면 가운데를 나눈다. 새 점은 법선을 따라 휘어진 곡선 위에 놓아 각이 지지 않게 한다"""
        for _ in range(rounds):
            F = s.F
            E = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
            ue, ie = np.unique(E, axis=0, return_inverse=True)
            ie = ie.reshape(-1)
            a, b = ue.T
            mid = (s.P[a] + s.P[b]) / 2
            # 이음매 양쪽이 같은 결정을 하도록 위치로 묶는다
            # 가운데만 보면 한쪽 끝만 촘촘한 구역에 걸친 긴 변을 놓친다: 변을 따라 여러 곳에서 가장 짧은 목표를 쓴다
            ln = np.linalg.norm(s.P[a] - s.P[b], axis=1)
            tg = np.min(
                [
                    target(s.P[a] + (s.P[b] - s.P[a]) * k) * w
                    for k, w in ((0.0, 1.7), (0.2, 1.15), (0.5, 1.0), (0.8, 1.15), (1.0, 1.7))
                ],
                0,
            )
            lng = ln > tg * 1.3
            if not lng.any():
                break
            d = s.P[b] - s.P[a]
            m = (
                mid
                - ((d * s.N[a]).sum(1, keepdims=True) * s.N[a] - (d * s.N[b]).sum(1, keepdims=True) * s.N[b])
                / 8
            )
            new = -np.ones(len(ue), int)
            new[lng] = len(s.P) + np.arange(lng.sum())
            nn = s.N[a] + s.N[b]
            nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
            s.P = np.vstack([s.P, m[lng]])
            s.N = np.vstack([s.N, nn[lng]])
            s.UV = np.vstack([s.UV, ((s.UV[a] + s.UV[b]) / 2)[lng]])
            s.Wd = np.vstack([s.Wd, ((s.Wd[a] + s.Wd[b]) / 2)[lng]])
            n = len(F)
            e = [new[ie[:n]], new[ie[n : 2 * n]], new[ie[2 * n :]]]
            out = []
            for t in range(n):
                v = F[t]
                x = [e[0][t], e[1][t], e[2][t]]
                k = [i for i in range(3) if x[i] >= 0]
                if not k:
                    out.append(v)
                elif len(k) == 3:
                    out += [(v[0], x[0], x[2]), (x[0], v[1], x[1]), (x[2], x[1], v[2]), (x[0], x[1], x[2])]
                elif len(k) == 1:
                    i = k[0]
                    p, q, r = v[i], v[(i + 1) % 3], v[(i + 2) % 3]
                    out += [(p, x[i], r), (x[i], q, r)]
                else:
                    i = [j for j in range(3) if x[j] < 0][0]
                    p, q, r = v[i], v[(i + 1) % 3], v[(i + 2) % 3]
                    m1, m2 = x[(i + 1) % 3], x[(i + 2) % 3]  # 변 p-q 만 그대로
                    out += [(m1, r, m2)]
                    out += (
                        [(p, q, m1), (p, m1, m2)]
                        if np.linalg.norm(s.P[p] - s.P[m1]) < np.linalg.norm(s.P[q] - s.P[m2])
                        else [(p, q, m2), (q, m1, m2)]
                    )
            s.F = np.array(out, int)
        return s


def dense_weights(J, Wt, n):
    W = np.zeros((len(J), n), np.float32)
    for k in range(4):
        np.add.at(W, (np.arange(len(J)), J[:, k]), Wt[:, k])
    return W / W.sum(1, keepdims=True)


def top4(Wd):
    J = np.argsort(-Wd, 1)[:, :4]
    w = np.take_along_axis(Wd, J, 1)
    w /= w.sum(1, keepdims=True)
    return J, w


def refine(H, W, P, N, UV, F, J, Wt, tips, cut=56.0):
    ix = H.idx
    inv = weld(P)
    Fw = inv[F]
    m = inv.max() + 1
    g = sp.coo_matrix(
        (np.ones(len(Fw) * 2), (np.r_[Fw[:, 0], Fw[:, 1]], np.r_[Fw[:, 1], Fw[:, 2]])), shape=(m, m)
    )
    _, lab = connected_components(g, directed=False)
    vl = lab[inv]
    main = np.bincount(vl).argmax()
    M = Mesh(P, N, UV, F, dense_weights(J, Wt, len(H.r.names)))
    w = W[ix["wrist"]][:3, 3]
    fa = W[ix["forearm"]][:3, 3]
    ax = (fa - w) / np.linalg.norm(fa - w)
    M = M.keep((vl[F[:, 0]] == main) & (((P[F] - w) @ ax).min(1) < cut))
    M = M.clip((M.P - w) @ ax - cut)  # 손톱 껍질과 소매 속에 숨는 팔뚝을 뺀다
    nails = [
        Nail(
            f,
            W[ix[f"{f}-phalanx-distal"]],
            np.linalg.norm(W[ix[f"{f}-tip"]][:3, 3] - W[ix[f"{f}-phalanx-distal"]][:3, 3]),
        )
        for f in FN
    ]

    def near(n, X):
        l = n.local(X)
        return (
            (l[:, 1] > -4) & (l[:, 1] < n.L + 4) & (np.hypot(l[:, 0], l[:, 2] - ZC) < n.w + 4.6)
        )  # 이웃 손가락이 섞이지 않게 손가락 축에서 가까운 것만

    for n in nails:
        k = near(n, M.P)
        print("  손톱 곡면 맞춤 오차", n.f, round(float(n.fit(M.P[k])), 3), "mm")

    def target(X):
        t = np.full(len(X), 9.0)
        for i, n in enumerate(nails):
            k = np.where(near(n, X))[0]
            if not len(k):
                continue
            a, y, r = n.param(X[k])
            rho, _ = n.rho(a, y)
            q = np.select(
                [np.abs(rho - 0.05) < 0.62, np.abs(rho) < 1.15, (rho > -1.6) & (rho < 2.3)],
                [0.42, 0.75, 1.3],
                9.0,
            )
            q = np.where(np.abs(a) > n.w + 6, 9.0, q)
            t[k] = np.minimum(t[k], q)
            t = np.where(
                np.linalg.norm(X - tips[i], axis=1) < 6.5, np.minimum(t, 1.15), t
            )  # 건반에 닿는 손끝 살
        return t

    M.split(target)
    drop = np.zeros(len(M.P), bool)
    Na = M.N.copy()
    wa = np.zeros(len(M.P))
    for n in nails:
        k = np.where(near(n, M.P))[0]
        a, y, r = n.param(M.P[k])
        s = np.abs(a) < n.w + 7
        k, a, y, r = k[s], a[s], y[s], r[s]
        rho, _ = n.rho(a, y)
        base = np.where(rho < 1.2, n.surface(a, y), r)
        bl = 1 - sstep(0.3, 1.6, rho)
        M.P[k] = n.point(a, y, r * (1 - bl) + base * bl + n.fold(a, y))
        drop[k] |= rho < -1.0
        # 꺾이는 면의 음영은 삼각형이 아니라 곡면 식의 기울기로 구한다(잔눈금이 생기지 않게)
        q = np.where(rho < 1.9)[0]
        e = 0.03
        f = lambda da, dy: n.surface(a[q] + da, y[q] + dy) + n.fold(a[q] + da, y[q] + dy)
        ra = (f(e, 0) - f(-e, 0)) / (2 * e)
        ry = (f(0, e) - f(0, -e)) / (2 * e)
        th = a[q] / RS
        g = ra * RS / f(0, 0)
        v = np.c_[np.sin(th) - g * np.cos(th), -ry, np.cos(th) + g * np.sin(th)] @ n.M[:3, :3].T
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        w_ = 1 - sstep(1.0, 1.9, rho[q])
        b = w_ > wa[k[q]]
        Na[k[q][b]] = v[b]
        wa[k[q][b]] = w_[b]
    M.N = np.c_[M.N, Na, wa]
    M = M.keep(~drop[M.F].all(1)) if drop.any() else M
    return M, nails


def nail_plate(n, ni=22, nj=18, thick=0.38):
    """손톱판: 옆과 뿌리는 살 밑으로 0.55mm 더 들어가고, 자른 끝은 두께가 보인다"""
    xi = np.sin(np.linspace(-np.pi / 2, np.pi / 2, ni + 1))
    tau = np.linspace(0, 1, nj + 1) ** 0.92
    X, T = np.meshgrid(xi, tau, indexing="ij")
    w = n.w + 0.55
    yb = n.back(X * 0.985) - 0.6
    yf = n.front(X)
    Y = yb + (yf - yb) * T
    A = X * w
    r = n.rfit(A.ravel() * 0.98, np.clip(Y, n.y0 - 2, n.y1 + 0.3).ravel()).reshape(A.shape)
    r = (
        r
        - 0.03
        - 0.16 * np.abs(X) ** 5
        - 0.10 * (1 - T) ** 6
        + 0.07 * (1 - X**2) * np.sin(np.pi * np.clip(T, 0, 1))
    )
    top = n.point(A.ravel(), Y.ravel(), r.ravel())
    idx = np.arange((ni + 1) * (nj + 1)).reshape(ni + 1, nj + 1)
    F = []
    for i in range(ni):
        for j in range(nj):
            a, b, c, d = idx[i, j], idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1]
            F += [(a, b, c), (a, c, d)]
    e = len(top)
    rim = [(0.0, 0.0), (thick * 0.5, 0.05), (thick, -0.02), (thick, -1.1)]
    R = []  # 끝 단면: 둥근 모서리 -> 아랫면
    for dr, dy in rim:
        R.append(n.point(A[:, -1], Y[:, -1] + dy, r[:, -1] - dr))
    V = np.vstack([top] + R)
    for k in range(len(rim) - 1):
        for i in range(ni):
            a, b = e + k * (ni + 1) + i, e + k * (ni + 1) + i + 1
            c, d = b + ni + 1, a + ni + 1
            F += [(a, b, c), (a, c, d)]
    F = np.array(F, int)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    c = V[F].mean(1)
    out = (fn * (c - n.world(np.array([[0, (n.y0 + n.y1) / 2, ZC]])))).sum(1)
    if np.median(out) < 0:
        F = F[:, ::-1]
    s = np.r_[X.ravel(), np.tile(xi, len(rim))]
    t = np.r_[((Y - n.y0) / n.len).ravel(), np.concatenate([(Y[:, -1] + dy - n.y0) / n.len for _, dy in rim])]
    isrim = np.r_[np.zeros(e), np.repeat(np.arange(1, len(rim) + 1), ni + 1)]
    return V, F, s, t, isrim
