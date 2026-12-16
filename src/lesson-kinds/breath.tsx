// 숨·박 차시(3·4차시)의 화면 (설계서 5.7, 원 설계서 15.3):
//  · 가운데 큰 카드: 건반 대신 숨·박 판(영역은 건반 카드와 같은 keyboard, 머리말 56 + 판 상자)
//  · 악보 카드 머리말: 연습 고르기(3차시 2개 · 4차시 4개)
//  · 지금 패널: 큰 글자는 숨 상태(준비·내쉬기·쉼), 음 정보 자리는 "4박 중 2박째", 가리기 토글·칩은 없다 (playbackShown·lessonView 가 정한다)
import { BeatBoard, type BoardNow } from '../draw/board/BeatBoard';
import { PracticePicker } from '../screens/lesson/PracticePicker';
import { useShown } from '../screens/lesson/useShown';
import { Region } from '../stage/Region';
import { KEYBOARD_HEAD, keyboardDrawingBox, regionRect } from '../stage/regions';
import { useStage } from '../stage/stageContext';
import { useSettings } from '../state/settingsStore';
import type { KindProps, KindScreen } from './index';

function BreathCard({ view }: KindProps) {
  const { width, layout } = useStage();
  const shown = useShown(view);
  const countIn = useSettings((s) => s.countIn);
  const card = regionRect('keyboard', width, layout);
  if (!card) return null;
  const box = keyboardDrawingBox(width, layout);
  // 지금 칸: 예비박에는 예비박 칸(거꾸로 센 번호), 재생 중·일시정지에는 곡의 박 칸. 가만히 있을 때는 없다
  const now: BoardNow =
    shown.kind === 'count' && shown.dot !== null
      ? { part: 'ready', index: shown.dot }
      : shown.cursor.beat !== null
        ? { part: 'piece', index: shown.cursor.beat }
        : null;
  return (
    <Region name="keyboard" className="lc-card kc-card">
      <div className="kc-head" data-testid="board-header" style={{ height: KEYBOARD_HEAD }}>
        <span className="kc-title" data-testid="board-title">숨·박 판</span>
        <span className="kc-legend" data-testid="board-legend">한 칸은 한 박 · ▲는 소리가 시작하는 곳</span>
      </div>
      <div className="kc-draw" style={{ left: box.x - card.x, top: box.y - card.y, width: box.width, height: box.height }}>
        <BeatBoard piece={view.piece} width={box.width} withReady={countIn} now={now} />
      </div>
    </Region>
  );
}

export const breathScreen: KindScreen = { Center: BreathCard, ScoreControls: PracticePicker };
