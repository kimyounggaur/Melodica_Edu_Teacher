// 박 표시 (설계서 5.6의 6행): 점 4개 + "1마디 · 2박째". 재생이 아닐 때는 점이 모두 꺼져 있고 글은 "4/4 · 빠르기 60".
// 재생 중의 지금 박은 재생 스냅샷에서 오는데, 그 연결은 N4-4 가 한다 — 여기는 받은 값을 그리기만 한다.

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

/** 점 줄 + 글. 지금 재생하고 있지 않을 때의 글은 박자와 빠르기다 */
export function BeatDisplay({ meter, bpm }: { meter: 3 | 4; bpm: number }) {
  return (
    <div className="lc-beat" data-testid="beat-display">
      <BeatDots meter={meter} beat={null} />
      <span className="lc-beat-text">{`${meter}/4 · 빠르기 ${bpm}`}</span>
    </div>
  );
}
