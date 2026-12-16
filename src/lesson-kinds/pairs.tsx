// 두 음 연결 차시(8차시)의 화면 (설계서 5.7): 가운데는 건반 + 손, 악보 카드 머리말에 음 쌍 바꾸기(펼침), 지금 패널은 지금 음과 박 표시.
// 쌍을 바꾸면 손자리와 악보와 "이 차시의 음" 표시가 지금 쌍을 따르는데, 그것은 화면 값(lessonView)이 지금 연습에서 만든다.
import { PairPopover } from '../screens/lesson/PairPopover';
import type { KindScreen } from './index';

export const pairsScreen: KindScreen = { ScoreControls: PairPopover };
