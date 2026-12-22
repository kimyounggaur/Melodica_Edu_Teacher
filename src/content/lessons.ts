// 12개 차시 (설계서 7.2 표, 7.3 확인 배정, 5.7 화면별 조작)
// 제목·목표·쉽게 시작하기·한 걸음 더·교재 쪽수·음·손자리는 1.x 그대로이고, 음악 내용(음·박·운지)은 하나도 바꾸지 않았다.
// 수행 지시는 7.2 에서 [바꿈]·[새]로 표시한 문장만 1.x 와 다르다. 차이 목록은 tests/unit/content.test.ts 가 고정한다.
import { PAIRS } from './practice';
import type { CheckRef, Lesson, PracticeItem, QuestionId } from './schema';

const C = 'c-position';
const F = 'f-position';

/** 확인 문항 연결 */
const q = (...ids: QuestionId[]): CheckRef[] => ids.map((id) => ({ kind: 'question', id }));
/** 연습 하나. instruction 을 생략하면 차시의 수행 지시를 쓴다. */
const item = (pieceId: string, label: string, instruction?: string): PracticeItem =>
  instruction === undefined ? { pieceId, label } : { pieceId, label, instruction };

// 여러 연습에서 같이 쓰는 수행 지시 (7.2)
const STEPS = '마지막 레의 한 박이 끝나면 멈춰요.'; // [바꿈]
const RHYTHM = "한 칸은 한 박. '계속'은 앞 음을 잇고, 쉼에도 박은 흘러요."; // [바꿈]
const WALK = '파에 엄지를 준비해요. 마지막 라 다음은 파, 솔은 건너뛰어요.'; // [바꿈]
const TIE = '같은 높이의 붙임줄은 소리를 다시 시작하지 않고 이어요.'; // [바꿈]

