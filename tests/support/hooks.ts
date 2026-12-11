// 부록 C에 없는데 N0-3의 인수 테스트가 쓰는 이름.
//
// 부록 C는 "테스트가 찾는 이름"을 정한 표인데, 아래 항목은 표에 빠져 있어서 테스트를 쓰려면 더할 수밖에 없었습니다.
// 해당 PR이 화면에 붙이고, 설계서 부록 C에도 적어 넣어야 합니다. 이름을 바꾸면 이 파일만 고치면 됩니다.
export const EXTRA = {
  /** 악보 기호 (N3-3: B7 높은음자리표·박자표 겹침, C3 기호가 path인지) */
  clef: '[data-symbol="clef"]',
  timeSignature: '[data-symbol="time-signature"]',
  anySymbol: '[data-symbol]',
  /** 건반 카드 (N3-1·N3-2: B10 이름 띠·머리말 겹침) */
  nameBand: '[data-testid="name-band"]',
  keyboardHeader: '[data-testid="keyboard-header"]',
} as const;

/**
 * 음악 기호 문자: 악보 글꼴의 기호 영역(U+1D100~1D1FF)과 사용자 지정 영역(U+E000~F8FF) (C3·설계서 부록 C).
 * 기호는 글자가 아니라 path로 그리므로 화면 글자에 이 문자가 하나도 없어야 한다.
 * staff.spec.ts의 C3에도 같은 검사식이 있는데, 거기에는 U+E000과 U+F8FF가 눈에 보이지 않는 글자 그대로 적혀 있다(동작은 같다).
 * 여기에는 읽을 수 있게 \u{…}로 적었다. 부품 모음 시험(gallery.spec.ts)이 쓴다.
 */
export const MUSIC_GLYPH = /[\u{1D100}-\u{1D1FF}\u{E000}-\u{F8FF}]/u;

/**
 * 확인 화면 건반의 정답 표시 (N6-1: B4).
 * 선택지에는 부록 C의 `data-result`가 있지만 건반에는 없어서, 같은 속성을 건반(`key-{midi}`)에도 붙이기로 했습니다.
 */
export const KEY_CORRECT = 'correct';

/** 확인 문항을 문제 글로 알아보는 표 (부록 E, 7.3). `check-question`의 글에 이 글이 들어 있으면 그 문항이다. */
export const QUESTION_PROMPT = {
  Q01: /그림에서 도를 모두 찾아보세요/,
  Q02: /오른손 중지는 손 몇 번/,
  Q03: /숫자보에서 1=C일 때, 6은 무엇/,
  Q04: /맨 왼쪽 흰건반은 언제나 도/,
  Q05: /왼쪽부터 음 이름을 말해 보세요/,
  Q06: /파 자리에서 높은 도는 손 몇 번/,
  Q07: /같은 음을 네 번 텅잉할 때/,
  Q08: /쉬는 박에 손자리를 옮길 때/,
  NQ01: /파를 도 자리와 파 자리에서 각각/,
  NQ02: /'계속'에서 소리를 새로 시작/,
  NQ03: /마지막 라 다음 음은 무엇/,
  NQ04: /쉼표에서 소리가 멈추면 박도 멈출까요/,
  /** 가리고 묻기 (5·6·8차시, 부록 E) */
  CONCEAL_NAME: /이 건반의 계이름은 무엇/,
  CONCEAL_FINGER: /이 음은 손 몇 번/,
  /** 박 세기 (3차시) — 7.3은 "몇 박 동안 소리가 났나요", 부록 E는 "소리는 몇 박 동안 났나요" */
  COUNT: /몇 박 동안/,
} as const;
