"""손모양을 정한다: 막대 세 개(둥글기·손목·엄지)의 값으로 관절값을 풀어 source/pose.json 에 적는다.

    python pose.py --round 0 --wrist 0 --thumb 0

값의 뜻은 시안의 '손모양 맞추기' 막대와 같다. 둥글기·손목은 -2~2, 엄지는 -1~3.
"""

import argparse, json
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
from keyboard import KEY
from paths import SOURCE
from rig import FN, Hand, softlow

D = np.radians
# 기본 자세: 짧은 흰건반 앞쪽(검은건반까지 38mm) 안에서 손끝을 되도록 덜 세운 것
SHAPE = dict(
    z=(-5.0, -28.0, -32.5, -28.5, -14.5),
    flex=[(33, 43, 15), (32, 47, 16), (31, 42, 15), (26, 30, 12)],
    wy=28,
    my=58,
    wm=5,
    wp=20,
    wmy=0.7,
    wwy=0.6,
    wz=1.15,
    wzt=2.6,
    yaw=0.045,
    roll=-7,
    ty=[0.12, -0.16, -0.98],
    tz=[-0.68, 0.72, -0.10],
)


def config(r, w, t):
    """막대 값 → 목표 자세"""
    z = list(SHAPE["z"])
    z[0] -= 3.6 * t
    fl = [(a - 2.5 * r, b + 7.5 * r, c + 3.0 * r) for a, b, c in SHAPE["flex"]]
    return {
        **SHAPE,
        "z": tuple(z),
        "flex": fl,
        "wy": SHAPE["wy"] + 6.5 * w,
        "my": SHAPE["my"] + 3.0 * r + 2.0 * w,
        "wp": 24,
    }


def solve(H, cfg, q, verbose=True):
    """손끝 다섯 개를 건반에 올린 채, 손가락 굽힘·손마디·손목 높이·엄지 방향이 cfg에 가장 가까운 관절값을 찾는다"""
    XT = {
        "thumb": -2 * KEY,
        "index-finger": -KEY,
        "middle-finger": 0,
        "ring-finger": KEY,
        "pinky-finger": 2 * KEY,
    }
    ZT = dict(zip(FN, cfg["z"]))
    HV = cfg.get("hover", 2.5)
    FL = dict(zip(FN[1:], cfg["flex"]))
    ix = H.idx

    def residual(q):
        o = H.unpack(q)
        W = H.fk(q)
        R = []
        for f in FN:
            c = softlow(H.skin(W, H.tipv[f]))
            R += [
                (c[0] - XT[f]) * 1.6,
                (c[1] - HV) * 4.0,
                (c[2] - ZT[f]) * (cfg.get("wzt", 1.0) if f == "thumb" else cfg.get("wz", 1.0)),
            ]
        for f in FN[1:]:
            t = FL[f]
            R += [
                (o[f][0] - D(t[0])) * cfg.get("wm", 12),
                (o[f][2] - D(t[1])) * cfg.get("wp", 16),
                (o[f][3] - D(t[2])) * 24,
                o[f][1] * 10,
                o[f][4] * 45,
            ]
        m = [W[ix[f"{f}-phalanx-proximal"]][:3, 3] for f in FN[1:]]
        w = W[ix["wrist"]][:3, 3]
        R += [(w[1] - cfg["wy"]) * cfg.get("wwy", 0.35), (m[1][1] - cfg["my"]) * cfg.get("wmy", 0.35)]
        d = (m[1] - w) / np.linalg.norm(m[1] - w)
        R += [(d[0] - cfg.get("yaw", 0.0)) * 25]
        k = (m[3] - m[0]) / np.linalg.norm(m[3] - m[0])
        R += [(k[1] - np.sin(D(cfg.get("roll", -7)))) * 30]
        fa = W[ix["forearm"]][:3, 3]
        e = (fa - w) / np.linalg.norm(fa - w)
        R += [(e[1] - cfg.get("ey", -0.05)) * 30, (e[0] - cfg.get("ex", 0.12)) * 22]
        R += [o["wf"] * 3, o["wd"] * 7]
        T = W[ix["thumb-phalanx-distal"]][:3, :3]
        y, z = T[:, 1], T[:, 2]
        yt = np.array(cfg.get("ty", [0.10, -0.20, -0.97]))
        zt = np.array(cfg.get("tz", [-0.66, 0.74, -0.12]))
        R += list((y - yt / np.linalg.norm(yt)) * 9) + list((z - zt / np.linalg.norm(zt)) * 9)
        R += [(o["thumb"][3] - D(6)) * 8, (o["thumb"][4] - D(12)) * 10, o["thumb"][5] * 20]
        return np.array(R)

    s = least_squares(residual, q, method="trf", max_nfev=300)
    q = s.x
    o = H.unpack(q)
    W = H.fk(q)
    if verbose:
        print("cost", round(s.cost, 1), "wrist", o["t"], "wf,wd", np.degrees([o["wf"], o["wd"]]))
        for f in FN[1:]:
            print(
                f"  {f:14s} mcp,abd,pip,dip,cmc",
                np.degrees(o[f]),
                "contact",
                softlow(H.skin(W, H.tipv[f])),
                "pitch",
                np.degrees(np.arcsin(-W[ix[f"{f}-phalanx-distal"]][1, 1])).round(1),
                "MCPy",
                W[ix[f"{f}-phalanx-proximal"]][1, 3].round(1),
            )
        print("  thumb", np.degrees(o["thumb"]), "contact", softlow(H.skin(W, H.tipv["thumb"])))
        P = H.skin(W)
        print("  min y", P[:, 1].min().round(2), "min z", P[:, 2].min().round(1))
    return q


