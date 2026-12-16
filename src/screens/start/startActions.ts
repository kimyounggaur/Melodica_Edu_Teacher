// '수업 시작'과 차시 버튼 (설계서 5.1): 한 번의 클릭 안에서 ① 소리 장치를 깨우고 ② 설정이 켜져 있으면 전체화면으로 바꾸고 ③ 차시를 연다.
// 전체화면·소리가 거절돼도 수업은 연다(조용히 넘어간다). 둘은 같은 클릭 안에서 바로 요청하고(사용자 동작이 살아 있는 동안), 끝나길 기다린 뒤 연다.
import type { LessonId } from '../../content';
import { wakeAudio } from '../../state/audioStatus';
import { openLesson } from '../../state/playbackControl';
import { useSettings } from '../../state/settingsStore';

export async function startLesson(id: LessonId): Promise<void> {
  const { soundOn, fullscreenOnStart } = useSettings.getState();
  const jobs: Promise<unknown>[] = [];
  if (soundOn) jobs.push(wakeAudio().catch(() => false));
  if (fullscreenOnStart && !document.fullscreenElement) jobs.push(document.documentElement.requestFullscreen().catch(() => undefined));
  await Promise.all(jobs);
  openLesson(id);
}
