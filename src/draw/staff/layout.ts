// 악보 배치 (설계서 5.4 · N3-3). 곡 → 기호 목록(어느 기호가 어디에, 어떤 상자로)과 이름 칸 목록. 화면 없이 계산하는 순수 함수다.
//
// 가로: 왼쪽 여백 24 → 높은음자리표 → 0.6칸 → 박자표 → 1.5칸 → 음표. 음표 사이는 박 단위로 고르게 나눈다:
//   박 하나의 폭 = (남은 폭) ÷ (전체 박 수)   → 2마디 8박이면 넓은 배치 약 149, 좁은 배치 약 148.
//   음표와 쉼표는 시작하는 박 칸의 가운데에 놓고, 마디선은 칸과 칸 사이에 둔다.
// 세로: 원 설계서 22.7대로 MIDI 반음 차가 아니라 온음계 단계로 놓는다(shapes.ts · positionY).
import { PPQ, type NoteEvent } from '../../music/domain';
import { glyphAdvance, type GlyphBox } from '../Glyph';
import {
  BELOW_REACH, GAP_AFTER_CLEF, GAP_AFTER_TIME, LEFT_MARGIN, NAME_FONT_NOW, NAME_GAP,
  boxBottom, boxRight, lineYs, placeGlyph, type PlacedGlyph,
} from './geometry';
import { nameCellsOf, type NameCell, type NameSource } from './nameCells';
import {
  highestY, isDrawableBeats, lowestY, noteShape, restShape, tieCurve,
  type NoteShape, type RestShape, type TieCurve,
} from './shapes';

/** 그릴 것: 곡(박자표·마디선·쉼표가 있는 연습) 또는 음 지도(음 익히기 차시: 온음표만, 박자표 없음) */
export type StaffScore =
  | { kind: 'piece'; piece: { events: readonly NoteEvent[]; totalTicks: number; meter: 3 | 4 } }
  | { kind: 'map'; notes: readonly number[] };

/** 오선 그림 상자의 크기(무대 단위). space = 오선 한 칸: 넓은 배치 20, 좁은 배치 16 */
export type StaffSize = { space: number; width: number; height: number };

export type StaffNote = NoteShape & {
  type: 'note';
  /** 곡의 events 안 번호(음 지도는 음 번호). 화면의 data-testid `staff-note-{index}`가 이 번호다 */
  index: number;
  id: string;
  midi: number;
  /** 시작 박(0부터)과 차지하는 이름 칸 수 */
  beat: number;
  beats: number;
  cx: number;
  /** 소리를 새로 내는 음인가. 붙임줄로 앞 음에서 이어지는 음은 false(새 시작 표시를 만들지 않는다) */
  attack: boolean;
  /** 붙임줄로 이어진 앞 음의 번호, 없으면 null */
  tiedFrom: number | null;
};
export type StaffRest = RestShape & { type: 'rest'; index: number; id: string; beat: number; beats: number; cx: number };
export type StaffItem = StaffNote | StaffRest;

/** advance는 박자표 한 묶음이 차지하는 가로 폭(숫자 둘 중 넓은 쪽의 advance) */
export type TimeSignatureLayout = { meter: 3 | 4; numerator: PlacedGlyph; denominator: PlacedGlyph; box: GlyphBox; advance: number };
export type BarLine = { x: number; final: boolean };

export type StaffLayout = {
  space: number;
  width: number;
  height: number;
  /** 맨 아랫줄(E4)의 y */
  bottomLineY: number;
  /** 오선 다섯 줄의 y, 맨 윗줄부터 */
  lineYs: number[];
  clef: PlacedGlyph;
  timeSignature: TimeSignatureLayout | null;
  notesStartX: number;
  /** 박 하나의 폭 */
  cellWidth: number;
  beats: number;
  /** 이름 줄 글자의 가운데 y */
  nameRowY: number;
  items: StaffItem[];
  barLines: BarLine[];
  ties: TieCurve[];
  nameCells: NameCell[];
  /** 그려지는 모든 것이 차지하는 범위(이름 줄 포함) */
  bounds: { left: number; right: number; top: number; bottom: number };
  /** 그릴 수 없는 곳(박에 안 맞는 길이, 마디선을 넘는 음). 내용 곡은 비어 있어야 한다(단위 시험) */
  problems: string[];
};