def locals_of(H, W):
    out = {}
    for i, n in enumerate(H.r.names):
        p = H.r.par[i]
        L = W[i] if p < 0 else np.linalg.inv(W[p]) @ W[i]
        out[n.split("_", 1)[1]] = L
    return out


def quats(L, names=None):
    return {
        n: [round(float(x), 6) for x in Ro.from_matrix(L[n][:3, :3]).as_quat()]
        for n in L
        if names is None or n in names
    }


def solve_press(H, q, i, depth, ztarget=None, keep=6.0, prior=(1.0, 0.35, 0.25)):
    """손가락 i 하나만 움직여 손끝을 depth(mm)까지 내린다. 다른 손가락·손목은 그대로"""
    f = FN[i]
    base = 8 + 5 * (i - 1) if i > 0 else 8 + 20
    n = 4 if i > 0 else 6
    W = H.fk(q)
    c0 = softlow(H.skin(W, H.tipv[f]))
    q0 = q.copy()
    zt = c0[2] if ztarget is None else ztarget

    def res(d):
        qq = q0.copy()
        qq[base : base + n] += d
        c = softlow(H.skin(H.fk(qq), H.tipv[f]))
        R = [(c[0] - c0[0]) * 1.0, (c[1] - depth) * 6, (c[2] - zt - 0.8) * 0.9]
        if i > 0:
            R += [d[0] * 7, d[1] * 26, d[2] * 9, d[3] * 16]
        else:
            R += [d[0] * 9, d[1] * 20, d[2] * 20, d[3] * 22, d[4] * 26, d[5] * 26]
        return np.array(R)

    s = least_squares(res, np.zeros(n))
    qq = q0.copy()
    qq[base : base + n] += s.x
    c = softlow(H.skin(H.fk(qq), H.tipv[f]))
    return qq, c0, c, np.degrees(s.x)


def load_pose():
    d = json.loads((SOURCE / "pose.json").read_text())
    return d, np.array(d["q"])


def main():
    a = argparse.ArgumentParser()
    [a.add_argument(f"--{k}", type=float, default=0.0) for k in ("round", "wrist", "thumb")]
    v = a.parse_args()
    goal = np.array([v.round, v.wrist, v.thumb])
    if not (abs(v.round) <= 2 and abs(v.wrist) <= 2 and -1 <= v.thumb <= 3):
        a.error("범위 밖의 값")
    d, q = load_pose()
    start = np.array([d[k] for k in ("round", "wrist", "thumb")])
    H = Hand()
    n = int(np.ceil(np.abs(goal - start).max() * 2))
    for i in range(1, n + 1):
        q = solve(H, config(*(start + (goal - start) * i / n)), q, verbose=i == n)  # 반 단계씩 옮겨 가며 푼다
    (SOURCE / "pose.json").write_text(
        json.dumps(
            {"round": v.round, "wrist": v.wrist, "thumb": v.thumb, "q": [float(x) for x in q]}, indent=1
        )
        + "\n"
    )
    print("손모양", v.round, v.wrist, v.thumb, "관절값", len(q), "개")


if __name__ == "__main__":
    main()
