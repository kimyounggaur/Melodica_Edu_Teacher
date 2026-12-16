// 시작 화면이 보여 줄 것을 정하는 계산 시험 (설계서 5.1): 지난번 차시·다음 차시·'수업 시작' 아래 줄.
import { describe, expect, test } from 'vitest';
import { content, type LessonId } from '../../src/content';
import { heroOf, nextLessonId, type HeroInput } from '../../src/screens/start/startModel';

const base: HeroInput = { saved: true, lastId: 'L05', soundOn: true, fullscreenOnStart: true, fullscreenActive: false };

describe('nextLessonId', () => {
  test('차시 번호 순서로 다음 차시를 준다', () => {
    expect(nextLessonId('L01')).toBe('L02');
    expect(nextLessonId('L05')).toBe('L06');
    expect(nextLessonId('L11')).toBe('L12');
  });

  test('12차시 다음은 없다', () => {
    expect(nextLessonId('L12')).toBeNull();
  });

  test('열두 차시 모두 자기 번호의 다음이다', () => {
    content.lessons.forEach((lesson, i) => {
      const expected = content.lessons[i + 1]?.id ?? null;
      expect(nextLessonId(lesson.id)).toBe(expected);
    });
  });
});

describe('heroOf', () => {
  test('저장된 지난번 차시가 있으면 그 차시와 다음 차시를 보인다', () => {
    const hero = heroOf(base);
    expect(hero.chip).toBe('지난번에 한 차시 · 5차시');
    expect(hero.lesson.id).toBe('L05');
    expect(hero.next?.id).toBe('L06');
    expect(hero.sub).toBe('5차시 · 소리 켬 · 전체화면');
  });

  test('처음 쓰는 컴퓨터(저장된 것 없음)는 1차시를 처음 시작으로 보이고 다음 차시 단추는 없다', () => {
    const hero = heroOf({ ...base, saved: false, lastId: 'L01' });
    expect(hero.chip).toBe('처음 시작 · 1차시');
    expect(hero.next).toBeNull();
    expect(hero.sub).toBe('1차시 · 소리 켬 · 전체화면');
  });

  test('저장돼 있어도 마지막 12차시면 다음 차시 단추는 없다', () => {
    expect(heroOf({ ...base, lastId: 'L12' }).next).toBeNull();
  });

  test("'수업 시작' 아래 줄: 소리를 끄면 '소리 끔', 전체화면을 안 쓰거나 이미 전체화면이면 '전체화면'을 뺀다", () => {
    expect(heroOf({ ...base, soundOn: false }).sub).toBe('5차시 · 소리 끔 · 전체화면');
    expect(heroOf({ ...base, fullscreenOnStart: false }).sub).toBe('5차시 · 소리 켬');
    expect(heroOf({ ...base, fullscreenActive: true }).sub).toBe('5차시 · 소리 켬');
    expect(heroOf({ ...base, soundOn: false, fullscreenOnStart: false }).sub).toBe('5차시 · 소리 끔');
  });

  test('모든 차시에서 이름·목표가 비어 있지 않다', () => {
    for (const lesson of content.lessons) {
      const hero = heroOf({ ...base, lastId: lesson.id as LessonId });
      expect(hero.lesson.title.length).toBeGreaterThan(0);
      expect(hero.lesson.objective.length).toBeGreaterThan(0);
    }
  });
});
