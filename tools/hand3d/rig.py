"""손의 뼈대: 원본 GLB를 읽고, 관절값 45개로 26개 뼈의 자리를 구하고, 피부를 입힌다. 단위 mm."""

import json, struct
import numpy as np
from scipy.spatial.transform import Rotation as Ro
from paths import SOURCE

MM = 1000.0
CT = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
W = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def load(p):
    b = open(p, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), b[20 + n + 8 :]


def acc(j, B, i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    w = W[a["type"]]
    dt = np.dtype(CT[a["componentType"]])
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    st = bv.get("byteStride", 0) or dt.itemsize * w
    if st == dt.itemsize * w:
        arr = np.frombuffer(B, dt, a["count"] * w, off).reshape(a["count"], w)
    else:
        arr = np.stack([np.frombuffer(B, dt, w, off + k * st) for k in range(a["count"])])
    arr = arr.astype(np.float64) if a["componentType"] == 5126 else arr
    if a.get("normalized"):
        arr = arr / np.iinfo(dt).max
    return arr


def quat2m(q):
    x, y, z, w = q
    return np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )


def local(n):
    M = np.eye(4)
    if "matrix" in n:
        return np.array(n["matrix"]).reshape(4, 4).T
    R = quat2m(n.get("rotation", [0, 0, 0, 1]))
    S = np.diag(n.get("scale", [1, 1, 1]))
    M[:3, :3] = R @ S
    M[:3, 3] = n.get("translation", [0, 0, 0])
    return M


