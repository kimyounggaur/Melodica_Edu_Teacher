// 첫 화면의 건반 그림 (설계서 5.1): 도(C4)~높은 도(C5) 흰건반 8개 위에 이 차시에서 쓰는 음을 칠해 보여 준다.
// 오른손 번호가 있는 차시(display.hand)는 칠한 건반 위에 번호 동그라미를 붙인다. 눌러 보는 그림이 아니라 "이 차시는 이 자리예요"를 알리는 그림이다.
import type { Lesson } from '../../content/schema';
import { fingerFor, solfege } from '../../music/domain';

const WHITE_MIDI = [60, 62, 64, 65, 67, 69, 71, 72];
/** 검은건반 5개의 왼쪽 자리(그림 너비의 %) — 흰건반 8개 기준으로 도·레 사이, 레·미 사이, 파·솔 사이, 솔·라 사이, 라·시 사이 */
const BLACK_LEFT = [8.875, 21.375, 46.375, 58.875, 71.375];

export function KeyboardThumb({ lesson }: { lesson: Lesson }) {
  const used = new Set(lesson.notes);
  const names = WHITE_MIDI.filter((m) => used.has(m)).map(solfege).join(' ');
  return (
    <div className="st-thumb" role="img" aria-label={`이 차시의 건반: ${names}`} data-testid="start-thumb">
      <div className="st-thumb-keys">
        {WHITE_MIDI.map((midi) => {
          const on = used.has(midi);
          const finger = on && lesson.display.hand ? fingerFor(midi, lesson.position) : null;
          return (
            <div key={midi} className="st-thumb-key" data-on={on ? 'true' : undefined} data-midi={midi}>
              {on && finger !== null && <span className="st-thumb-finger">{finger}</span>}
              {on && <span className="st-thumb-name">{solfege(midi)}</span>}
            </div>
          );
        })}
      </div>
      {BLACK_LEFT.map((left) => (
        <div key={left} className="st-thumb-black" style={{ left: `${left}%` }} />
      ))}
    </div>
  );
}
