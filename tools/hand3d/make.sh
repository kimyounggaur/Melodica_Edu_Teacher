#!/usr/bin/env bash
# 손 모형을 처음부터 다시 만든다. 손모양을 바꾸려면 먼저 pose.py 로 값을 정한다(README 참고).
set -euo pipefail
cd "$(dirname "$0")"
python3 build.py               # 메시: 자세 굽기, 손톱, 눌림 모양, 그늘 → out/model.pkl
python3 paint.py               # 피부 그림 세 장 → out/hand-*.png
python3 pack.py                # 표준 GLB로 묶기 → out/right-hand.src.glb
node compress.mjs "$@"         # 압축 → src/assets/hand3d/right-hand.glb
node moments.mjs               # 검사할 순간들 → out/moments.json
python3 check.py               # 겹침 검사 → check.json