class Rig:
    def __init__(s, p, mesh, skin):
        j, B = load(p)
        s.j = j
        par = {c: i for i, n in enumerate(j["nodes"]) for c in n.get("children", [])}
        sk = j["skins"][skin]
        s.joints = sk["joints"]
        s.names = [j["nodes"][k]["name"] for k in s.joints]
        s.ibm = acc(j, B, sk["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        s.bind = np.linalg.inv(s.ibm)
        s.par = [s.joints.index(par[k]) if k in par and par[k] in s.joints else -1 for k in s.joints]
        m = j["meshes"][mesh]["primitives"]
        s.P = []
        s.N = []
        s.J = []
        s.Wt = []
        s.F = []
        s.UV = []
        o = 0
        for pr in m:
            a = pr["attributes"]
            P = acc(j, B, a["POSITION"])
            s.P.append(P)
            s.N.append(acc(j, B, a["NORMAL"]))
            s.J.append(acc(j, B, a["JOINTS_0"]).astype(int))
            s.Wt.append(acc(j, B, a["WEIGHTS_0"]).astype(float))
            s.F.append(acc(j, B, pr["indices"]).reshape(-1, 3).astype(int) + o)
            o += len(P)
            if "TEXCOORD_0" in a:
                s.UV.append(acc(j, B, a["TEXCOORD_0"]))
        s.P = np.vstack(s.P)
        s.N = np.vstack(s.N)
        s.J = np.vstack(s.J)
        s.Wt = np.vstack(s.Wt)
        s.F = np.vstack(s.F)
        s.UV = np.vstack(s.UV) if s.UV else None
        s.Wt /= s.Wt.sum(1, keepdims=True)
        # joint order parents first
        s.nodeloc = [local(j["nodes"][k]) for k in s.joints]


def Rx(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def Rz(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


FN = ["thumb", "index-finger", "middle-finger", "ring-finger", "pinky-finger"]


class Hand:
    def __init__(s, glb=SOURCE / "right-hand-base.glb", mesh=0, skin=0, prefix="R_"):
        r = s.r = Rig(glb, mesh, skin)
        s.idx = {n.replace(prefix, ""): i for i, n in enumerate(r.names)}
        s.B = r.bind.copy()
        s.B[:, :3, 3] *= MM
        s.P = r.P * MM
        s.IB = np.linalg.inv(s.B)
        s.loc = []
        for i, p in enumerate(r.par):
            s.loc.append(s.B[i] if p < 0 else np.linalg.inv(s.B[p]) @ s.B[i])

        def dom(ii, th):
            w = sum((r.Wt * (r.J == i)).sum(1) for i in ii)
            return np.where(w > th)[0]

        s.tipv = {}
        s.bodyv = {}
        for f in FN:
            d, t = s.idx[f"{f}-phalanx-distal"], s.idx[f"{f}-tip"]
            s.tipv[f] = dom([d, t], 0.6)
            s.bodyv[f] = dom([s.idx[k] for k in s.idx if k.startswith(f) and "metacarpal" not in k], 0.6)
        s.flexb = {}
        for f in FN:
            ch = (
                ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal"]
                if f != "thumb"
                else ["metacarpal", "phalanx-proximal", "phalanx-distal"]
            )
            M = [s.B[s.idx[f"{f}-{c}"]] for c in ch]
            s.flexb[f] = []
            for k in range(len(M) - 1):
                ya, yb, x = M[k][:3, 1], M[k + 1][:3, 1], M[k][:3, 0]
                s.flexb[f].append(-np.arctan2(np.dot(np.cross(ya, yb), x), np.dot(ya, yb)))
        s.M0 = np.array([[-1, 0, 0], [0, 0, -1], [0, -1, 0]], float)
        s.wb = s.B[s.idx["wrist"]]

    # params: gx,gy,gz, rot(3), wristflex, wristdev | per finger 2..5: mcp,abd,pip,dip,(cmc) | thumb: rv(3), mcp, ip
    N = 8 + 4 * 5 + 5 + 1

    def unpack(s, q):
        o = {"t": q[0:3], "r": q[3:6], "wf": q[6], "wd": q[7]}
        k = 8
        for f in FN[1:]:
            o[f] = q[k : k + 5]
            k += 5
        o["thumb"] = q[k : k + 6]
        return o

    def fk(s, q):
        o = s.unpack(q)
        W = [None] * len(s.loc)
        ix = s.idx
        G = np.eye(4)
        G[:3, :3] = Ro.from_rotvec(o["r"]).as_matrix() @ s.M0
        # wrist placed: rotate bind wrist frame, put wrist origin at t
        Ww = np.eye(4)
        Ww[:3, :3] = G[:3, :3] @ s.wb[:3, :3]
        Ww[:3, 3] = o["t"]
        W[ix["wrist"]] = Ww
        # forearm from wrist: local = loc * delta(wrist flex/dev)
        D = np.eye(4)
        D[:3, :3] = Rz(o["wd"]) @ Rx(o["wf"])
        L = s.loc[ix["wrist"]] @ D
        W[ix["forearm"]] = Ww @ np.linalg.inv(L)
        s.wristlocal = L
        for f in FN[1:]:
            mcp, abd, pip, dip, cmc = o[f]
            fb = s.flexb[f]
            c = [
                ix[f"{f}-{n}"]
                for n in ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"]
            ]

            def loc(i, R):
                M = s.loc[i].copy()
                M[:3, :3] = R @ M[:3, :3]
                return M

            M = s.loc[c[0]].copy()
            M[:3, :3] = M[:3, :3] @ Rx(-cmc)
            W[c[0]] = Ww @ M
            W[c[1]] = W[c[0]] @ loc(c[1], Rz(abd) @ Rx(-(mcp - fb[0])))
            W[c[2]] = W[c[1]] @ loc(c[2], Rx(-(pip - fb[1])))
            W[c[3]] = W[c[2]] @ loc(c[3], Rx(-(dip - fb[2])))
            W[c[4]] = W[c[3]] @ s.loc[c[4]]
        th = o["thumb"]
        fb = s.flexb["thumb"]
        c = [ix[f"thumb-{n}"] for n in ["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"]]
        M = s.loc[c[0]].copy()
        M[:3, :3] = Ro.from_rotvec(th[:3]).as_matrix() @ M[:3, :3]
        W[c[0]] = Ww @ M

        def loc(i, R):
            M = s.loc[i].copy()
            M[:3, :3] = R @ M[:3, :3]
            return M

        W[c[1]] = W[c[0]] @ loc(c[1], Rz(th[5]) @ Rx(-(th[3] - fb[0])))
        W[c[2]] = W[c[1]] @ loc(c[2], Rx(-(th[4] - fb[1])))
        W[c[3]] = W[c[2]] @ s.loc[c[3]]
        return W

    def skin(s, W, v=None):
        T = np.stack([W[i] @ s.IB[i] for i in range(len(W))])
        P = s.P if v is None else s.P[v]
        J = s.r.J if v is None else s.r.J[v]
        Wt = s.r.Wt if v is None else s.r.Wt[v]
        H = np.c_[P, np.ones(len(P))]
        out = np.zeros((len(P), 3))
        for k in range(4):
            out += Wt[:, k, None] * np.einsum("nij,nj->ni", T[J[:, k]][:, :3, :], H)
        return out


def softlow(P, k=1.2):
    y = P[:, 1]
    w = np.exp(-k * (y - y.min()))
    w /= w.sum()
    return np.array([(w * P[:, 0]).sum(), y.min(), (w * P[:, 2]).sum()])