export const lessons: Lesson[] = [
  {
    id: 'L01', unitId: 'U1', number: 1,
    title: '검은건반 묶음에서 도 찾기', shortTitle: '도 찾기',
    objective: '2개·3개 묶음을 구별하고 도를 두 곳 찾아요.',
    kind: 'explore', position: C, notes: [60, 72],
    instruction: '검은건반 두 개 묶음의 바로 왼쪽 흰건반을 찾아보세요.',
    teacher: { easy: '완전한 두 개 묶음 하나를 먼저 가리켜요.', extension: '계이름을 가리고 두 옥타브의 도를 모두 찾아요.' },
    practice: [], controls: ['octave'],
    display: { hand: false, groups: true, nameBand: 'auto' },
    checks: q('Q01', 'Q04'), sourcePages: [2, 3, 34],
  },
  {
    id: 'L02', unitId: 'U1', number: 2,
    title: '오른손 번호와 편안한 손모양', shortTitle: '손 번호와 손모양',
    objective: '엄지부터 손 1·2·3·4·5를 연결해요.',
    kind: 'explore', position: C, notes: [60, 62, 64, 65, 67],
    instruction: '어깨와 손목의 힘을 빼고, 손끝을 건반 가까이에 준비하세요.',
    teacher: { easy: '손 1~3만 찾아 소리 없이 움직여요.', extension: '선생님이 부른 손번호의 음을 가리켜요.' },
    practice: [], controls: ['handAlone'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    checks: q('Q02'), sourcePages: [4, 5, 32, 33],
  },
  {
    id: 'L03', unitId: 'U2', number: 3,
    title: '짧고 편안한 소리와 긴 소리', shortTitle: '짧은 소리와 긴 소리',
    objective: '편안하게 시작하고 두 박 또는 네 박 뒤 멈춰요.',
    kind: 'breath', position: C, notes: [60],
    instruction: '가볍게 준비한 뒤 일정한 숨을 보내세요. 불편하면 멈추고 쉬어요.',
    teacher: { easy: '더 짧은 한 음만 불고 충분히 쉬어요.', extension: '두 박과 네 박의 길이를 비교해요. 오래 불기 경쟁은 하지 않아요.' },
    practice: [item('long2', '두 박'), item('long4', '네 박')], controls: [],
    display: { hand: false, groups: false, nameBand: 'auto' },
    // 계이름·손 번호를 가려도 물을 것이 없는 차시라서, 소리 길이를 묻는 박 세기 (7.3)
    checks: [{ kind: 'count', pieceIds: ['long2', 'long4'] }], sourcePages: [6, 9],
  },
  {
    id: 'L04', unitId: 'U2', number: 4,
    title: '텅잉과 쉼에도 이어지는 박', shortTitle: '텅잉과 쉼의 박',
    objective: '같은 숨에서 시작을 나누고, 쉬는 박도 세어요.',
    kind: 'breath', position: C, notes: [60],
    instruction: '도 건반을 유지한 채 부드러운 혀의 움직임으로 네 번 시작해요.',
    teacher: { easy: '두 번만 시작하고 충분히 쉬어요.', extension: '긴 음과 반복음을 듣고 무엇이 달라졌는지 말해요.' },
    practice: [
      item('tongue4', '네 번 텅잉'),
      item('rest4', '소리 둘 쉼 둘', '소리 둘, 쉼 둘. 쉬는 박에도 마음속으로 박을 세요.'), // [새]
      item('long4', '네 박', '한 음을 네 박 동안 고르게 불고 멈춰요.'), // [새]
      item('tie-demo', '붙임줄', TIE),
    ],
    controls: [],
    display: { hand: false, groups: false, nameBand: 'auto' },
    checks: q('Q07', 'NQ04'), sourcePages: [7, 8],
  },
  {
    id: 'L05', unitId: 'U3', number: 5,
    title: '도·레·미의 악보와 건반', shortTitle: '도·레·미',
    objective: '도 자리에서 도·레·미를 손 1·2·3과 연결해요.',
    kind: 'explore', position: C, notes: [60, 62, 64],
    instruction: '오선의 음 이름을 말하고 해당 건반을 찾아 누르세요.',
    teacher: { easy: '도와 레 두 음부터 확인해요.', extension: '계이름을 가리고 오선만 보고 찾아요.' },
    practice: [], controls: ['octave'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    // 문항이 없는 차시: 계이름 3개 + 손 번호 3개를 가리고 묻는다 (7.3)
    checks: [
      { kind: 'conceal', target: 'names', notes: [60, 62, 64] },
      { kind: 'conceal', target: 'fingers', notes: [60, 62, 64] },
    ],
    sourcePages: [9, 10, 11],
  },
  {
    id: 'L06', unitId: 'U3', number: 6,
    title: '파·솔과 도 자리의 다섯 음', shortTitle: '파·솔과 다섯 음',
    objective: '도 자리에서 파는 손 4, 솔은 손 5예요.',
    kind: 'explore', position: C, notes: [60, 62, 64, 65, 67],
    instruction: '파와 솔을 작게 누르고 떼세요. 손목을 꺾지 않아요.',
    teacher: { easy: '소리 없이 위치부터 찾고 선생님 시범을 들어요.', extension: '도·미·솔 중 들려주는 음을 찾아요.' },
    practice: [], controls: ['octave'],
    display: { hand: true, groups: false, nameBand: 'auto', hand3d: true },
    checks: [
      { kind: 'conceal', target: 'names', notes: [65, 67] },
      { kind: 'conceal', target: 'fingers', notes: [65, 67] },
    ],
    sourcePages: [12, 13],
  },
  {
    id: 'L07', unitId: 'U3', number: 7,
    title: '파 자리에서 라·시·높은 도', shortTitle: '라·시·높은 도',
    objective: '파에 엄지를 놓고 라·시·높은 도를 연결해요.',
    kind: 'explore', position: F, notes: [65, 67, 69, 71, 72],
    instruction: '현재 손자리는 파 자리예요. 높은 도는 이 연습에서 손 5로 눌러요.',
    teacher: { easy: '라와 높은 도 두 음을 먼저 확인해요.', extension: '파를 도 자리와 파 자리에서 각각 손 몇 번으로 누르는지 말해요.' },
    practice: [], controls: ['position', 'octave'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    checks: q('Q05', 'Q06', 'NQ01', 'Q03'), sourcePages: [14, 15, 16],
  },
  {
    id: 'L08', unitId: 'U4', number: 8,
    title: '두 음을 번갈아 연결하기', shortTitle: '두 음 연결하기',
    objective: '두 음을 한 박씩 네 번 연주한 뒤 쉬어요.',
    kind: 'pairs', position: C, notes: [60, 62],
    instruction: '앞 음을 떼며 다음 음을 눌러요. 두 음이 겹치지 않게 들어요.', // [바꿈]
    teacher: { easy: '두 음만 연주한 뒤 충분히 쉬어요.', extension: '다른 음 쌍을 골라 시작 손자리를 먼저 준비해요.' },
    practice: PAIRS.map((pair) => item(pair.id, pair.title)), controls: ['pair'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    // "지금 음 쌍의 계이름 2개" (7.3). 여기에는 처음 쌍(도 ↔ 레)을 담았고, 쌍을 바꾸면 확인 화면이 지금 쌍으로 바꿔 쓴다.
    checks: [{ kind: 'conceal', target: 'names', notes: [60, 62] }],
    sourcePages: [17, 18, 19, 20, 21, 22, 23],
  },
  {
    id: 'L09', unitId: 'U4', number: 9,
    title: '쉬는 박에 손자리 옮기기', shortTitle: '손자리 옮기기',
    objective: '건반을 떼고 손 전체를 도 자리에서 파 자리로 옮겨요.',
    kind: 'shift', position: C, notes: [60, 72],
    instruction: '떼기 → 들기 → 이동 → 준비. 이동하는 동안에는 소리를 쉬어요.',
    teacher: { easy: '박자 제한 없이 준비 신호를 기다려요.', extension: '넉넉한 쉼 안에서 이동한 뒤 높은 도를 손 5로 눌러요.' },
    practice: [item('shift-demo', '쉬는 동안 손자리 이동')], controls: ['steps'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    checks: q('Q08'), sourcePages: [24],
  },
  {
    id: 'L10', unitId: 'U5', number: 10,
    title: '작은 계단 연습곡과 네 칸 리듬', shortTitle: '연습곡과 네 칸 리듬',
    objective: '도 자리의 두 마디를 고른 박으로 연주해요.',
    kind: 'piece', position: C, notes: [60, 62, 64, 65, 67],
    instruction: STEPS,
    teacher: { easy: '첫 마디만 연주하고 충분히 쉬어요.', extension: '네 칸 리듬의 쉼에서도 박을 고르게 세어요.' },
    practice: [
      item('wb-exercise-steps-01', '연습곡'),
      item('rhythm-a', '리듬 A', RHYTHM),
      item('rhythm-b', '리듬 B', RHYTHM),
      item('rhythm-c', '리듬 C', RHYTHM),
    ],
    controls: ['range'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    checks: q('NQ02'), sourcePages: [25, 27],
  },
  {
    id: 'L11', unitId: 'U5', number: 11,
    title: '높은 자리 산책과 이어지는 소리', shortTitle: '높은 자리 산책',
    objective: '파 자리에서 연주하고 마지막 라에서 파로 건너뛰어요.',
    kind: 'piece', position: F, notes: [65, 67, 69, 71, 72],
    instruction: WALK,
    teacher: { easy: '첫 마디와 라→파 연결을 무음으로 먼저 연습해요.', extension: '붙임줄의 솔을 두 박 이어 보고, 파♯ 건반도 찾아요.' },
    practice: [item('wb-exercise-high-02', '높은 자리 산책'), item('tie-demo', '붙임줄', TIE)],
    controls: ['range'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    checks: q('NQ03'), sourcePages: [26, 27, 30, 31],
  },
  {
    id: 'L12', unitId: 'U6', number: 12,
    title: '그림 퀴즈와 작은 발표', shortTitle: '퀴즈와 작은 발표',
    objective: '배운 개념을 설명하고 다음 연습 하나를 골라요.',
    kind: 'review', position: C, notes: [60, 64, 67, 72],
    instruction: '문제를 함께 보고 답을 말해 보세요. 정답은 선생님이 공개해요.',
    teacher: { easy: '계이름과 손번호를 보며 한 마디만 발표해요.', extension: '파♯·붙임줄·쉼을 찾아 어떻게 연주하는지 설명해요.' },
    // 발표할 연습 (7.2의 [새] 목록). 지시는 같은 연습의 10·11차시 문장을 그대로 쓴다.
    practice: [
      item('wb-exercise-steps-01', '작은 계단', STEPS),
      item('wb-exercise-high-02', '높은 자리', WALK),
      item('rhythm-a', '리듬 A', RHYTHM),
      item('tie-demo', '붙임줄', TIE),
    ],
    controls: ['range'],
    display: { hand: true, groups: false, nameBand: 'auto' },
    // 12차시는 12문항 전부 (Q01~Q08, NQ01~NQ04 순서)
    checks: q('Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08', 'NQ01', 'NQ02', 'NQ03', 'NQ04'),
    sourcePages: [28, 29, 35, 36, 37, 38],
  },
];
