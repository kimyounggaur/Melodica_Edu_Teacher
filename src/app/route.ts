// 주소로 정하는 화면. 순수 함수라 시험할 수 있다.
//  ?gallery=1   부품 모음 (N1-3)
//  ?lesson=L05  그 차시의 수업 화면을 바로 연다 (설계서 N4-2: 미리보기 확인과 화면 테스트용이고, 목차가 생긴 뒤에도 유지한다.
//               마지막 차시 저장보다 앞선다). 모르는 차시 번호는 무시한다.
//  그 밖에는 시작 화면이 자리할 곳 (N7-1 전까지는 빈 수업 화면 틀)
import { content, type LessonId } from '../content';

export type Route = { kind: 'gallery' } | { kind: 'lesson'; id: LessonId } | { kind: 'start' };

export function routeOf(search: string): Route {
  const params = new URLSearchParams(search);
  if (params.has('gallery')) return { kind: 'gallery' };
  const lesson = content.lessons.find((l) => l.id === params.get('lesson'));
  return lesson ? { kind: 'lesson', id: lesson.id } : { kind: 'start' };
}
