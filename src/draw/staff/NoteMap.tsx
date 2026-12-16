import { useMemo } from 'react';
import { Staff, type StaffProps } from './Staff';

/**
 * 음 지도 (설계서 5.4): 음 익히기 차시(1·2·5·6·7차시)와 확인 문제 Q05가 보여 주는 악보.
 * 그 차시의 음을 온음표로 나란히 놓고 박자표 없이 그린다. 재생하면 고른 음이 강조되고(currentIndex), 쉬는 박에는 null로 강조를 끈다.
 */
export function NoteMap({ notes, ...rest }: Omit<StaffProps, 'score' | 'currentBeat'> & { notes: readonly number[] }) {
  const score = useMemo(() => ({ kind: 'map', notes }) as const, [notes]);
  return <Staff score={score} label="음 지도" {...rest} />;
}
