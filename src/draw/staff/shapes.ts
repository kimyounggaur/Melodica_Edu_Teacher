// 음표·쉼표·붙임줄의 모양과 자리 (설계서 5.4). 순수 계산이라 화면 없이 시험한다.
import { diatonicStep, spelling } from '../../music/spelling';
import type { GlyphName } from '../Glyph';
import {
  ACCIDENTAL_GAP, DOT_GAP, LEDGER_OVERHANG, STEM_ATTACH, STEM_LENGTH, STEM_THICKNESS,
  TIE_DEPTH, TIE_GAP, TIE_INSET, TIE_THICKNESS,
  boxRight, placeCentered, placeGlyph, positionY,
  type LedgerLine, type PlacedGlyph, type StemLine,
} from './geometry';

/** 음의 길이(박)마다 머리 모양: 1박 검은 머리+기둥, 2박 빈 머리+기둥, 3박 점 2분음표, 4박 온음표(기둥 없음) */
const NOTE_FORMS: Readonly<Record<number, { head: GlyphName; stem: boolean; dot: boolean }>> = {
  1: { head: 'noteheadBlack', stem: true, dot: false },
  2: { head: 'noteheadHalf', stem: true, dot: false },
  3: { head: 'noteheadHalf', stem: true, dot: true },
  4: { head: 'noteheadWhole', stem: false, dot: false },
};

/** 그릴 수 있는 길이인가 (1~4박). 마디선을 넘는지는 따로 본다 */
export const isDrawableBeats = (beats: number): boolean => Number.isInteger(beats) && beats >= 1 && beats <= 4;

/** 그릴 수 없는 길이는 가까운 작은 길이로 그린다(문제는 layout의 problems에 남는다) */
const formOf = (beats: number) => NOTE_FORMS[Math.min(4, Math.max(1, Math.floor(beats)))];

export type NoteShape = {
  /** 온음계 단계(C4=0) */
  position: number;
  y: number;
  head: PlacedGlyph;
  /** 기둥이 위로 가면 true, 아래로 가면 false, 기둥이 없는 온음표는 null */
  stemUp: boolean | null;
  stem: StemLine | null;
  ledgers: LedgerLine[];
  accidental: PlacedGlyph | null;
  dot: PlacedGlyph | null;
};

/** 기둥은 B4(단계 6)와 그보다 높은 음은 아래로, 낮은 음은 위로 */
export const stemGoesUp = (position: number): boolean => position < 6;

/** 덧줄이 필요한 자리(짝수 단계): 아래는 0, −2, … 위는 12, 14, … */
function ledgerPositions(position: number): number[] {
  const out: number[] = [];
  if (position <= 0) for (let p = 0; p >= position; p -= 2) out.push(p);
  if (position >= 12) for (let p = 12; p <= position; p += 2) out.push(p);
  return out;
}

export type NoteShapeInput = { midi: number; beats: number; cx: number; bottomLineY: number; space: number };

export function noteShape({ midi, beats, cx, bottomLineY, space }: NoteShapeInput): NoteShape {
  const spell = spelling(midi);
  const position = diatonicStep(spell);
  const y = positionY(position, bottomLineY, space);
  const form = formOf(beats);
  const head = placeCentered(form.head, cx, y, space);
  const left = head.box.x;
  const right = boxRight(head.box);

  let stemUp: boolean | null = null;
  let stem: StemLine | null = null;
  if (form.stem) {
    stemUp = stemGoesUp(position);
    const thickness = STEM_THICKNESS * space;
    const startY = y + (stemUp ? -STEM_ATTACH : STEM_ATTACH) * space;
    stem = {
      // 기둥의 바깥 가장자리가 머리의 가장자리에 닿는다: 위로 가면 오른쪽, 아래로 가면 왼쪽
      x: stemUp ? right - thickness / 2 : left + thickness / 2,
      y1: startY,
      y2: startY + (stemUp ? -STEM_LENGTH : STEM_LENGTH) * space,
      up: stemUp,
    };
  }

  const ledgers = ledgerPositions(position).map((p): LedgerLine => ({
    x1: left - LEDGER_OVERHANG * space,
    x2: right + LEDGER_OVERHANG * space,
    y: positionY(p, bottomLineY, space),
  }));

  let accidental: PlacedGlyph | null = null;
  if (spell.accidental === 'sharp') {
    const box = placeGlyph('accidentalSharp', 0, y, space).box;
    accidental = placeGlyph('accidentalSharp', left - ACCIDENTAL_GAP * space - boxRight(box), y, space);
  }

  // 점은 선 위의 음이면 한 칸 위 빈 칸에, 칸 안의 음이면 그 칸에 찍는다
  let dot: PlacedGlyph | null = null;
  if (form.dot) dot = placeGlyph('augmentationDot', right + DOT_GAP * space, position % 2 === 0 ? y - space / 2 : y, space);

  return { position, y, head, stemUp, stem, ledgers, accidental, dot };
}

