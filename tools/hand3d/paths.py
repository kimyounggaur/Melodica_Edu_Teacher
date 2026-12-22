"""폴더 위치. 중간 결과는 out/ 에 쌓이고(저장소에는 올리지 않는다), 완성된 파일만 앱의 src/assets/hand3d 로 간다."""

from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "source"
OUT = HERE / "out"
ASSET = HERE.parents[1] / "src/assets/hand3d/right-hand.glb"
OUT.mkdir(exist_ok=True)
