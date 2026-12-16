// 지도 메모·관찰 (설계서 5.11): 넓은 배치는 지금 패널 자리, 좁은 배치는 건반 카드 자리에 열린다(다른 영역 위에 뜨지 않는다, B9).
// 맨 위 띠 "학생 화면에도 보입니다" · 오늘의 목표 · 쉽게 시작하기 · 한 걸음 더 · 교재 쪽수 · 오늘의 관찰(5항목 × 4단계) · 메모 닫기.
// 열면 재생은 이미 일시정지돼 있다(위 줄 '메모' 버튼). 활동 버튼을 누르면 저절로 닫힌다(playbackControl). 메모 안은 세로로 스크롤한다(교사용).
import type { RegionName } from '../../stage/regions';
import { Region } from '../../stage/Region';
import type { Lesson } from '../../content';
import { OBSERVATION_ITEMS } from '../../content/observations';
import { useLesson } from '../../state/lessonStore';
import { Button } from '../../ui/Button';
import { ObservationRow } from './ObservationRow';

const pagesText = (pages: number[]): string => (pages.length > 0 ? `그림 교재 ${pages.join(', ')}쪽 기반 · ` : '');

export function MemoPanel({ lesson, region }: { lesson: Lesson; region: RegionName }) {
  return (
    <Region name={region} className="lc-card mp-panel" data-tone="memo">
      <div className="mp-scroll" data-testid="memo-panel" tabIndex={0}>
        <p className="mp-band">학생 화면에도 보입니다</p>
        <section className="mp-block">
          <h3>오늘의 목표</h3>
          <p>{lesson.objective}</p>
        </section>
        <section className="mp-block">
          <h3>쉽게 시작하기</h3>
          <p>{lesson.teacher.easy}</p>
        </section>
        <section className="mp-block">
          <h3>한 걸음 더</h3>
          <p>{lesson.teacher.extension}</p>
        </section>
        <p className="mp-source">{`${pagesText(lesson.sourcePages)}실제 자세와 소리는 교사가 확인합니다.`}</p>
        <section className="mp-block" aria-label="오늘의 관찰 · 학급 단위">
          <h3>오늘의 관찰 · 학급 단위</h3>
          {OBSERVATION_ITEMS.map((item) => (
            <ObservationRow key={item} lessonId={lesson.id} item={item} />
          ))}
        </section>
        <Button label="메모 닫기" data-testid="memo-close" onClick={() => useLesson.getState().setMemoOpen(false)} />
      </div>
    </Region>
  );
}
