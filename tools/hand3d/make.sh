#!/usr/bin/env bash
# 손 모형을 처음부터 다시 만들고 겹침 검사를 한다. 손모양을 바꾸려면 먼저 pose.py 로 값을 정한다(README 참고).
#   ./make.sh --check    모형 파일은 그대로 두고 겹침 검사만 한다. 움직임 규칙(src/draw/hand3d/motion)을 바꿨을 때 쓴다
set -euo pipefail
cd "$(dirname "$0")"
python3 build.py               # 메시: 자세 굽기, 손톱, 눌림 모양, 그늘 → out/model.pkl
if [ "${1:-}" != "--check" ]; then
  python3 paint.py             # 피부 그림 세 장 → out/hand-*.png
  python3 pack.py              # 표준 GLB로 묶기 → out/right-hand.src.glb
  node compress.mjs "$@"       # 압축 → src/assets/hand3d/right-hand.glb
fi
# 검사할 순간들: 앱의 움직임 규칙에서 뽑는다 → out/moments.json
(cd ../.. && HAND3D_MOMENTS=1 npx vitest run tests/unit/hand3d-moments.test.ts)
python3 check.py               # 겹침 검사 → check.json
