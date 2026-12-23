// 3D 건반 그림 (6차시 건반 칸, B안). 왼쪽에 건반 전체와 손, 오른쪽에 옆에서 본 손을 나란히 둔다. 자리는 stageLayout 이 정한다.
//  · 캔버스 위에 건반 버튼, 건반 이름, 손가락 번호표, 옆모습 칸의 이름을 HTML 로 얹는다.
//  · 누르기: 2D 건반과 같은 이름·상태를 가진 투명 버튼(Hand3DKeys)이 받는다.
//  · 3D 를 쓸 수 없거나 아직 불러오는 중이면 2D 건반(fallback)을 보여 준다.
import { useCallback, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Commands } from '../../input/commands';
import type { Position } from '../../music/domain';
import { KEYBOARD_HEAD } from '../../stage/regions';
import type { KeyState } from '../keyboard/Keyboard';
import { Hand3DKeys } from './Hand3DKeys';
import { fingerOf, handInRange } from './hand3dModel';
import type { HandFrame, Hand3DScene } from './scene3d';
import { KEY, type ScreenRect } from './stageLayout';
import { useHand3D, type NameBand } from './useHand3D';
import './hand3d.css';

export type Hand3DKeyboardProps = {
  low: number;
  high: number;
  position: Position;
  /** 손이 누르는 음(눌림 표시) */
  pressed: number | null;
  /** 지금 음(건반만 내려간다) */
  nowMidi: number | null;
  /** 누르는 모양만 취할 음(고른 음) */
  resting: number | null;
  lessonMidis: readonly number[];
  instrumentRange: HandFrame['range'];
  handVisible: boolean;
  /** 손 번호 표시(숫자) */
  showFingers: boolean;
  /** 계이름 표시 */
  showNames: boolean;
  /** 이름 띠 위치: 손이 보이면 위, 아니면 아래 */
  nameBand: NameBand;
  reduced: boolean;
  commands: Pick<Commands, 'pressKey' | 'releaseKey'>;
  /** 3D 를 쓸 수 없을 때, 그리고 불러오는 동안 보이는 2D 건반(제 자리에 놓인 상자째로) */
  fallback: ReactNode;
};

const FINGERS = [1, 2, 3, 4, 5];

const boxOf = (rect: ScreenRect): CSSProperties => ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height });

export function Hand3DKeyboard({
  low, high, position, pressed, nowMidi, resting, lessonMidis, instrumentRange, handVisible, showFingers, showNames, nameBand, reduced, commands, fallback,
}: Hand3DKeyboardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const badgeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const downKey = [pressed, nowMidi].filter((m): m is number => m !== null).join(',');
  const frame = useMemo<HandFrame>(
    () => ({
      position,
      pressed,
      resting,
      down: downKey ? downKey.split(',').map(Number) : [],
      lesson: lessonMidis,
      range: instrumentRange,
      handVisible,
      reduced,
    }),
    [position, pressed, resting, downKey, lessonMidis, instrumentRange, handVisible, reduced],
  );

  /** 번호표를 지금 손끝 위에 놓는다 */
  const placeBadges = useCallback((scene: Hand3DScene) => {
    FINGERS.forEach((finger) => {
      const el = badgeRefs.current[finger - 1];
      if (!el) return;
      const at = scene.badgeAt(finger);
      el.style.display = at ? '' : 'none';
      if (at) {
        el.style.left = `${at.x}px`;
        el.style.top = `${at.y}px`;
      }
    });
  }, []);

  const { status, placement } = useHand3D(canvasRef, low, high, nameBand, frame, placeBadges);
  const sounding = pressed ?? resting;
  const active = sounding === null ? null : fingerOf(sounding, position);
  const stateOf = (midi: number): KeyState =>
    midi === pressed ? 'pressed' : midi === nowMidi ? 'now' : lessonMidis.includes(midi) ? 'lesson' : 'normal';
  // 옥타브를 옮기면 손자리의 건반이 화면에 없어서 손도 없다: 옆모습 칸의 이름도 거기에 맞춘다
  const handShown = handVisible && handInRange(position, low, high);

  if (status === 'off') return <>{fallback}</>;
  const placed = status === 'ready' ? placement : null;
  const keyWidth = (placed?.layout.scale ?? 0) * KEY;
  return (
    <>
      <div
        className="h3-stage"
        data-testid="hand3d"
        data-status={status}
        style={{ top: KEYBOARD_HEAD, '--h3-key': `${keyWidth}px` } as CSSProperties}
      >
        {placed && <div className="h3-side-ground" style={boxOf(placed.layout.side)} />}
        <canvas ref={canvasRef} className="h3-canvas" data-testid="hand3d-canvas" aria-hidden="true" />
        {placed && (
          <>
            <div className="h3-side" data-testid="hand3d-side" style={boxOf(placed.layout.side)}>
              <span className="h3-side-name" data-audience="teacher">{handShown ? '옆에서 본 손' : '옆에서 본 건반'}</span>
            </div>
            <Hand3DKeys keys={placed.keys} stateOf={stateOf} range={instrumentRange} conceal={!showNames} commands={commands} />
            {placed.names.map((name) => (
              <span key={name.midi} className="h3-name" data-testid={`hand3d-name-${name.midi}`} style={{ left: name.x, top: name.y }}>
                {showNames && <span className="h3-name-text" data-audience="student">{name.text}</span>}
              </span>
            ))}
            {FINGERS.map((finger) => (
              <span
                key={finger}
                ref={(el) => {
                  badgeRefs.current[finger - 1] = el;
                }}
                className={`h3-badge${finger === active ? ' is-active' : ''}`}
                data-active={finger === active ? 'true' : undefined}
                data-testid={`finger-badge-${finger}`}
                data-audience="student"
                style={{ display: 'none' }}
              >
                {showFingers ? finger : ''}
              </span>
            ))}
          </>
        )}
      </div>
      {status === 'loading' && fallback}
    </>
  );
}
