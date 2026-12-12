// 박 표시 (설계서 5.6의 6행): 점 4개 + "1마디 · 2박째". 재생이 아닐 때는 점이 모두 꺼져 있고 글은 "4/4 · 빠르기 60".
// 지금 박과 글은 재생 값(playbackShown.ts)이 정하고, 여기는 받은 값을 그리기만 한다.
import type { Shown } from './playbackShown';

/** 점 줄: 박자(3·4)만큼의 점, 지금 박(0부터)의 점만 켠다. 장식이라 읽는 프로그램에는 숨기고, 뜻은 옆의 글이 말한다 */
export function BeatDots({ meter, beat }: { meter: 3 | 4; beat: number | null }) {
  return (
    <span className="lc-dots" data-testid="beat-dots" aria-hidden="true">
      {Array.from({ length: meter }, (_, i) => (
        <span key={i} className="lc-dot" data-on={beat === i} />
      ))}
    </span>
  );
}

/** 점 줄 + 글. 재생하고 있지 않을 때의 글은 박자와 빠르기, 예비박·재생 중에는 "예비박 · 2박째"·"1마디 · 2박째" */
export function BeatDisplay({ meter, shown }: { meter: 3 | 4; shown: Pick<Shown, 'dot' | 'beatText' | 'active'> }) {
  return (
    <div className="lc-beat" data-testid="beat-display" data-active={shown.active}>
      <BeatDots meter={meter} beat={shown.dot} />
      <span className="lc-beat-text" data-testid="beat-text">{shown.beatText}</span>
    </div>
  );
}
