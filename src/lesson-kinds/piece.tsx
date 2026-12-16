// 연습곡(10·11차시)과 복습(12차시)의 화면 (설계서 5.4 · 5.7, N5-5). 가운데는 건반 + 손, 지금 패널은 지금 음·박 표시 그대로이고,
// 달라지는 것은 악보 카드 머리말이다: 이름 오른쪽에 연습 고르기, 맨 오른쪽에 구간 칩.
//  · 연습 고르기: 10차시 4개(연습곡 · 리듬 A · 리듬 B · 리듬 C), 11차시 2개(높은 자리 산책 · 붙임줄), 12차시는 "발표할 연습" 4개
//  · 구간 칩: 전체 · 1마디 · 2마디(마디가 둘 이상인 연습에서만). 반복·예비박·끝("한 번 더")은 엔진과 활동 버튼이 이미 한다
import { PracticePicker } from '../screens/lesson/PracticePicker';
import { RangeChips } from '../screens/lesson/RangeChips';
import type { KindProps, KindScreen } from './index';

function PieceControls({ view }: KindProps) {
  return (
    <>
      <PracticePicker view={view} />
      <RangeChips view={view} />
    </>
  );
}

export const pieceScreen: KindScreen = { ScoreControls: PieceControls };
