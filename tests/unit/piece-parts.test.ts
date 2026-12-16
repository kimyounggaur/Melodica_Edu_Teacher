// 연습곡·복습 화면 부품의 글자와 표시 시험 (설계서 5.4·5.7, N5-5): 악보 카드 머리말의 연습 고르기와 구간 칩.
// 서버 렌더(renderToStaticMarkup)로 마크업만 본다 — 누르면 무슨 일이 일어나는지는 lesson-choice.test.ts 와 브라우저 시험이 본다.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { kindScreenOf } from '../../src/lesson-kinds';
import { PracticePicker } from '../../src/screens/lesson/PracticePicker';
import { RangeChips } from '../../src/screens/lesson/RangeChips';
import { lessonViewOf } from '../../src/screens/lesson/lessonView';
import type { LessonId } from '../../src/content';
import type { PerLesson } from '../../src/storage/shapes';

const view = (id: LessonId, choice?: PerLesson) => lessonViewOf(id, choice, null, true);
const picker = (id: LessonId, choice?: PerLesson) => renderToStaticMarkup(createElement(PracticePicker, { view: view(id, choice) }));
const chips = (id: LessonId, choice?: PerLesson) => renderToStaticMarkup(createElement(RangeChips, { view: view(id, choice) }));
const labelsOf = (html: string) => [...html.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);
const pressedOf = (html: string) => html.split('<button').slice(1).filter((b) => b.includes('aria-pressed="true"'));

describe('연습 고르기 (PracticePicker): 10~12차시', () => {
  test('10차시: 연습곡 · 리듬 A · 리듬 B · 리듬 C, 처음에는 연습곡이 골라져 있다', () => {
    const out = picker('L10');
    expect(out).toContain('aria-label="연습 고르기"');
    expect(labelsOf(out)).toEqual(['연습곡', '리듬 A', '리듬 B', '리듬 C']);
    const pressed = pressedOf(out);
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toContain('data-testid="practice-wb-exercise-steps-01"');
  });
  test('11차시: 높은 자리 산책 · 붙임줄', () => {
    const out = picker('L11');
    expect(out).toContain('aria-label="연습 고르기"');
    expect(labelsOf(out)).toEqual(['높은 자리 산책', '붙임줄']);
    expect(out).toContain('data-testid="practice-wb-exercise-high-02"');
    expect(out).toContain('data-testid="practice-tie-demo"');
  });
  test('12차시: 발표할 연습 네 가지 — 작은 계단 · 높은 자리 · 리듬 A · 붙임줄 (묶음 이름표만 다르다)', () => {
    const out = picker('L12');
    expect(out).toContain('aria-label="발표할 연습"');
    expect(out).not.toContain('aria-label="연습 고르기"');
    expect(labelsOf(out)).toEqual(['작은 계단', '높은 자리', '리듬 A', '붙임줄']);
  });
  test('고른 연습만 선택 표시: 리듬 B 를 고르면 그 칩만 aria-pressed', () => {
    const pressed = pressedOf(picker('L10', { pieceId: 'rhythm-b' }));
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toContain('data-testid="practice-rhythm-b"');
  });
  test('칩은 모두 보이는 글자를 가진다(그림만 있는 칩이 없다)', () => {
    for (const id of ['L10', 'L11', 'L12'] as const) {
      for (const button of picker(id).split('<button').slice(1)) expect(button.replace(/<[^>]*>/g, '').trim().length, id).toBeGreaterThan(0);
    }
  });
});

describe('구간 칩 (RangeChips)', () => {
  test('두 마디 연습(10차시 연습곡): 전체 · 1마디 · 2마디, 처음에는 전체', () => {
    const out = chips('L10');
    expect(out).toContain('aria-label="연습 구간"');
    expect(out).toContain('data-testid="range-chips"');
    expect(labelsOf(out)).toEqual(['전체', '1마디', '2마디']);
    for (const id of ['range-all', 'range-bar1', 'range-bar2']) expect(out).toContain(`data-testid="${id}"`);
    const pressed = pressedOf(out);
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toContain('data-testid="range-all"');
  });
  test.each([
    ['first', 'range-bar1'],
    ['second', 'range-bar2'],
    ['all', 'range-all'],
  ] as const)('저장된 구간 %s 이면 %s 칩만 선택 표시', (range, testId) => {
    const pressed = pressedOf(chips('L10', { range }));
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toContain(`data-testid="${testId}"`);
  });
  test('고른 칩은 색만으로 알리지 않는다: 체크 그림이 글자 앞에 붙는다', () => {
    const selected = pressedOf(chips('L10', { range: 'second' }))[0];
    expect(selected).toContain('<svg');
    const others = chips('L10', { range: 'second' }).split('<button').slice(1).filter((b) => !b.includes('aria-pressed="true"'));
    expect(others).toHaveLength(2);
    for (const other of others) expect(other).not.toContain('<svg');
  });
  test('11차시 높은 자리 산책(두 마디)도 같은 칩 셋', () => {
    expect(labelsOf(chips('L11'))).toEqual(['전체', '1마디', '2마디']);
    expect(labelsOf(chips('L12'))).toEqual(['전체', '1마디', '2마디']);
  });
  test.each([
    ['L10', 'rhythm-a'],
    ['L10', 'rhythm-b'],
    ['L10', 'rhythm-c'],
    ['L11', 'tie-demo'],
    ['L12', 'tie-demo'],
  ] as const)('한 마디짜리 연습(%s · %s): 흐리게 두지 않고 칩을 모두 숨긴다(4.6)', (id, pieceId) => {
    expect(chips(id, { pieceId })).toBe('');
  });
  test('한 마디짜리 연습에 2마디가 저장돼 있어도 칩이 없고, 두 마디 연습으로 돌아오면 그 구간이 골라져 있다', () => {
    expect(chips('L10', { pieceId: 'rhythm-a', range: 'second' })).toBe('');
    expect(view('L10', { pieceId: 'rhythm-a', range: 'second' }).practiceRange).toBe('all');
    const back = pressedOf(chips('L10', { pieceId: 'wb-exercise-steps-01', range: 'second' }));
    expect(back[0]).toContain('data-testid="range-bar2"');
  });
});

describe('연습곡·복습 유형 화면(lesson-kinds)', () => {
  test('10·11차시(piece)와 12차시(review)는 악보 카드 머리말 조작(연습 고르기 + 구간 칩)만 갖는다', () => {
    for (const kind of ['piece', 'review'] as const) {
      const screen = kindScreenOf(kind);
      expect(screen.ScoreControls, kind).toBeTypeOf('function');
      expect(screen.Chips ?? null, kind).toBeNull();
      expect(screen.KeyboardControls ?? null, kind).toBeNull();
      expect(screen.Steps ?? null, kind).toBeNull();
      expect(screen.Hand ?? null, kind).toBeNull();
    }
  });
  test('머리말 조작은 연습 고르기 다음에 구간 칩이 온다(구간 칩이 맨 오른쪽, 5.4)', () => {
    const ScoreControls = kindScreenOf('piece').ScoreControls;
    if (!ScoreControls) throw new Error('ScoreControls 가 없어요');
    const out = renderToStaticMarkup(createElement(ScoreControls, { view: view('L10') }));
    expect(out.indexOf('data-testid="practice-picker"')).toBeGreaterThanOrEqual(0);
    expect(out.indexOf('data-testid="practice-picker"')).toBeLessThan(out.indexOf('data-testid="range-chips"'));
  });
});
