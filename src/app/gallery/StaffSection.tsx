import { useMemo, useState } from 'react';
import { content } from '../../content';
import { layoutStaff, type StaffScore } from '../../draw/staff/layout';
import { Staff } from '../../draw/staff/Staff';
import { PPQ, type NoteEvent } from '../../music/domain';
import { lessonRegions } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { Segmented } from '../../ui/Segmented';
import { Toggle } from '../../ui/Toggle';
import { Row } from './layout';

const piece = (id: string): StaffScore => ({ kind: 'piece', piece: content.pieces[id] });
const map = (notes: number[]): StaffScore => ({ kind: 'map', notes });

/** 3/4 시험곡: 점 2분음표(3박) · 4분음표 둘과 4분쉼표 · 한 마디 쉼(온쉼표). 내용 곡에는 3/4가 없어서 여기서만 만든다 */
const meter3Events: NoteEvent[] = [
  { id: 'm0', kind: 'note', startTick: 0, durationTick: 3 * PPQ, midi: 62 },
  { id: 'm1', kind: 'note', startTick: 3 * PPQ, durationTick: PPQ, midi: 64 },
  { id: 'm2', kind: 'note', startTick: 4 * PPQ, durationTick: PPQ, midi: 65 },
  { id: 'm3', kind: 'rest', startTick: 5 * PPQ, durationTick: PPQ },
  { id: 'm4', kind: 'rest', startTick: 6 * PPQ, durationTick: 3 * PPQ },
];

/** 4/4의 3박 쉼: 4분음표 하나 뒤에 점 2분쉼표(3/4에서는 3박 쉼이 온쉼표라서 meter3과 다르게 그려진다) */
const rest3Events: NoteEvent[] = [
  { id: 'r0', kind: 'note', startTick: 0, durationTick: PPQ, midi: 60 },
  { id: 'r1', kind: 'rest', startTick: PPQ, durationTick: 3 * PPQ },
];

const SCORES = {
  steps: piece('wb-exercise-steps-01'),
  'rhythm-c': piece('rhythm-c'),
  tie: piece('tie-demo'),
  long2: piece('long2'),
  long4: piece('long4'),
  high: piece('wb-exercise-high-02'),
  meter3: { kind: 'piece', piece: { events: meter3Events, totalTicks: 9 * PPQ, meter: 3 } },
  rest3: { kind: 'piece', piece: { events: rest3Events, totalTicks: 4 * PPQ, meter: 4 } },
  'map-c': map([60, 62, 64, 65, 67]),
  'map-f': map([65, 67, 69, 71, 72]),
  q05: map([60, 64, 67, 72]),
  range: map([60, 64, 66, 67, 72, 81]),
} as const satisfies Record<string, StaffScore>;
type ScoreId = keyof typeof SCORES;

const OPTIONS: ReadonlyArray<{ value: ScoreId; label: string }> = [
  { value: 'steps', label: '작은 계단' },
  { value: 'rhythm-c', label: '도— 레 미' },
  { value: 'tie', label: '붙임줄' },
  { value: 'long2', label: '두 박' },
  { value: 'long4', label: '네 박' },
  { value: 'high', label: '높은 자리 산책' },
  { value: 'meter3', label: '3/4' },
  { value: 'rest3', label: '3박 쉼' },
  { value: 'map-c', label: '음 지도 도 자리' },
  { value: 'map-f', label: '음 지도 파 자리' },
  { value: 'q05', label: 'Q05 오선' },
  { value: 'range', label: '덧줄·♯' },
];

const beatsOf = (score: StaffScore): number => (score.kind === 'piece' ? Math.ceil(score.piece.totalTicks / PPQ) : score.notes.length);

/** 지금 박에 소리 나는(또는 쉬는) 음표·쉼표의 번호. 음 지도는 박이 곧 음 번호 */
function eventAtBeat(score: StaffScore, beat: number): number | null {
  if (beat < 0) return null;
  if (score.kind === 'map') return beat;
  const tick = beat * PPQ;
  const found = score.piece.events.findIndex((e) => e.startTick <= tick && tick < e.startTick + e.durationTick);
  return found < 0 ? null : found;
}

/**
 * 부품 모음 8 — 악보 (설계서 5.4, N3-3). 지금 화면 배치의 악보 카드 안쪽 상자 크기 그대로 그린다(그림 배율 없음).
 * 곡·음 지도를 바꿔 가며 기호가 겹치지 않는지, 이름 줄이 박 칸에 맞는지, 지금 박의 커서가 제자리에 있는지 눈으로 본다.
 */
export function StaffSection() {
  const { width, layout } = useStage();
  const card = lessonRegions(width, layout).score!;
  const space = layout === 'wide' ? 20 : 16;
  const header = layout === 'wide' ? 44 : 40;
  const inner = { width: card.width - 48, height: card.height - header };

  const [id, setId] = useState<ScoreId>('steps');
  const [hideNames, setHideNames] = useState(false);
  const [beatChoice, setBeatChoice] = useState(-1);
  const score = SCORES[id];
  const beats = beatsOf(score);
  const beat = Math.min(beatChoice, beats - 1);
  const currentIndex = eventAtBeat(score, beat);
  const measured = useMemo(() => layoutStaff(score, { space, ...inner }), [score, space, inner.width, inner.height]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Row
      title="악보 · 오선 위"
      note={`한 칸 ${space} · 박 폭 ${measured.cellWidth.toFixed(2)} · 음표 시작 ${measured.notesStartX.toFixed(2)} · 카드 ${card.width}×${card.height} (안쪽 ${inner.width}×${inner.height}) · 기호는 모두 path`}
      testId="row-staff"
      stacked
    >
      <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-3">
        <Segmented aria-label="악보 종류" data-testid="staff-score" value={id} onValueChange={setId} options={OPTIONS.map((o) => ({ ...o, testId: `staff-score-${o.value}` }))} />
      </div>
      <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-3">
        <Toggle label="계이름 가리기" checked={hideNames} data-testid="staff-hide-names" onCheckedChange={setHideNames} />
        <label className="flex items-center gap-3 text-[length:var(--fs-caption)] text-ink">
          <span>
            지금 박 <output data-testid="staff-beat-value">{beat < 0 ? '없음' : beat + 1}</output>
          </span>
          <input
            type="range"
            min={-1}
            max={beats - 1}
            step={1}
            value={beat}
            data-testid="staff-beat"
            aria-label="지금 박"
            onChange={(event) => setBeatChoice(Number(event.target.value))}
            className="w-72"
          />
        </label>
      </div>
      <div data-testid="staff-card" className="relative overflow-hidden rounded-[var(--radius-card)] bg-card" style={{ width: card.width, height: card.height }}>
        <p className="m-0 px-6 text-[length:var(--fs-caption)] leading-none text-ink-2" style={{ height: header, lineHeight: `${header}px` }}>
          악보 카드 · 머리말 자리
        </p>
        <div className="absolute" style={{ left: 24, top: header }}>
          <Staff score={score} space={space} width={inner.width} height={inner.height} currentIndex={currentIndex} currentBeat={beat < 0 ? null : beat} hideNames={hideNames} />
        </div>
      </div>
    </Row>
  );
}
