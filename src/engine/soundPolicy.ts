// 소리 규칙 (설계서 6.3). 활동과 소리 설정으로 "무엇이 소리 나는가"를 한 곳에서 정한다.
// 건반·재생·화면은 소리를 낼지 스스로 판단하지 않고 soundPlan() 의 결과만 따른다.
// 소리 끔이면 어디서도 소리가 나지 않는다. 화면의 움직임(건반 눌림·손·커서·예비박 숫자)은 소리와 상관없이 그대로다.

/** 활동 다섯 가지: 보기 · 손연습 · 시범 듣기 · 함께 연주 · 확인 (설계서 6.1) */
export type Activity = 'look' | 'hands' | 'listen' | 'play' | 'check';

export type SoundPlan = {
  /** 건반을 눌렀을 때(그림 클릭·숫자키) 나는 소리 */
  keys: boolean;
  /** 앱 시범음 */
  guide: boolean;
  /** 예비박 소리(숫자는 소리와 상관없이 화면에 보인다) */
  countIn: boolean;
  /** 박자 소리 */
  beat: boolean;
};

/**
 * 활동별 소리를 정하는 설정 네 항목. 설계서의 `Pick<Settings, …>` 와 모양이 같다.
 * settingsStore 는 N4-1 에서 생기므로 지금은 같은 모양의 타입을 여기 둔다. Settings 를 그대로 넘겨도 된다.
 */
export type SoundSettings = { soundOn: boolean; countIn: boolean; followGuide: boolean; metronome: boolean };

export function soundPlan(activity: Activity, s: SoundSettings): SoundPlan {
  // 부를 때마다 새 객체를 돌려준다. 받는 쪽이 고쳐도 다음 호출에 영향이 없도록.
  if (!s.soundOn || activity === 'hands') return { keys: false, guide: false, countIn: false, beat: false }; // 소리 끔 · 손연습은 완전 무음
  switch (activity) {
    case 'look':
      return { keys: true, guide: false, countIn: false, beat: false }; // 보기는 자동 재생하지 않는다
    case 'listen':
      return { keys: true, guide: true, countIn: s.countIn, beat: s.metronome };
    case 'play':
      return { keys: true, guide: s.followGuide, countIn: s.countIn, beat: s.metronome };
    case 'check':
      return { keys: true, guide: true, countIn: false, beat: false }; // 시범음은 박 세기의 '들려주기'만 시작한다
  }
}