export type RestShape = { glyph: PlacedGlyph; dot: PlacedGlyph | null };

/**
 * 쉼표: 온쉼표는 넷째 줄에 매달리고, 2분쉼표는 셋째(가운데) 줄 위에 얹힌다(부록 F). 4분쉼표는 가운데 줄이 가운데.
 * 3박 쉼은 3/4에서는 온쉼표(한 마디 쉼), 4/4에서는 점 2분쉼표다.
 */
export function restShape({ beats, meter, cx, bottomLineY, space }: { beats: number; meter: 3 | 4; cx: number; bottomLineY: number; space: number }): RestShape {
  const whole = beats >= 4 || (beats === 3 && meter === 3);
  const half = !whole && beats >= 2;
  const name: GlyphName = whole ? 'restWhole' : half ? 'restHalf' : 'restQuarter';
  const originY = whole ? bottomLineY - 3 * space : bottomLineY - 2 * space;
  const glyph = placeCentered(name, cx, originY, space);
  const dotted = !whole && beats === 3;
  return { glyph, dot: dotted ? placeGlyph('augmentationDot', boxRight(glyph.box) + DOT_GAP * space, bottomLineY - 2.5 * space, space) : null };
}

export type TieCurve = { fromIndex: number; toIndex: number; above: boolean; d: string; top: number; bottom: number };

/**
 * 붙임줄: 같은 높이의 두 머리를 곡선으로 잇는다. 기둥이 위로 가는 음은 머리 아래로, 아래로 가는 음은 위로 처진다.
 * 가운데가 두껍고 끝이 가는 초승달 모양의 닫힌 path 하나다.
 */
export function tieCurve(fromIndex: number, toIndex: number, from: { cx: number; y: number }, to: { cx: number; y: number }, above: boolean, space: number): TieCurve {
  const sign = above ? -1 : 1;
  const x1 = from.cx + TIE_INSET * space;
  const x2 = to.cx - TIE_INSET * space;
  const y1 = from.y + sign * TIE_GAP * space;
  const y2 = to.y + sign * TIE_GAP * space;
  const reach = (x2 - x1) * 0.3;
  // 3차 곡선의 제어점 높이는 실제 처짐의 4/3배다
  const outer = sign * TIE_DEPTH * space * (4 / 3);
  const inner = sign * (TIE_DEPTH - TIE_THICKNESS) * space * (4 / 3);
  const d = [
    `M ${x1} ${y1}`,
    `C ${x1 + reach} ${y1 + outer} ${x2 - reach} ${y2 + outer} ${x2} ${y2}`,
    `C ${x2 - reach} ${y2 + inner} ${x1 + reach} ${y1 + inner} ${x1} ${y1}`,
    'Z',
  ].join(' ');
  const base = Math.max(y1, y2);
  const baseTop = Math.min(y1, y2);
  const depth = TIE_DEPTH * space;
  return { fromIndex, toIndex, above, d, top: above ? baseTop - depth : baseTop, bottom: above ? base : base + depth };
}

/** 이 음표 모양이 가장 깊이 내려오는 y (이름 줄 자리를 정하는 데 쓴다) */
export function lowestY(shape: NoteShape): number {
  const candidates = [shape.head.box.y + shape.head.box.height];
  if (shape.stem) candidates.push(shape.stem.y1, shape.stem.y2);
  if (shape.accidental) candidates.push(shape.accidental.box.y + shape.accidental.box.height);
  for (const ledger of shape.ledgers) candidates.push(ledger.y);
  return Math.max(...candidates);
}

/** 이 음표 모양이 가장 높이 올라가는 y (맨 위 여백을 정하는 데 쓴다) */
export function highestY(shape: NoteShape): number {
  const candidates = [shape.head.box.y];
  if (shape.stem) candidates.push(shape.stem.y1, shape.stem.y2);
  if (shape.accidental) candidates.push(shape.accidental.box.y);
  for (const ledger of shape.ledgers) candidates.push(ledger.y);
  return Math.min(...candidates);
}
