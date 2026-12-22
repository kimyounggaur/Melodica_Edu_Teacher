// 3D 건반 그림 (6차시 건반 칸, B안). 캔버스 위에 건반 버튼, 건반 이름, 손가락 번호표를 HTML 로 얹는다.
//  · 누르기: 2D 건반과 같은 이름·상태를 가진 투명 버튼(Hand3DKeys)이 받는다.
//  · 3D 를 쓸 수 없거나 아직 불러오는 중이면 2D 건반(fallback)을 보여 준다.
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { Commands } from '../../input/commands';
import type { Position } from '../../music/domain';
import type { KeyState } from '../keyboard/Keyboard';
import { Hand3DKeys } from './Hand3DKeys';
import { fingerOf } from './hand3dModel';
import { useHand3D } from './useHand3D';
import type { HandFrame, Hand3DScene } from './scene3d';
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
  nameBand: 'top' | 'bottom';
  reduced: boolean;
  commands: Pick<Commands, 'pressKey' | 'releaseKey'>;
  /** 3D 를 쓸 수 없을 때, 그리고 불러오는 동안 보이는 2D 건반 */
  fallback: ReactNode;
};

const FINGERS = [1, 2, 3, 4, 5];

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

  /** 손끝 번호표를 지금 손끝 자리에 놓는다 */
  const placeBadges = useCallback((scene: Hand3DScene) => {
    FINGERS.forEach((finger) => {
      const el = badgeRefs.current[finger - 1];
      if (!el) return;
      const tip = scene.tipOf(finger);
      el.style.display = tip ? '' : 'none';
      if (tip) {
        el.style.left = `${tip.x}px`;
        el.style.top = `${tip.y}px`;
      }
    });
  }, []);

  const { status, names, keys } = useHand3D(canvasRef, low, high, nameBand, frame, placeBadges);
  const sounding = pressed ?? resting;
  const active = sounding === null ? null : fingerOf(sounding, position);
  const stateOf = (midi: number): KeyState =>
    midi === pressed ? 'pressed' : midi === nowMidi ? 'now' : lessonMidis.includes(midi) ? 'lesson' : 'normal';

  if (status === 'off') return <>{fallback}</>;
  return (
    <div className="h3-stage" data-testid="hand3d" data-status={status}>
      <canvas ref={canvasRef} className="h3-canvas" data-testid="hand3d-canvas" aria-hidden="true" />
      {status === 'ready' && (
        <Hand3DKeys
          keys={keys}
          stateOf={stateOf}
          range={instrumentRange}
          conceal={!showNames}
          commands={commands}
        />
      )}
      {names.map((name) => (
        <span
          key={name.midi}
          className={`h3-name${showNames ? '' : ' is-concealed'}`}
          data-testid={`hand3d-name-${name.midi}`}
          data-audience="student"
          style={{ left: name.x, top: name.y }}
        >
          {showNames ? name.text : ''}
        </span>
      ))}
      {FINGERS.map((finger) => (
        <span
          key={finger}
          ref={(el) => {
            badgeRefs.current[finger - 1] = el;
          }}
          className={`h3-badge${showFingers && handVisible ? '' : ' is-blank'}${finger === active ? ' is-active' : ''}`}
          data-active={finger === active ? 'true' : undefined}
          data-testid={`finger-badge-${finger}`}
          data-audience="student"
          style={{ display: 'none' }}
        >
          {showFingers ? finger : ''}
        </span>
      ))}
      {status === 'loading' && <div className="h3-fallback">{fallback}</div>}
    </div>
  );
}