function placeTimeSignature(meter: 3 | 4, x: number, bottomLineY: number, space: number): TimeSignatureLayout {
  const numeratorName = meter === 3 ? 'timeSig3' : 'timeSig4';
  const width = Math.max(glyphAdvance(numeratorName, space), glyphAdvance('timeSig4', space));
  // 분자는 오선 위쪽 절반(넷째 줄이 가운데), 분모는 아래쪽 절반(둘째 줄이 가운데). 숫자 상자는 원점 위아래로 한 칸씩이다.
  const numerator = placeGlyph(numeratorName, x + (width - glyphAdvance(numeratorName, space)) / 2, bottomLineY - 3 * space, space);
  const denominator = placeGlyph('timeSig4', x + (width - glyphAdvance('timeSig4', space)) / 2, bottomLineY - space, space);
  const left = Math.min(numerator.box.x, denominator.box.x);
  const top = Math.min(numerator.box.y, denominator.box.y);
  return {
    meter,
    numerator,
    denominator,
    advance: width,
    box: { x: left, y: top, width: Math.max(boxRight(numerator.box), boxRight(denominator.box)) - left, height: Math.max(boxBottom(numerator.box), boxBottom(denominator.box)) - top },
  };
}

type Built = { items: StaffItem[]; sources: NameSource[]; problems: string[] };

/** 곡의 사건 하나하나를 음표·쉼표 모양으로 바꾼다 */
function pieceItems(piece: Extract<StaffScore, { kind: 'piece' }>['piece'], cxOf: (beat: number) => number, bottomLineY: number, space: number): Built {
  const out: Built = { items: [], sources: [], problems: [] };
  const lastOfTie = new Map<string, number>();
  const { meter } = piece;
  piece.events.forEach((e, index) => {
    const beat = e.startTick / PPQ;
    const beats = e.durationTick / PPQ;
    if (!Number.isInteger(beat) || !isDrawableBeats(beats)) out.problems.push(`${e.id}: 박에 맞지 않거나 그릴 수 없는 길이예요(시작 ${beat}박, 길이 ${beats}박)`);
    else if ((beat % meter) + beats > meter) out.problems.push(`${e.id}: 마디선을 넘어요(시작 ${beat}박, 길이 ${beats}박)`);
    const cx = cxOf(beat);
    if (e.kind === 'rest' || e.midi == null) {
      out.items.push({ type: 'rest', index, id: e.id, beat, beats, cx, ...restShape({ beats, meter, cx, bottomLineY, space }) });
      out.sources.push({ index, beat, beats, rest: true, tiedContinuation: false });
      return;
    }
    const tiedFrom = e.tieGroupId ? (lastOfTie.get(e.tieGroupId) ?? null) : null;
    if (e.tieGroupId) lastOfTie.set(e.tieGroupId, index);
    out.items.push({ type: 'note', index, id: e.id, midi: e.midi, beat, beats, cx, attack: tiedFrom === null, tiedFrom, ...noteShape({ midi: e.midi, beats, cx, bottomLineY, space }) });
    out.sources.push({ index, beat, beats, rest: false, midi: e.midi, tiedContinuation: tiedFrom !== null });
  });
  return out;
}

/** 음 지도: 고른 음을 온음표로 나란히. 음 하나가 칸 하나다 */
function mapItems(notes: readonly number[], cxOf: (beat: number) => number, bottomLineY: number, space: number): Built {
  const out: Built = { items: [], sources: [], problems: [] };
  notes.forEach((midi, index) => {
    const cx = cxOf(index);
    out.items.push({ type: 'note', index, id: `map-${index}`, midi, beat: index, beats: 1, cx, attack: true, tiedFrom: null, ...noteShape({ midi, beats: 4, cx, bottomLineY, space }) });
    out.sources.push({ index, beat: index, beats: 1, rest: false, midi, tiedContinuation: false });
  });
  return out;
}

