# 앱에 들어가는 외부 자료의 라이선스

이 앱이 만든 파일 안에 그대로 또는 잘라서 들어가는 외부 자료와 그 라이선스입니다.
(개발 도구와 라이브러리의 라이선스는 `package.json`과 각 패키지에 있습니다.)

| 자료 | 어디에 쓰나 | 라이선스 | 원본 |
|---|---|---|---|
| Noto Sans KR (가변 글꼴, 굵기 100~900) | 앱 안에 내장하는 한국어 글꼴. 쓰는 글자만 남기고 굵기 400~800으로 잘라 `woff2` 한 파일로 만든다 | SIL Open Font License 1.1 — [`NotoSansKR-OFL.txt`](NotoSansKR-OFL.txt) | Google Fonts 저장소 `ofl/notosanskr/NotoSansKR[wght].ttf` (저장소 커밋 `cca9a331ea4e`, 2026-12-11에 받음). 그 앞은 `notofonts/noto-cjk` Sans2.004 |
| Bravura 음악 기호 윤곽 11개 | 악보의 높은음자리표·음표·쉼표·박자표·올림표·점을 SVG path로 그린다(`src/draw/glyphs.ts`) | SIL Open Font License 1.1 — [`Bravura-OFL.txt`](Bravura-OFL.txt) | Steinberg 'Bravura' 1.392, npm `@vexflow-fonts/bravura` 1.0.2 (설계서 부록 F) |

## Noto Sans KR

- 원본 파일은 `assets/fonts/source/NotoSansKR[wght].ttf` (10,414,588 bytes, SHA-256 `194018e6b2b293a7964f037b25c0249ce1418bc9ab3c971060a03aa57861e252`), 라이선스 전문은 같은 폴더의 `OFL.txt`.
- 저작권 표시: Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'.
- 앱에 실리는 파일은 `npm run fonts`가 만든다(`predev`·`prebuild`가 자동으로 돌림): `scripts/collect-glyphs.mjs`가 `src/`의 글자를 모으고, `scripts/subset-font.mjs`가 그 글자만 남겨 `src/styles/fonts/noto-sans-kr-app.woff2`를 만든다. 만든 파일은 저장소에 넣지 않는다.
- OFL은 잘라 낸(수정한) 글꼴을 같은 라이선스로 다시 나누는 것을 허락하고, 예약된 글꼴 이름('Source')을 수정판에 쓰는 것을 막는다. 이 앱은 글꼴 파일 안의 이름을 바꾸지 않고, 화면에서만 `Noto Sans KR App`이라는 CSS 이름으로 부른다.

## Bravura (음악 기호 11개의 윤곽)

- `src/draw/glyphs.ts`가 높은음자리표·음표 머리·쉼표·박자표 숫자·올림표·점의 윤곽(SVG path)을 담는다. 설계서 부록 F의 값을 그대로 붙여 넣은 것이고, 설계서는 npm `@vexflow-fonts/bravura` 1.0.2(Bravura 1.392)의 글꼴에서 뽑았다고 적고 있다.
- 저작권 표시: Copyright © 2019, Steinberg Media Technologies GmbH (http://www.steinberg.net/), with Reserved Font Name "Bravura". 라이선스 전문은 [`Bravura-OFL.txt`](Bravura-OFL.txt)(위 npm 패키지의 `LICENSE.txt`를 그대로 복사).
- 글꼴 파일은 앱에 싣지 않는다. 윤곽만 그림(path)으로 그리므로 화면에는 "Bravura"라는 글꼴 이름이 나타나지 않고, 예약된 이름을 수정판에 쓰지 못하게 한 조건(3)과 부딪히지 않는다.
