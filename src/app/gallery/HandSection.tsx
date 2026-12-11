import { useMemo, useState } from 'react';
import { HandLayer } from '../../draw/hand/HandLayer';
import { Keyboard } from '../../draw/keyboard/Keyboard';
import { keyLayout } from '../../draw/keyboard/keyGeometry';
import { createCommands, type Commands } from '../../input/commands';
import { POSITIONS, type Position } from '../../music/domain';
import { keyboardDrawingBox, keyboardDrawingScale } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { Segmented } from '../../ui/Segmented';
import { Toggle } from '../../ui/Toggle';
import { Row } from './layout';

const RANGE = { low: 60, high: 72 } as const;
/** 손연습(소리 없음): 건반을 눌러도 소리는 나지 않고 눌림 표시만 한다. */
const HANDS = { soundOn: true, countIn: true, followGuide: true, metronome: false } as const;
const LAYOUT = keyLayout(RANGE.low, RANGE.high);

type FingerChoice = 'off' | '1' | '2' | '3' | '4' | '5' | 'unnumbered';
const FINGER_OPTIONS: ReadonlyArray<{ value: FingerChoice; label: string; testId: string }> = [
  { value: 'off', label: '누르는 손 없음', testId: 'hand-finger-off' },
  ...(['1', '2', '3', '4', '5'] as const).map(value => ({ value, label: `손 ${value}`, testId: `hand-finger-${value}` })),
  { value: 'unnumbered', label: '손 번호 없는 음', testId: 'hand-finger-unnumbered' },
];

/** 손 번호가 붙은 건반(도 자리: 도·레·미·파·솔, 파 자리: 파·솔·라·시·높은 도) */
const keyOfFinger = (position: Position, finger: number): number =>
  Number(Object.entries(POSITIONS[position]).find(([, n]) => n === finger)?.[0]);
/** 손 번호 없는 음: 도 자리의 라, 파 자리의 미(범위 안에서 손가락이 맡지 않는 건반) */
const UNNUMBERED: Record<Position, number> = { 'c-position': 69, 'f-position': 64 };

function pressedFor(position: Position, choice: FingerChoice): number | null {
  if (choice === 'off') return null;
  return choice === 'unnumbered' ? UNNUMBERED[position] : keyOfFinger(position, Number(choice));
}

/**
 * 부품 모음 7 — 손 (설계서 5.5, N3-2). 건반 위에 손 층을 얹고, 손 번호는 손끝 번호표 한 벌만 보인다.
 * 손자리·누르는 손가락·가리기·모션 줄이기·손자리 이동을 바꿔 가며 손가락과 건반이 맞는지 눈으로 본다.
 */
export function HandSection() {
  const { width, layout } = useStage();
  const box = keyboardDrawingBox(width, layout);
  const scale = keyboardDrawingScale(width, layout);
  const [position, setPosition] = useState<Position>('c-position');
  const [choice, setChoice] = useState<FingerChoice>('off');
  const [hideNumbers, setHideNumbers] = useState(false);
  const [hideHand, setHideHand] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [moving, setMoving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [clicked, setClicked] = useState<number | null>(null);

  const commands: Commands = useMemo(() => createCommands({
    ensureAudio: () => undefined,
    context: () => ({ activity: 'hands', settings: HANDS, range: RANGE }),
    showRange: () => undefined,
    setPressed: midi => setClicked(midi),
    audition: () => undefined,
    release: () => undefined,
    stop: () => undefined,
    activity: () => undefined,
    nextQuestion: () => undefined,
    prevQuestion: () => undefined,
    closeMemo: () => undefined,
  }), []);

  const pressed = clicked ?? pressedFor(position, choice);
  const lessonMidis = [1, 2, 3, 4, 5].map(finger => keyOfFinger(position, finger));
  return (
    <Row
      title="손 · 건반 위"
      note={`손끝 번호표는 한 벌 · 글자 max(32, 30÷배율) = 그림 배율 ${scale.toFixed(3)}에서 ${Math.max(32, 30 / scale).toFixed(1)} · 건반을 눌러도 손이 따라 누른다`}
      testId="row-hand"
      stacked
    >
      <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-3">
        <Segmented
          aria-label="손자리"
          data-testid="hand-position"
          value={position}
          onValueChange={setPosition}
          options={[
            { value: 'c-position', label: '도 자리', testId: 'hand-position-c' },
            { value: 'f-position', label: '파 자리', testId: 'hand-position-f' },
          ]}
        />
        <Segmented aria-label="누르는 손가락" data-testid="hand-finger" value={choice} onValueChange={setChoice} options={FINGER_OPTIONS} />
      </div>
      <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-3">
        <Toggle label="손 번호 가리기" checked={hideNumbers} data-testid="hand-hide-numbers" onCheckedChange={setHideNumbers} />
        <Toggle label="손 그림 숨기기" checked={hideHand} data-testid="hand-hide-hand" onCheckedChange={setHideHand} />
        <Toggle label="모션 줄이기" checked={reduced} data-testid="hand-reduced" onCheckedChange={setReduced} />
        <Toggle label="손자리 이동 보기" checked={moving} data-testid="hand-moving" onCheckedChange={setMoving} />
        {moving && (
          <label className="flex items-center gap-3 text-[length:var(--fs-caption)] text-ink">
            <span>이동 진행도 <output data-testid="hand-progress-value">{progress}</output>%</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={progress}
              data-testid="hand-progress"
              onChange={event => setProgress(Number(event.target.value))}
              className="w-72"
            />
          </label>
        )}
      </div>
      <div data-testid="hand-card" className="overflow-hidden rounded-[var(--radius-card)] bg-card" style={{ width: box.width, height: box.height }}>
        <Keyboard
          low={RANGE.low}
          high={RANGE.high}
          scale={scale}
          lessonMidis={lessonMidis}
          pressedMidi={pressed}
          nameBand={hideHand ? 'bottom' : 'top'}
          commands={commands}
          hand={
            <HandLayer
              position={position}
              pressed={pressed}
              layout={LAYOUT}
              scale={scale}
              hideHand={hideHand}
              hideNumbers={hideNumbers}
              reducedMotion={reduced}
              movement={moving ? { from: 'c-position', to: 'f-position', progress: progress / 100 } : undefined}
            />
          }
        />
      </div>
    </Row>
  );
}