function build(score: StaffScore, { space, width, height }: StaffSize, bottomLineY: number): StaffLayout {
  const clef = placeGlyph('gClef', LEFT_MARGIN, bottomLineY - space, space);
  const afterClef = LEFT_MARGIN + glyphAdvance('gClef', space) + GAP_AFTER_CLEF * space;
  const timeSignature = score.kind === 'piece' ? placeTimeSignature(score.piece.meter, afterClef, bottomLineY, space) : null;
  const afterTime = timeSignature ? afterClef + timeSignature.advance : afterClef;
  const notesStartX = afterTime + GAP_AFTER_TIME * space;

  const problems: string[] = [];
  let beats: number;
  if (score.kind === 'piece') {
    const exact = score.piece.totalTicks / PPQ;
    if (!Number.isInteger(exact)) problems.push(`전체 길이가 박에 맞지 않아요(${exact}박)`);
    beats = Math.max(1, Math.ceil(exact - 1e-9));
  } else {
    beats = Math.max(1, score.notes.length);
  }
  const cellWidth = (width - notesStartX) / beats;
  const cxOf = (beat: number) => notesStartX + (beat + 0.5) * cellWidth;

  const built = score.kind === 'piece' ? pieceItems(score.piece, cxOf, bottomLineY, space) : mapItems(score.notes, cxOf, bottomLineY, space);
  problems.push(...built.problems);
  const { items } = built;

  const ties: TieCurve[] = [];
  for (const item of items) {
    if (item.type !== 'note' || item.tiedFrom === null) continue;
    const from = items.find((other): other is StaffNote => other.type === 'note' && other.index === item.tiedFrom);
    if (from) ties.push(tieCurve(from.index, item.index, from, item, from.stemUp === false, space));
  }

  const barLines: BarLine[] = [];
  if (score.kind === 'piece') {
    for (let b = score.piece.meter; b < beats; b += score.piece.meter) barLines.push({ x: notesStartX + b * cellWidth, final: false });
    barLines.push({ x: width, final: true });
  }

  const reach = [bottomLineY + BELOW_REACH * space];
  const tops = [clef.box.y];
  if (timeSignature) tops.push(timeSignature.box.y);
  for (const item of items) {
    if (item.type === 'note') {
      reach.push(lowestY(item));
      tops.push(highestY(item));
    } else {
      tops.push(item.glyph.box.y);
    }
  }
  for (const tie of ties) {
    reach.push(tie.bottom);
    tops.push(tie.top);
  }
  const nameRowY = Math.max(...reach) + NAME_GAP + NAME_FONT_NOW / 2;
  const rights = [boxRight(clef.box), width];
  for (const item of items) rights.push(item.type === 'note' ? (item.dot ? boxRight(item.dot.box) : boxRight(item.head.box)) : boxRight(item.glyph.box));

  return {
    space, width, height, bottomLineY,
    lineYs: lineYs(bottomLineY, space),
    clef, timeSignature, notesStartX, cellWidth, beats, nameRowY, items, barLines, ties,
    nameCells: nameCellsOf(built.sources, beats, notesStartX, cellWidth),
    bounds: { left: 0, right: Math.max(...rights), top: Math.min(...tops), bottom: nameRowY + NAME_FONT_NOW / 2 },
    problems,
  };
}

/**
 * 악보 한 장의 배치. 기호와 이름 줄이 차지하는 높이를 재서 `height` 안의 가운데에 놓는다(남는 높이가 없으면 맨 위에 붙인다).
 * 좌표는 오선 그림 상자의 왼쪽 위가 (0, 0)인 무대 단위다.
 */
export function layoutStaff(score: StaffScore, size: StaffSize): StaffLayout {
  const probe = build(score, size, 0);
  const slack = Math.max(0, size.height - (probe.bounds.bottom - probe.bounds.top));
  return build(score, size, slack / 2 - probe.bounds.top);
}
