// 손자리의 이름 (설계서 5.7): 화면 글에 쓴다. 음 쌍 바꾸기의 묶음 이름과 손자리 이동의 "도 자리 → 파 자리"가 같은 말을 쓰도록 한 곳에 둔다.
import type { Position } from './domain';

export const POSITION_NAME: Record<Position, string> = { 'c-position': '도 자리', 'f-position': '파 자리' };
