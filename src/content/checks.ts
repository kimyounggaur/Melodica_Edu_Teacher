// 확인 문항 12개 (설계서 7.3의 정답 구조, 부록 E의 문장)
// 문제·정답·설명 글은 1.x 의 quizzes 와 글자 하나까지 같다(tests/unit/content.test.ts 가 지킨다).
// 1.x 는 Q01 만 특별 처리했던 것을, 건반·손·오선·그림 정보를 문항 데이터에 담아 일반화했다.
import type { Question } from './schema';

const YES_NO = ['네', '아니요'];
const HANDS = ['손 1', '손 2', '손 3', '손 4', '손 5'];

export const questions: Question[] = [
  {
    id: 'Q01', type: 'keyboard',
    prompt: '그림에서 도를 모두 찾아보세요.',
    answer: '왼쪽부터 1·8·15번째 흰건반',
    explanation: '완전한 검은건반 두 개 묶음의 바로 왼쪽이 도예요. 같은 이름이 다른 높이에서 반복돼요.',
    keyboard: { low: 60, high: 84, answers: [60, 72, 84] },
  },
  {
    id: 'Q02', type: 'finger',
    prompt: '오른손 중지는 손 몇 번일까요?',
    answer: '손 3',
    explanation: '오른손은 엄지부터 손 1·2·3·4·5예요.',
    choices: HANDS, correct: 2,
    finger: { position: 'c-position', digit: 3 },
  },
  {
    id: 'Q03', type: 'text',
    prompt: '다장조 숫자보에서 1=C일 때, 6은 무엇일까요?',
    answer: '라',
    explanation: '숫자보의 6은 라예요. 손가락 번호나 컴퓨터 조작키와는 다른 정보예요.',
    choices: ['손 6', '파', '솔', '라'], correct: 3,
  },
  {
    id: 'Q04', type: 'text',
    prompt: '악기의 맨 왼쪽 흰건반은 언제나 도일까요?',
    answer: '아니요',
    explanation: '악기 모델과 음역에 따라 첫 건반이 달라요. 안쪽의 완전한 검은건반 묶음을 확인하세요.',
    choices: YES_NO, correct: 1,
  },
  {
    id: 'Q05', type: 'staff',
    prompt: '왼쪽부터 음 이름을 말해 보세요.',
    answer: '도 · 미 · 솔 · 높은 도',
    explanation: '그림은 C4·E4·G4·C5예요. 음마다 다른 오선 위치와 건반이 연결돼요.',
    staff: { notes: [60, 64, 67, 72] },
  },
  {
    id: 'Q06', type: 'finger',
    prompt: '파에 엄지를 놓은 파 자리에서 높은 도는 손 몇 번일까요?',
    answer: '손 5',
    explanation: '이 손자리에서는 높은 도가 손 5예요. 모든 곡에서 높은 도가 손 5인 것은 아니에요.',
    choices: HANDS, correct: 4,
    finger: { position: 'f-position', target: 72, digit: 5 },
  },
  {
    id: 'Q07', type: 'text',
    prompt: '같은 음을 네 번 텅잉할 때 매번 새로 숨을 들이쉴까요?',
    answer: '아니요',
    explanation: '이 연습에서는 같은 숨의 흐름 안에서 혀로 소리의 시작을 부드럽게 나눠요.',
    choices: YES_NO, correct: 1,
    visual: { kind: 'board', pieceId: 'tongue4', hideNames: false },
  },
  {
    id: 'Q08', type: 'text',
    prompt: '쉬는 박에 손자리를 옮길 때 건반을 누른 채 끌고 갈까요?',
    answer: '아니요',
    explanation: '건반을 떼고 손 전체를 옮긴 다음 새 손자리를 준비해요.',
    choices: YES_NO, correct: 1,
  },
  {
    id: 'NQ01', type: 'oral',
    prompt: '파를 도 자리와 파 자리에서 각각 손 몇 번으로 누를까요?',
    answer: '도 자리 손 4 · 파 자리 손 1',
    explanation: '손번호는 음에 고정되지 않고 현재 손자리에 따라 달라져요.',
  },
  {
    id: 'NQ02', type: 'text',
    prompt: '네 칸 리듬의 ‘계속’에서 소리를 새로 시작할까요?',
    answer: '아니요',
    explanation: '앞의 음을 그대로 이어 가요. 새 note-on이나 텅잉을 만들지 않아요.',
    choices: YES_NO, correct: 1,
    visual: { kind: 'staff', pieceId: 'rhythm-c', hideNames: true },
  },
  {
    id: 'NQ03', type: 'text',
    prompt: '높은 자리 산책의 마지막 라 다음 음은 무엇일까요?',
    answer: '파',
    explanation: '라 다음은 파예요. 중간의 솔을 누르지 않아요.',
    choices: ['도', '미', '파', '솔'], correct: 2,
    visual: { kind: 'staff', pieceId: 'wb-exercise-high-02', hideNames: true },
  },
  {
    id: 'NQ04', type: 'text',
    prompt: '쉼표에서 소리가 멈추면 박도 멈출까요?',
    answer: '아니요',
    explanation: '불지 않는 동안에도 박은 같은 간격으로 흘러가요.',
    choices: YES_NO, correct: 1,
    visual: { kind: 'board', pieceId: 'rest4', hideNames: false },
  },
];
