// 음 익히기 부품의 글자와 표시 시험 (설계서 5.5·5.7, N5-1): 칩·손자리 단추·손 따로 보기가 학생이 읽을 글자를 갖는지.
// 서버 렌더(renderToStaticMarkup)로 마크업만 본다 — 누르면 무슨 일이 일어나는지는 lesson-choice.test.ts 와 브라우저 시험이 본다.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { HAND_PICTURE, HAND_PICTURE_ALT, HandAlonePicture, handAloneLabel } from '../../src/screens/lesson/HandAlone';
import { lessonViewOf } from '../../src/screens/lesson/lessonView';
import { NoteChips } from '../../src/screens/lesson/NoteChips';
import { positionButtonLabel } from '../../src/screens/lesson/PositionButton';
import { kindScreenOf } from '../../src/lesson-kinds';

const html = (view: ReturnType<typeof lessonViewOf>) => renderToStaticMarkup(createElement(NoteChips, { view }));

describe('NoteChips: 이 차시의 음을 칩으로', () => {
  test('1차시: 도 · 높은 도. 처음에는 첫 음이 골라져 있다(체크 표시와 aria-pressed)', () => {
    const out = html(lessonViewOf('L01', undefined, null, true));
    expect(out).toContain('data-testid="note-chips"');
    expect(out).toContain('aria-label="음 고르기"');
    expect(out.match(/<button/g)).toHaveLength(2);
    expect(out).toContain('data-testid="note-chip-60"');
    expect(out).toContain('data-testid="note-chip-72"');
    expect(out.indexOf('도')).toBeLessThan(out.indexOf('높은 도'));
  });

  test('고른 음 하나만 선택 표시: 7차시 라(69)를 고르면 그 칩만', () => {
    const out = html(lessonViewOf('L07', { noteIndex: 2 }, null, true));
    const chips = out.split('<button').slice(1);
    expect(chips).toHaveLength(5); // 파 솔 라 시 높은 도
    const selected = chips.filter((chip) => chip.includes('aria-pressed="true"'));
    expect(selected).toHaveLength(1);
    expect(selected[0]).toContain('data-testid="note-chip-69"');
  });

  test('칩 글자는 계이름(높은 도는 "높은 도")이고 학생 글자로 표시한다', () => {
    const out = html(lessonViewOf('L07', undefined, null, true));
    for (const name of ['파', '솔', '라', '시', '높은 도']) expect(out).toContain(name);
    expect(out).toContain('data-audience="student"');
  });

  test('5차시: 도 레 미 세 칩', () => {
    const out = html(lessonViewOf('L05', { noteIndex: 1 }, null, true));
    expect(out.match(/<button/g)).toHaveLength(3);
    expect(out).toContain('data-testid="note-chip-62"');
  });
});

describe('단추 글자', () => {
  test('손자리: 지금의 반대편 이름을 쓴다(눌러서 가는 곳)', () => {
    expect(positionButtonLabel('f-position')).toBe('도 자리로 바꾸기');
    expect(positionButtonLabel('c-position')).toBe('파 자리로 바꾸기');
  });
  test('손 따로 보기: 보기 전에는 하려는 일, 보는 중에는 돌아갈 곳', () => {
    expect(handAloneLabel(false)).toBe('손 따로 보기');
    expect(handAloneLabel(true)).toBe('건반으로 돌아가기');
  });
});

describe('손 따로 보기 그림', () => {
  test('1.x 의 손 그림 파일을 배포 주소 아래에서 읽고, 대체 글을 갖는다', () => {
    expect(HAND_PICTURE.endsWith('illustrations/04_fingers.svg')).toBe(true);
    expect(HAND_PICTURE_ALT).toContain('손 1~5');
    const out = renderToStaticMarkup(createElement(HandAlonePicture));
    expect(out).toContain(`src="${HAND_PICTURE}"`);
    expect(out).toContain('data-testid="hand-alone-picture"');
    expect(out).toContain(`alt="${HAND_PICTURE_ALT}"`);
  });
});

describe('차시 유형 화면(lesson-kinds)', () => {
  test('음 익히기는 칩과 건반 머리말 조작을 갖는다', () => {
    const screen = kindScreenOf('explore');
    expect(screen.Chips).toBe(NoteChips);
    expect(screen.KeyboardControls).toBeTypeOf('function');
  });
  test('칩도 건반 머리말 조작도 없는 유형(숨·두 음 연결)과 아직 만들지 않은 유형은 그 조각이 비어 있다', () => {
    for (const kind of ['breath', 'pairs', 'piece', 'review'] as const) {
      const screen = kindScreenOf(kind);
      expect(screen.Chips ?? null, kind).toBeNull();
      expect(screen.KeyboardControls ?? null, kind).toBeNull();
    }
  });
  test('손자리 이동은 단계 목록(Steps)과 손 층(Hand)과, 좁은 배치의 건반 머리말 단추를 갖고 음 칩은 없다', () => {
    const screen = kindScreenOf('shift');
    expect(screen.Steps).toBeTypeOf('function');
    expect(screen.Hand).toBeTypeOf('function');
    expect(screen.KeyboardControls).toBeTypeOf('function');
    expect(screen.Chips ?? null).toBeNull();
  });
});
