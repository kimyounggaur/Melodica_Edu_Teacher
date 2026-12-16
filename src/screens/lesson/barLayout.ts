// 위 줄·아래 줄의 버튼 자리 (설계서 5.2·5.3의 표). 순수 함수 — 화면은 이 좌표만 쓰고, 시험은 표와 대 본다.
// 좌표는 모두 그 줄(영역) 안의 x 이다. 영역은 위 줄 (0,0,W,80) · 아래 줄 (0,960,W,120) 이다.
import type { LayoutKind } from '../../stage/geometry';

export type Slot = { x: number; width: number };

/** 버튼 사이 간격 · 양쪽 끝 여백 (5.2·5.3) */
export const GAP = 12;
export const EDGE = 40;
/** 제목 자리와 양옆 버튼 사이 (5.2: 130 + 40 → 194 = 40 + 130 + 24) */
export const TITLE_GAP = 24;
/** 위 줄 버튼: 높이 56, 줄 안에서 y 12 (5.2). 아래 줄 버튼: 높이 96, 줄 안에서 y 12 (무대 y 972, 5.3) */
export const HEADER_BUTTON = { y: 12, height: 56 } as const;
export const FOOTER_BUTTON = { y: 12, height: 96 } as const;

// ─── 위 줄 (5.2) ───────────────────────────────────────────

export type HeaderWidths = { contents: number; prev: number; next: number; memo: number; settings: number; fullscreen: number };

/** 5.2 표의 넓은 배치 · 좁은 배치 폭 */
export const HEADER_WIDTHS: Readonly<Record<LayoutKind, HeaderWidths>> = {
  wide: { contents: 130, prev: 160, next: 160, memo: 120, settings: 120, fullscreen: 150 },
  narrow: { contents: 120, prev: 110, next: 110, memo: 100, settings: 100, fullscreen: 130 },
};

export type HeaderSlots = { [K in keyof HeaderWidths]: Slot } & { title: Slot };

/**
 * 위 줄 일곱 자리. 목차는 왼쪽 끝에서 40 안쪽, 오른쪽 다섯 버튼은 오른쪽 끝에서 40 안쪽에서 왼쪽으로 12씩 띄워 놓고,
 * 제목은 그 사이(양옆 24)를 쓴다. 무대 폭 1920 에서 제목은 x 194 ~ 1098, 1440 에서 184 ~ 778.
 * 이전·다음 차시는 맨 앞·맨 뒤 차시에서 그려지지 않을 뿐, 자리는 그대로라 나머지 버튼이 움직이지 않는다.
 */
export function headerSlots(width: number, layout: LayoutKind): HeaderSlots {
  const w = HEADER_WIDTHS[layout];
  const fullscreen = { x: width - EDGE - w.fullscreen, width: w.fullscreen };
  const settings = { x: fullscreen.x - GAP - w.settings, width: w.settings };
  const memo = { x: settings.x - GAP - w.memo, width: w.memo };
  const next = { x: memo.x - GAP - w.next, width: w.next };
  const prev = { x: next.x - GAP - w.prev, width: w.prev };
  const contents = { x: EDGE, width: w.contents };
  const titleX = contents.x + contents.width + TITLE_GAP;
  return { contents, title: { x: titleX, width: prev.x - TITLE_GAP - titleX }, prev, next, memo, settings, fullscreen };
}

// ─── 아래 줄 (5.3) ─────────────────────────────────────────

export type FooterWidths = { activity: number; stop: number; tempo: number; sound: number };

/** 5.3 표의 세 줄. 키는 표의 무대 폭 */
export const FOOTER_ROWS = {
  1920: { activity: 208, stop: 150, tempo: 210, sound: 170 },
  1728: { activity: 184, stop: 140, tempo: 200, sound: 170 },
  1440: { activity: 168, stop: 120, tempo: 150, sound: 140 },
} as const satisfies Record<number, FooterWidths>;
export type FooterRow = keyof typeof FOOTER_ROWS;

/** 활동 버튼 뒤 정지 버튼까지 (5.3) */
export const STOP_GAP = 24;

/**
 * 표에 없는 무대 폭(화면 비율이 16:9·16:10·4:3 이 아닐 때)은 가까운 줄을 쓴다(이 규칙은 설계서에 없다):
 * 좁은 배치(1440~1699)는 1440 줄, 넓은 배치는 1800 이상이면 1920 줄, 그보다 좁으면 1728 줄.
 */
export function footerRow(width: number, layout: LayoutKind): FooterRow {
  if (layout === 'narrow') return 1440;
  return width >= 1800 ? 1920 : 1728;
}

export type FooterSlots = { activities: Slot[]; stop: Slot; tempo: Slot; sound: Slot };

/**
 * 아래 줄 자리. 활동 버튼 다섯 개는 왼쪽 끝에서 40 안쪽부터 12씩 띄우고, 정지는 그 뒤 24,
 * 소리는 오른쪽 끝에서 40 안쪽, 빠르기는 소리 왼쪽 12. (1440: 정지 끝 1072, 빠르기 시작 1098 — 둘 사이 26)
 */
export function footerSlots(width: number, layout: LayoutKind): FooterSlots {
  const w = FOOTER_ROWS[footerRow(width, layout)];
  const activities = Array.from({ length: 5 }, (_, i) => ({ x: EDGE + i * (w.activity + GAP), width: w.activity }));
  const last = activities[4];
  const sound = { x: width - EDGE - w.sound, width: w.sound };
  const tempo = { x: sound.x - GAP - w.tempo, width: w.tempo };
  return { activities, stop: { x: last.x + last.width + STOP_GAP, width: w.stop }, tempo, sound };
}

// ─── 글 ────────────────────────────────────────────────────

/** 위 줄 이전·다음 버튼의 글: 넓은 배치 "이전 차시"·"다음 차시", 좁은 배치 "이전"·"다음" (5.2) */
export const prevLabel = (layout: LayoutKind): string => (layout === 'wide' ? '이전 차시' : '이전');
export const nextLabel = (layout: LayoutKind): string => (layout === 'wide' ? '다음 차시' : '다음');

/** 빠르기 버튼의 이름 줄과 상태 줄 (5.3): "빠르기 60" / "반복 끔 · 예비박 켬" */
export const tempoName = (bpm: number): string => `빠르기 ${bpm}`;
export const tempoStatus = (repeat: boolean, countIn: boolean): string => `반복 ${repeat ? '켬' : '끔'} · 예비박 ${countIn ? '켬' : '끔'}`;
