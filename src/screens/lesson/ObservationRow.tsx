// 관찰 한 항목 (설계서 5.11): 항목 이름 + 네 칸(미확인 · 혼자 가능 · 힌트로 가능 · 다시 연습). 누르면 바로 저장한다.
// 저장 키는 "L05:음 위치" 꼴(observationStore). 학급 단위 기록이고 학생 이름·점수는 없다.
import type { LessonId } from '../../content';
import type { ObservationItem } from '../../content/observations';
import { OBSERVATION_VALUES, observationKey, useObservations, type Observation } from '../../state/observationStore';
import { Segmented } from '../../ui/Segmented';

export function ObservationRow({ lessonId, item }: { lessonId: LessonId; item: ObservationItem }) {
  const key = observationKey(lessonId, item);
  const value = useObservations((s) => s.items[key]) ?? '미확인';
  return (
    <div className="mp-obs" data-testid={`observe-row-${item}`}>
      <p className="mp-obs-name">{item}</p>
      <Segmented<Observation>
        aria-label={`${item} 관찰`}
        size="compact"
        className="mp-obs-seg"
        value={value}
        onValueChange={(next) => useObservations.getState().set(key, next)}
        options={OBSERVATION_VALUES.map((level) => ({ value: level, label: level, testId: `observe-${item}-${level}` }))}
      />
    </div>
  );
}
