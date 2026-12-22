"""표준 GLB로 묶는다: 뼈 26개(WebXR 이름), 누름 모양 5개(모프), 누르는 동작 5개(클립: 관절 회전 + 살 눌림), 피부 그림 3장."""

import json, struct
import numpy as np
from scipy.spatial.transform import Rotation as Ro
from build import SQUASH, load_model
from check import Poser
from keyboard import DIP, FRONT, KEY, WHITE_LENGTH
from paths import OUT
from pose import load_pose
from refine import top4
from rig import FN

m = load_model()
S = Poser(m)
H = S.H
names = S.names
par = S.par
buf = bytearray()
views = []
acc = []


def add(a, typ, ct, target=None, mm=False, norm=False):
    while len(buf) % 4:
        buf.append(0)
    v = {"buffer": 0, "byteOffset": len(buf), "byteLength": a.nbytes}
    buf.extend(a.tobytes())
    if target:
        v["target"] = target
    views.append(v)
    c = {"bufferView": len(views) - 1, "componentType": ct, "count": len(a), "type": typ}
    if mm:
        c["min"] = [float(x) for x in np.atleast_1d(a.min(0))]
        c["max"] = [float(x) for x in np.atleast_1d(a.max(0))]
    if norm:
        c["normalized"] = True
    acc.append(c)
    return len(acc) - 1


P = (m["P"] / 1000).astype("<f4")
N = m["N"].astype("<f4")
N /= np.linalg.norm(N, axis=1, keepdims=True)
J, w = top4(m["Wd"])
J = np.where(w > 0, J, 0)
n = len(P)
rgba = lambda c, a: np.c_[np.round(np.clip(c, 0, 1) * 255), np.full(n, a)].astype("u1")
at = {
    "POSITION": add(P, "VEC3", 5126, 34962, mm=True),
    "NORMAL": add(N, "VEC3", 5126, 34962),
    "TEXCOORD_0": add(m["UV"].astype("<f4"), "VEC2", 5126, 34962),
    "COLOR_0": add(rgba(m["col"], 255), "VEC4", 5121, 34962, norm=True),
    "JOINTS_0": add(J.astype("u1"), "VEC4", 5121, 34962),
    "WEIGHTS_0": add(w.astype("<f4"), "VEC4", 5126, 34962),
}
targets = [
    {
        "POSITION": add((p["D"] / 1000).astype("<f4"), "VEC3", 5126, 34962, mm=True),
        "COLOR_0": add(rgba(m["dcol"][i], 0), "VEC4", 5121, 34962, norm=True),
    }
    for i, p in enumerate(m["press"])
]
ind = add(m["F"].astype("<u2").reshape(-1), "SCALAR", 5123, 34963)
m2 = lambda M: np.block([[M[:3, :3], M[:3, 3:] / 1000], [np.zeros((1, 3)), 1]])
nodes = []
for i, nm in enumerate(names):
    L = m2(S.rest[i])
    d = {
        "name": nm,
        "translation": [float(x) for x in L[:3, 3]],
        "rotation": [float(x) for x in Ro.from_matrix(L[:3, :3]).as_quat()],
    }
    ch = [j for j in range(len(names)) if par[j] == i]
    if ch:
        d["children"] = ch
    nodes.append(d)
ib = add(np.stack([np.linalg.inv(m2(W)).T for W in m["W"]]).astype("<f4").reshape(-1, 16), "MAT4", 5126)
nodes.append({"name": "MelodicaRightHand", "mesh": 0, "skin": 0})
root = [i for i in range(len(names)) if par[i] < 0]
anims = []
for i, f in enumerate(FN):
    t2 = add(np.array([0, 1], "<f4"), "SCALAR", 5126, mm=True)
    t3 = add(np.array([0, S.touch[i], 1], "<f4"), "SCALAR", 5126, mm=True)
    ch = []
    sm = []
    for k, sl in S.press[i]:
        q = np.stack([Ro.from_matrix(S.rest[k][:3, :3]).as_quat(), sl(1).as_quat()]).astype("<f4")
        q[1] *= np.sign((q[0] * q[1]).sum())
        sm.append({"input": t2, "output": add(q, "VEC4", 5126), "interpolation": "LINEAR"})
        ch.append({"sampler": len(sm) - 1, "target": {"node": k, "path": "rotation"}})
    ww = np.zeros((3, 5), "<f4")
    ww[2, i] = 1
    sm.append({"input": t3, "output": add(ww.reshape(-1), "SCALAR", 5126), "interpolation": "LINEAR"})
    ch.append({"sampler": len(sm) - 1, "target": {"node": len(names), "path": "weights"}})
    anims.append({"name": f"press-{i+1}", "channels": ch, "samplers": sm})
imgs = []
for f, nm in (("hand-color", "hand-color"), ("hand-normal", "hand-normal"), ("hand-orm", "hand-orm")):
    b = (OUT / f"{f}.png").read_bytes()
    while len(buf) % 4:
        buf.append(0)
    views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(b)})
    buf.extend(b)
    imgs.append({"bufferView": len(views) - 1, "mimeType": "image/png", "name": nm})
contact = [
    {
        "finger": i + 1,
        "rest": [round(float(x), 2) for x in p["c0"]],
        "down": [round(float(x), 2) for x in p["c1"]],
        "key": round(float(p["depth"]), 2),
    }
    for i, p in enumerate(m["press"])
]
g = {
    "asset": {"version": "2.0", "generator": "melodica hand3d tools"},
    "scene": 0,
    "scenes": [{"name": "Scene", "nodes": root + [len(names)]}],
    "nodes": nodes,
    "meshes": [
        {
            "name": "MelodicaRightHand",
            "weights": [0] * 5,
            "extras": {"targetNames": [f"press-{i+1}" for i in range(5)]},
            "primitives": [{"attributes": at, "indices": ind, "material": 0, "targets": targets}],
        }
    ],
    "skins": [{"joints": list(range(len(names))), "inverseBindMatrices": ib, "skeleton": root[0]}],
    "materials": [
        {
            "name": "Skin",
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicFactor": 0,
                "roughnessFactor": 1,
                "metallicRoughnessTexture": {"index": 2},
            },
            "normalTexture": {"index": 1},
        }
    ],
    "textures": [{"source": i, "sampler": 0} for i in range(3)],
    "samplers": [{"magFilter": 9729, "minFilter": 9987}],
    "images": imgs,
    "animations": anims,
    "accessors": acc,
    "bufferViews": views,
    "buffers": [{"byteLength": len(buf)}],
    "extras": {
        "hand": "right",
        "source": "hamonica_edu_3d 오른손을 멜로디카용으로 고쳐 만듦",
        "unit": "접촉점은 mm. 가운데손가락 건반의 가운데 앞 끝, 건반 윗면이 원점",
        "keyboard": {"keyWidth": KEY, "whiteLength": WHITE_LENGTH, "front": FRONT, "dip": DIP},
        "squash": SQUASH,
        "shape": {k: v for k, v in load_pose()[0].items() if k != "q"},
        "contacts": contact,
    },
}
js = json.dumps(g, separators=(",", ":"), ensure_ascii=False).encode()
js += b" " * (-len(js) % 4)
buf += b"\0" * (-len(buf) % 4)
out = OUT / "right-hand.src.glb"
out.write_bytes(
    struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(buf))
    + struct.pack("<I4s", len(js), b"JSON")
    + js
    + struct.pack("<I4s", len(buf), b"BIN\0")
    + bytes(buf)
)
print("원본 GLB", 28 + len(js) + len(buf))
