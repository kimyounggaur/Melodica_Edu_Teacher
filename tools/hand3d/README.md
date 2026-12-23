# 3D 오른손 모형 만드는 도구

`src/assets/hand3d/right-hand.glb` 를 만드는 스크립트입니다. 앱 빌드에는 쓰지 않고, 손모양이나 건반 치수를 바꿀 때만 돌립니다.

## 준비

```sh
cd tools/hand3d
pip install -r requirements.txt   # Python 3.11 이상, C 컴파일러(cc)
npm install                       # 앱과 따로 설치한다
```

겹침 검사는 앱의 시험 도구(vitest)로 검사할 순간을 뽑습니다. 앱 폴더에서도 `npm install` 을 해 두어야 합니다.

## 손모양을 바꿔서 다시 뽑기

시안의 '손모양 맞추기'에서 고른 값(둥글기·손목·엄지)을 그대로 넣습니다.

```sh
python pose.py --round 0 --wrist 0 --thumb 0   # 관절값을 풀어 source/pose.json 에 적는다
./make.sh                                      # 모형 만들기 → 겹침 검사 (약 1분 30초)
```

`./make.sh --blender` 로 돌리면 Blender에서 열 수 있는, 압축하지 않은 파일(`out/right-hand.blender.glb`)도 나옵니다. 앱에 들어가는 파일은 압축돼 있어서 Blender가 바로 열지 못합니다.

끝나면 `npm run test:unit` 을 돌려 주세요. `tests/unit/hand3d-asset.test.ts` 가 이름·접촉점·용량과, `check.json` 의 겹침 검사 기록이 바로 그 파일의 것인지 확인합니다.

## 움직임 규칙을 바꿨을 때

손이 움직이는 규칙은 앱의 `src/draw/hand3d/motion/` 에 있고 수치는 `profile.ts` 한 곳에 있습니다. 이 폴더를 고치면(주석만 고쳐도) 겹침 검사를 다시 돌립니다.

```sh
./make.sh --check                              # 모형 파일은 그대로 두고 겹침 검사만 (약 45초)
```

`check.json` 의 `motion_sha256` 이 검사한 규칙의 해시입니다. 지금 규칙과 다르면 `npm run test:unit` 이 빨개집니다.

## 실제 악기에 맞추기

`keyboard.py` 에 건반 치수가 있습니다. 한 칸 폭 21.5mm 는 야마하 P-32D 의 크기에서 어림한 값이고, 흰건반 길이 78mm, 검은건반 앞면까지 38mm, 내려가는 깊이 4.2mm 는 실측이 필요한 어림값입니다. `FRONT` 를 바꾸면 `pose.py` 의 `SHAPE['z']`(손끝이 앞 끝에서 얼마나 안쪽에 닿는지)도 함께 고쳐야 합니다.

## 순서와 파일

| 순서 | 파일 | 하는 일 |
|---|---|---|
| 0 | `source/` | 원본 오른손(`right-hand-base.glb`), 원본 피부색(`skin-base.webp`), 정한 손모양(`pose.json`) |
| 1 | `pose.py` | 손끝 다섯 개를 건반에 올린 채 관절값을 푼다 |
| 2 | `build.py` (`bake.py` · `refine.py` · `rig.py`) | 자세를 새 기본으로 굽고, 손톱과 손끝을 새로 만들고, 누를 때의 살 눌림과 핏기를 계산한다 |
| 3 | `paint.py` (`rast.c`) | 마디 주름, 힘줄, 핏줄, 손톱 색을 2K 그림 세 장으로 그린다 |
| 4 | `pack.py` · `compress.mjs` | 표준 GLB 로 묶고 줄인다 |
| 5 | 앱의 `tests/unit/hand3d-moments.test.ts` | 앱의 움직임 규칙에서 검사할 순간들을 뽑는다 → `out/moments.json` |
| 6 | `check.py` (`gap.py`) | 그 순간들에서 손가락끼리, 손가락과 이웃 건반이 겹치는지 잰다 → `check.json` |

## 파일의 약속

- 단위는 미터(glTF 표준), 원점은 손 3번 건반의 가운데·앞 끝·윗면입니다. 안쪽이 -z, 위가 +y 입니다.
- 뼈 26개의 이름은 WebXR 손 관절 이름에 `forearm`(소매를 붙이는 뼈)을 더한 것입니다.
- 동작은 `press-1` ~ `press-5` 다섯 개입니다. 길이는 1이고, 0이 쉬는 자세, 1이 끝까지 누른 자세입니다. 관절 회전과 살 눌림(같은 이름의 모프)이 함께 들어 있습니다.
- 정점 색은 그늘 × 핏기입니다. 누르면 손톱 끝의 핏기가 빠집니다.
- `extras.contacts` 에 손끝의 접촉점(mm)이 있습니다.

여러 앱이 함께 쓸 더 좋은 손이 생기면, 위 약속에 맞춰 뽑은 파일로 바꾸면 됩니다. 화면 코드는 이름과 접촉점만 씁니다.

## 출처

원본은 하모니카 앱용으로 만든 손 묶음(`harmonica_hands_3d`)의 오른손입니다. 그 묶음 안에 모형·뼈대·피부 그림을 만든 코드가 모두 들어 있어, 사거나 스캔한 자료가 아니라 직접 만든 것임을 확인했습니다.
