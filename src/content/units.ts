// 6개 단원 (설계서 7.2). 이름과 설명은 1.x 그대로. 1.x 의 단원 icon 은 2.0 형식(7.1)에 없어서 뺐다.
import type { Unit } from './schema';

export const units: Unit[] = [
  { id: 'U1', title: '악기와 친해지기', description: '검은건반 묶음과 편안한 오른손', lessons: ['L01', 'L02'] },
  { id: 'U2', title: '숨으로 소리 만들기', description: '편안한 숨, 부드러운 시작, 흐르는 박', lessons: ['L03', 'L04'] },
  { id: 'U3', title: '계이름과 건반 배우기', description: '오선·건반·손가락을 한눈에', lessons: ['L05', 'L06', 'L07'] },
  { id: 'U4', title: '연결과 손자리 이동', description: '두 음을 잇고 쉬는 동안 자리를 옮겨요', lessons: ['L08', 'L09'] },
  { id: 'U5', title: '리듬과 짧은 연습곡', description: '두 마디 연주와 네 칸 리듬', lessons: ['L10', 'L11'] },
  { id: 'U6', title: '확인과 응용 준비', description: '그림으로 확인하고 작은 발표를 해요', lessons: ['L12'] },
];
