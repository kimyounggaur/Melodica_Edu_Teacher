// 시작 화면이 보여 줄 것을 정하는 계산 (설계서 5.1). 화면은 이 값을 그대로 그리기만 한다.
//  · 저장된 지난번 차시가 있으면 그 차시를 크게 보이고 '다음 차시로'를 곁들인다.
//  · 처음 쓰는 컴퓨터(저장된 것 없음)는 1차시를 '처음 시작'으로 보이고 '다음 차시로'는 없다.
import { content, lessonById, type LessonId } from '../../content';
import type { Lesson } from '../../content/schema';

/** 다음 차시(마지막 12차시 다음은 없다) */
export function nextLessonId(id: LessonId): LessonId | null {
  const i = content.lessons.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < content.lessons.length ? content.lessons[i + 1].id : null;
}

export type HeroInput = {
  saved: boolean;
  lastId: LessonId;
  soundOn: boolean;
  fullscreenOnStart: boolean;
  /** 이미 전체화면이면 '전체화면으로 바뀌어요'라고 알릴 필요가 없다 */
  fullscreenActive: boolean;
};

export type Hero = {
  /** 머리 표: "지난번에 한 차시 · 5차시" 또는 "처음 시작 · 1차시" */
  chip: string;
  lesson: Lesson;
  /** '수업 시작' 단추 아래 줄: 누르면 일어나는 일 — "5차시 · 소리 켬 · 전체화면" */
  sub: string;
  /** '다음 차시로'로 갈 차시(없으면 단추를 숨긴다) */
  next: Lesson | null;
};

export function heroOf(input: HeroInput): Hero {
  const lesson = lessonById(input.lastId);
  const nextId = input.saved ? nextLessonId(lesson.id) : null;
  const parts = [`${lesson.number}차시`, input.soundOn ? '소리 켬' : '소리 끔'];
  if (input.fullscreenOnStart && !input.fullscreenActive) parts.push('전체화면');
  return {
    chip: input.saved ? `지난번에 한 차시 · ${lesson.number}차시` : `처음 시작 · ${lesson.number}차시`,
    lesson,
    sub: parts.join(' · '),
    next: nextId ? lessonById(nextId) : null,
  };
}
