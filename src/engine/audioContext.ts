// 소리 장치는 앱에 하나입니다 (설계서 6.7, 원 설계서 22.1). 화면이 다시 그려져도 새로 만들지 않습니다.
// 시험 프로젝트에서 검증한 방식입니다: 첫 클릭 → 장치 1개, 발음 1회.
let context: AudioContext | null = null;

/**
 * 소리 장치를 만들고 깨웁니다. 반드시 사용자 동작(클릭·키 누름) 안에서 부릅니다(브라우저 자동 재생 규칙).
 * 이미 깨어 있으면 아무것도 하지 않습니다. 깨우지 못하면(막힘·미지원) 예외를 던지고, 부른 쪽이 무음으로 이어 갑니다.
 */
export async function ensureAudio(): Promise<AudioContext> {
  if (!context || context.state === 'closed') context = new AudioContext({ latencyHint: 'interactive' });
  if (context.state !== 'running') await context.resume();
  return context;
}

/** 장치를 만들거나 깨우지 않고, 지금 있는 것만 봅니다. 없거나 닫혔으면 null. */
export function currentAudio(): AudioContext | null {
  return context && context.state !== 'closed' ? context : null;
}

/** 장치를 닫습니다(엔진을 치울 때·시험). 다음 ensureAudio 가 새로 만듭니다. */
export function closeAudio(): void {
  const old = context;
  context = null;
  if (old && old.state !== 'closed') void old.close();
}
