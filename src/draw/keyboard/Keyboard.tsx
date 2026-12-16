import { useId, useMemo, type ReactNode } from 'react';
import type { Commands } from '../../input/commands';
import { pointerKeyHandlers } from '../../input/pointer';
import { pitchName } from '../../music/domain';
import { KEYBOARD_VIEWBOX } from '../../stage/regions';
import { MelodicaShellV2 } from '../shell/MelodicaShell';
import { GroupBrackets } from './GroupBrackets';
import { KeyHints } from './KeyHints';
import { NameBand, drawingFont, KEY_LABEL_SIZE, type NameBandPlace } from './NameBand';
import { KEYBOARD, keyGroups, keyLayout, type KeyShape } from './keyGeometry';
import './keyboard.css';

export type KeyState = 'pressed' | 'now' | 'lesson' | 'normal';

/**
 * 건반에 붙이는 표시(확인 화면, 설계서 5.8): `result` 는 선택지와 같은 이름(`data-result`), `lines` 는 건반 안에 위에서 아래로 쓰는 글자
 * ("도", "정답", "고른"·"답"). 색(테두리)만으로 알리지 않으려고 글자가 늘 함께 간다.
 */
export type KeyMarkResult = 'none' | 'chosen' | 'correct' | 'chosen-wrong' | 'chosen-correct';
export type KeyMark = { result: KeyMarkResult; lines: readonly string[] };

/** 건반 표시 글자: 검은건반이 끝나는 높이(y=308) 아래, 건반 앞 가장자리(y=401) 위의 흰건반 면에 쓴다 */
const MARK_TOP = 318;
const MARK_BOTTOM = 396;

/** 눌린 건반과 지금 음은 같은 모양: key-now 색에 그림 단위 4만큼 내려간다(설계서 5.5). */
const isDown = (state: KeyState): boolean => state === 'pressed' || state === 'now';

export type KeyboardProps = {
  /** 보이는 범위: 낮은 도(C4=60)에서 한 옥타브 위 도까지가 기본이다. */
  low: number;
  high: number;
  /** 그림 배율 = 무대 크기 ÷ 그림 크기(stage/regions 의 keyboardDrawingScale). 글자 크기가 이 값으로 정해진다(설계서 4.4). */
  scale: number;
  /** 이 차시에 쓰는 음 (key-lesson 색) */
  lessonMidis?: readonly number[];
  /** 지금 음 (key-now 색 + 눌려 내려감, 설계서 5.5) */
  nowMidi?: number | null;
  /** 손·마우스·키보드로 눌린 건반 (지금 음과 같은 모양). 한 음에 눌림 표시는 하나뿐이라 같은 음이면 겹쳐 그리지 않는다(원 설계서 13.2). */
  pressedMidi?: number | null;
  /** 설정한 실제 악기의 음역. 이 밖의 건반은 빗금을 그린다. */
  instrumentRange?: { low: number; high: number } | null;
  /** 이름 띠 위치: 손이 보이면 'top'(건반 위쪽), 아니면 'bottom'(흰건반 아래쪽). null 이면 이름 띠를 그리지 않는다(확인 화면의 이름 가림) */
  nameBand?: NameBandPlace | null;
  /** 계이름 가리기: 이름 칸은 빈 둥근 상자로 남는다 */
  concealNames?: boolean;
  /** 1차시 검은건반 묶음 괄호 */
  groups?: boolean;
  /** 설정의 숫자키 안내 */
  hints?: boolean;
  /** 건반 클릭은 입력 명령으로만 보낸다(화면이 소리를 직접 내지 않는다) */
  commands: Pick<Commands, 'pressKey' | 'releaseKey'>;
  /** 건반 위에 얹는 그림(손). 건반 위, 이름 띠 아래에 그리고 누름을 가로막지 않는다. */
  hand?: ReactNode;
  /** 흰건반마다 붙이는 표시(확인 화면). 없는 건반에는 아무것도 붙지 않는다 */
  marks?: ReadonlyMap<number, KeyMark>;
  /** 그림이 보는 범위. 기본은 건반 그림 전체(KEYBOARD_VIEWBOX). 손이 없는 확인 문제는 본체만 보이게 줄여 쓴다 */
  view?: { x: number; y: number; width: number; height: number };
  /** 흰건반을 누를 때 소리와 함께 알린다(확인 화면에서 선생님이 학생의 답을 건반으로 표시한다). 검은건반은 알리지 않는다 */
  onMarkKey?: (midi: number) => void;
};

const viewBoxOf = (v: { x: number; y: number; width: number; height: number }) => `${v.x} ${v.y} ${v.width} ${v.height}`;

type KeyProps = {
  shape: KeyShape;
  state: KeyState;
  outside: boolean;
  conceal: boolean;
  hatch: string;
  commands: KeyboardProps['commands'];
  mark?: KeyMark;
  /** 표시 글자 크기(그림 단위) */
  markFont: number;
  onMark?: (midi: number) => void;
};

/**
 * 건반 안의 표시: 테두리 + 글자. 건반과 함께 내려가므로 key-travel 안에 둔다. 누름을 가로막지 않는다.
 * 정답 건반(correct·chosen-correct)은 마지막 줄 "정답"을 primary 바탕의 흰 글자로 쓴다. 글자는 늘 있어서 색만으로 알리지 않는다.
 */
function MarkOnKey({ shape, mark, font }: { shape: KeyShape; mark: KeyMark; font: number }) {
  const w = shape.width - KEYBOARD.gap;
  const step = Math.min(font * 1.1, (MARK_BOTTOM - MARK_TOP) / Math.max(1, mark.lines.length));
  const answer = mark.result === 'correct' || mark.result === 'chosen-correct';
  const cx = shape.x + w / 2;
  return (
    <g className="key-mark" data-result={mark.result} pointerEvents="none">
      <rect className="key-mark-frame" x={shape.x + 3} y={shape.y + 3} width={w - 6} height={shape.height - 6} rx={4} />
      {mark.lines.map((line, i) => {
        const y = MARK_TOP + step * (i + 0.5);
        const pill = answer && i === mark.lines.length - 1;
        return (
          <g key={i}>
            {pill && <rect className="key-mark-pill" x={shape.x + 7} y={y - font * 0.6} width={w - 14} height={font * 1.2} rx={font * 0.3} />}
            <text
              className={pill ? 'key-mark-text key-mark-answer' : 'key-mark-text'}
              data-audience="student"
              x={cx}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              style={{ fontSize: font }}
            >
              {line}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** 건반 하나. 흰건반은 틈 2를 두고, 눌리면 그림 단위 4만큼 내려간다. */
function PianoKey({ shape, state, outside, conceal, hatch, commands, mark, markFont, onMark }: KeyProps) {
  const { midi, black, x, y, width, height } = shape;
  const w = black ? width : width - KEYBOARD.gap;
  const base = conceal ? `${black ? '검은' : '흰'}건반 ${shape.whiteIndex + 1}` : `${shape.name} ${pitchName(midi)} 건반`;
  // 표시가 있으면 그 글자도 접근성 이름에 붙인다(공개 전에는 정답 표시가 없으므로 정답이 새지 않는다)
  const label = mark ? `${base}, ${mark.lines.join(' ')}` : base;
  const handlers = pointerKeyHandlers(midi, commands);
  const onPointerDown = onMark
    ? (e: { pointerId: number; button: number }) => {
        handlers.onPointerDown(e);
        if (e.button === 0) onMark(midi);
      }
    : handlers.onPointerDown;
  return (
    <g
      className={`piano-key ${black ? 'black-key' : 'white-key'}`}
      data-key
      data-testid={`key-${midi}`}
      data-midi={midi}
      data-state={state}
      data-outside-range={outside ? 'true' : undefined}
      data-result={mark?.result}
      role="button"
      aria-label={label}
      aria-pressed={state === 'pressed'}
      {...handlers}
      onPointerDown={onPointerDown}
    >
      {/* 누르는 칸은 건반 한 칸 전체이고 눌려도 움직이지 않는다. 건반 면이 4 내려가도 위쪽 가장자리를 누른 포인터가 건반 밖으로 나간 것으로 읽히지 않게 한다. */}
      <rect className="key-hit" x={x} y={y} width={width} height={height} />
      <g className="key-travel" style={{ transform: `translateY(${isDown(state) ? KEYBOARD.pressDepth : 0}px)` }}>
        <rect className="key-face" x={x} y={y} width={w} height={height} rx={black ? 7 : 4} />
        {black ? (
          <>
            <path className="key-lip" d={`M ${x + 2} 284 L ${x + 9} 298 H ${x + w - 9} L ${x + w - 2} 284 V 301 Q ${x + w - 2} 308 ${x + w - 8} 308 H ${x + 8} Q ${x + 2} 308 ${x + 2} 301 Z`} />
            <path className="key-shine" d={`M ${x + 8} 284 V 151 H ${x + w - 8}`} />
          </>
        ) : (
          <>
            <path className="key-lip" d={`M ${x + 2} 401 H ${x + w - 4} V 414 Q ${x + w - 4} 420 ${x + w - 10} 420 H ${x + 8} Q ${x + 2} 420 ${x + 2} 414 Z`} />
            <path className="key-edge" d={`M ${x + 6} 403 H ${x + w - 8}`} />
          </>
        )}
        {outside && <rect className="key-outside" x={x} y={y} width={w} height={height} rx={black ? 7 : 4} fill={`url(#${hatch})`} />}
        {mark && <MarkOnKey shape={shape} mark={mark} font={markFont} />}
      </g>
    </g>
  );
}

/**
 * 건반 그림 (설계서 5.5): 멜로디카 본체 + 건반 + (손) + 이름 띠 + (묶음 괄호) + (숫자키 안내).
 * 건반의 이름·MIDI·위치는 keyLayout(rangeKeys) 하나에서 만든다. 검은건반을 위에 그려서 먼저 눌리게 한다.
 * 누르면 pressKey, 떼거나 밖으로 나가거나 취소되면 releaseKey 명령만 부른다.
 */
export function Keyboard({
  low, high, scale, lessonMidis = [], nowMidi = null, pressedMidi = null, instrumentRange = null,
  nameBand = 'bottom', concealNames = false, groups = false, hints = false, commands, hand, marks, view = KEYBOARD_VIEWBOX, onMarkKey,
}: KeyboardProps) {
  const uid = useId().replace(/:/g, '');
  const layout = useMemo(() => keyLayout(low, high), [low, high]);
  const hatch = `${uid}-outside`;
  const markFont = drawingFont(KEY_LABEL_SIZE, scale);
  const stateOf = (midi: number): KeyState =>
    midi === pressedMidi ? 'pressed' : midi === nowMidi ? 'now' : lessonMidis.includes(midi) ? 'lesson' : 'normal';
  const key = (shape: KeyShape) => (
    <PianoKey
      key={shape.midi}
      shape={shape}
      state={stateOf(shape.midi)}
      outside={instrumentRange !== null && (shape.midi < instrumentRange.low || shape.midi > instrumentRange.high)}
      conceal={concealNames}
      hatch={hatch}
      commands={commands}
      mark={marks?.get(shape.midi)}
      markFont={markFont}
      onMark={shape.black ? undefined : onMarkKey}
    />
  );
  return (
    <svg
      className="melodica-keyboard"
      data-testid="keyboard"
      data-scale={scale.toFixed(3)}
      viewBox={viewBoxOf(view)}
      role="group"
      aria-label="멜로디카 학습용 확대 건반"
    >
      <defs>
        <pattern id={hatch} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect className="key-outside-ground" width="16" height="16" />
          <line className="key-outside-line" x1="0" y1="0" x2="0" y2="16" />
        </pattern>
      </defs>
      <MelodicaShellV2 prefix={uid} />
      {layout.whites.map(key)}
      {layout.blacks.map(key)}
      {groups && <GroupBrackets groups={keyGroups(layout)} scale={scale} />}
      {hand && <g className="keyboard-hand" pointerEvents="none">{hand}</g>}
      {nameBand && <NameBand whites={layout.whites} place={nameBand} scale={scale} down={midi => isDown(stateOf(midi))} conceal={concealNames} />}
      {hints && <KeyHints whites={layout.whites} low={low} scale={scale} />}
    </svg>
  );
}
