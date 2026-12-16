import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import { glyphAdvance, glyphBox, type GlyphBox } from '../../src/draw/Glyph';
import { layoutStaff, type StaffLayout, type StaffNote, type StaffRest, type StaffScore } from '../../src/draw/staff/layout';
import { nameRowText } from '../../src/draw/staff/nameCells';
import { isCurrentCell } from '../../src/draw/staff/NameRow';
import { PPQ, type NoteEvent, type Piece } from '../../src/music/domain';
import { note, rest, steps, tied, tieAcrossBar } from '../support/pieces';

// 설계서 N3-3: 악보 배치는 순수 함수다. 세로는 온음계 단계, 가로는 박 칸, 이름 줄은 박 칸마다("계속"·"쉼").

/** 악보 카드 안쪽 상자: 넓은 배치(폭 1920) 카드 1400×240 → 안쪽 폭 1352, 머리말 44를 뺀 높이 196. 좁은 배치(폭 1440) 1360×200 → 1312, 160 */
type Size = { space: number; width: number; height: number };
const WIDE: Size = { space: 20, width: 1352, height: 196 };
const NARROW: Size = { space: 16, width: 1312, height: 160 };
const SIZES: ReadonlyArray<readonly [string, Size]> = [['넓은 배치', WIDE], ['좁은 배치', NARROW]];

const piece = (id: string): Piece => content.pieces[id];
const layoutOf = (p: Pick<Piece, 'events' | 'totalTicks' | 'meter'>, size = WIDE) => layoutStaff({ kind: 'piece', piece: p }, size);
const mapOf = (notes: number[], size = WIDE) => layoutStaff({ kind: 'map', notes }, size);

const notesOf = (l: StaffLayout) => l.items.filter((i): i is StaffNote => i.type === 'note');
const restsOf = (l: StaffLayout) => l.items.filter((i): i is StaffRest => i.type === 'rest');
const right = (b: GlyphBox) => b.x + b.width;
const bottom = (b: GlyphBox) => b.y + b.height;
const overlap = (a: GlyphBox, b: GlyphBox) => a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);

/** 한 박씩 도→…로 이어지는 한 줄 곡(길이는 모두 1박): 기둥 방향·세로 위치를 한꺼번에 본다 */
function line(midis: number[], meter: 3 | 4 = 4): Pick<Piece, 'events' | 'totalTicks' | 'meter'> {
  const events: NoteEvent[] = midis.map((midi, i) => note(`n${i}`, i * PPQ, midi));
  return { events, totalTicks: midis.length * PPQ, meter };
}

describe('세로 위치: 온음계 단계로 (y = 맨 아랫줄 y − (단계 − 2) × 한 칸 ÷ 2)', () => {
  test.each(SIZES)('%s: C4는 아래 덧줄, E4는 맨 아랫줄, G4는 둘째 줄, C5는 셋째 칸, C6은 위의 둘째 덧줄', (_name, size) => {
    const l = mapOf([60, 64, 67, 72, 84], size);
    const [c4, e4, g4, c5, c6] = notesOf(l);
    const s = size.space;
    expect(e4.y).toBeCloseTo(l.bottomLineY, 6);
    expect(c4.y).toBeCloseTo(l.bottomLineY + s, 6);
    expect(g4.y).toBeCloseTo(l.bottomLineY - s, 6);
    expect(c5.y).toBeCloseTo(l.bottomLineY - 2.5 * s, 6);
    expect(c6.y).toBeCloseTo(l.bottomLineY - 6 * s, 6);
  });

  test('다섯 줄은 맨 윗줄부터 한 칸씩 내려오고, E4·G4는 줄 위에, C5는 줄과 줄 사이에 있다', () => {
    const l = mapOf([64, 67, 72]);
    expect(l.lineYs).toHaveLength(5);
    for (let i = 1; i < 5; i++) expect(l.lineYs[i] - l.lineYs[i - 1]).toBeCloseTo(20, 6);
    expect(l.lineYs[4]).toBeCloseTo(l.bottomLineY, 6);
    const [e4, g4, c5] = notesOf(l);
    expect(l.lineYs).toContainEqual(expect.closeTo(e4.y, 6));
    expect(l.lineYs).toContainEqual(expect.closeTo(g4.y, 6));
    expect(l.lineYs.some((y) => Math.abs(y - c5.y) < 1)).toBe(false);
    expect(c5.y).toBeGreaterThan(l.lineYs[1]);
    expect(c5.y).toBeLessThan(l.lineYs[2]);
  });

  test('반음이 아니라 단계다: 파(F4)는 미(E4) 바로 위 반 칸, 레♯ 대신 파♯(66)도 파와 같은 높이', () => {
    const l = mapOf([64, 65, 66]);
    const [e4, f4, fs4] = notesOf(l);
    expect(e4.y - f4.y).toBeCloseTo(10, 6);
    expect(fs4.y).toBeCloseTo(f4.y, 6);
  });

  test('덧줄: C4는 아래 한 줄, C6은 위 두 줄(A5·C6), 오선 안의 음과 C5는 없다. 폭 = 머리 폭 + 0.8칸', () => {
    const l = mapOf([60, 64, 67, 72, 84]);
    const [c4, e4, g4, c5, c6] = notesOf(l);
    expect(c4.ledgers).toHaveLength(1);
    expect(c4.ledgers[0].y).toBeCloseTo(l.bottomLineY + 20, 6);
    expect(c6.ledgers.map((y) => y.y).sort((a, b) => a - b)).toEqual([expect.closeTo(l.bottomLineY - 120, 6), expect.closeTo(l.bottomLineY - 100, 6)]);
    for (const n of [e4, g4, c5]) expect(n.ledgers).toHaveLength(0);
    const headWidth = c4.head.box.width;
    expect(c4.ledgers[0].x2 - c4.ledgers[0].x1).toBeCloseTo(headWidth + 0.8 * 20, 6);
    expect((c4.ledgers[0].x1 + c4.ledgers[0].x2) / 2).toBeCloseTo(c4.cx, 6);
  });

  // 덧줄은 짝수 단계에만: 아래는 C4(0)·A3(−2), 위는 A5(12)·C6(14). 줄과 줄 사이 음(B3·B5)은 가장 가까운 덧줄까지만 긋는다.
  test.each([
    [57, 2], // A3: C4 자리와 그 아래 덧줄
    [59, 1], // B3: C4 자리 덧줄 하나
    [60, 1], // C4
    [62, 0], // D4: 맨 아랫줄 아래 칸
    [77, 0], // F5: 맨 윗줄
    [79, 0], // G5: 맨 윗줄 위 칸
    [81, 1], // A5: 위 첫 덧줄
    [83, 1], // B5: 위 첫 덧줄까지
    [84, 2], // C6: 위 두 줄
  ])('덧줄 개수: MIDI %i → %i개', (midi, count) => {
    expect(notesOf(mapOf([midi]))[0].ledgers).toHaveLength(count);
  });

  test('위 첫 덧줄(A5·B5)은 맨 윗줄에서 한 칸 위, 아래 둘째 덧줄(A3)은 C4 덧줄에서 한 칸 아래다', () => {
    const l = mapOf([81, 83, 57]);
    const [a5, b5, a3] = notesOf(l);
    expect(a5.ledgers.map((x) => x.y)).toEqual([expect.closeTo(l.lineYs[0] - 20, 6)]);
    expect(b5.ledgers.map((x) => x.y)).toEqual([expect.closeTo(l.lineYs[0] - 20, 6)]);
    expect(a3.ledgers.map((x) => x.y)).toEqual([expect.closeTo(l.bottomLineY + 20, 6), expect.closeTo(l.bottomLineY + 40, 6)]);
    expect(a5.y).toBeCloseTo(a5.ledgers[0].y, 6);
  });

  test('오선 안의 쉬운 음 C4~C5 가운데 덧줄이 필요한 것은 C4 하나다', () => {
    const l = layoutOf(line([60, 62, 64, 65, 67, 69, 71, 72]));
    expect(notesOf(l).filter((n) => n.ledgers.length > 0).map((n) => n.midi)).toEqual([60]);
  });
});

describe('기둥: B4 아래 음은 위로, B4와 그 위 음은 아래로', () => {
  const l = layoutOf(line([60, 62, 64, 65, 67, 69, 71, 72]));
  const byMidi = (midi: number) => notesOf(l).find((n) => n.midi === midi)!;

  test.each([[60, true], [62, true], [64, true], [65, true], [67, true], [69, true], [71, false], [72, false]])('MIDI %i → 위로? %s', (midi, up) => {
    expect(byMidi(midi).stemUp).toBe(up);
    expect(byMidi(midi).stem?.up).toBe(up);
  });

  test('길이 3.5칸 · 위로 가는 기둥은 머리 오른쪽 가장자리, 아래로 가는 기둥은 왼쪽 가장자리에 붙는다', () => {
    const up = byMidi(64);
    const down = byMidi(71);
    expect(Math.abs(up.stem!.y2 - up.stem!.y1)).toBeCloseTo(3.5 * 20, 6);
    expect(up.stem!.y2).toBeLessThan(up.stem!.y1);
    expect(up.stem!.x).toBeCloseTo(right(up.head.box) - 0.06 * 20, 6);
    expect(Math.abs(down.stem!.y2 - down.stem!.y1)).toBeCloseTo(3.5 * 20, 6);
    expect(down.stem!.y2).toBeGreaterThan(down.stem!.y1);
    expect(down.stem!.x).toBeCloseTo(down.head.box.x + 0.06 * 20, 6);
  });

  test('길이에 따라 머리가 다르다: 1박 검은 머리, 2박 빈 머리(기둥 있음), 3박 점 2분음표, 4박 온음표(기둥 없음)', () => {
    const l2 = layoutOf(piece('rhythm-c'));
    expect(notesOf(l2).map((n) => [n.beats, n.head.name, n.stem !== null])).toEqual([[2, 'noteheadHalf', true], [1, 'noteheadBlack', true], [1, 'noteheadBlack', true]]);
    const l4 = layoutOf(piece('long4'));
    expect(notesOf(l4)[0].head.name).toBe('noteheadWhole');
    expect(notesOf(l4)[0].stem).toBeNull();
    expect(notesOf(l4)[0].stemUp).toBeNull();
    const l3 = layoutOf({ events: [note('a', 0, 62, 3 * PPQ)], totalTicks: 3 * PPQ, meter: 3 });
    expect(notesOf(l3)[0].head.name).toBe('noteheadHalf');
    expect(notesOf(l3)[0].dot?.name).toBe('augmentationDot');
  });
});

describe('이름 줄: 박 칸마다 하나, 긴 음은 첫 칸에 계이름 뒤 칸들에 "계속", 쉼은 칸마다 "쉼"', () => {
  test('rhythm-c = "도 · 계속 · 레 · 미"', () => {
    expect(nameRowText(layoutOf(piece('rhythm-c')).nameCells)).toBe('도 · 계속 · 레 · 미');
  });

  test('long4 = "도 · 계속 · 계속 · 계속 · 쉼 · 쉼 · 쉼 · 쉼"', () => {
    expect(nameRowText(layoutOf(piece('long4')).nameCells)).toBe('도 · 계속 · 계속 · 계속 · 쉼 · 쉼 · 쉼 · 쉼');
  });

  test('tie-demo = "솔 · 계속 · 쉼 · 쉼" (붙임줄 뒤쪽 음도 "계속")', () => {
    expect(nameRowText(layoutOf(piece('tie-demo')).nameCells)).toBe('솔 · 계속 · 쉼 · 쉼');
  });

  test('작은 계단 = "도 · 레 · 미 · 파 · 솔 · 파 · 미 · 레", 같은 음이 이어져도 붙임줄이 없으면 계이름을 다시 적는다 (텅잉)', () => {
    expect(nameRowText(layoutOf(steps()).nameCells)).toBe('도 · 레 · 미 · 파 · 솔 · 파 · 미 · 레');
    expect(nameRowText(layoutOf(piece('tongue4')).nameCells)).toBe('도 · 도 · 도 · 도');
  });

  test('칸은 곡의 박 수만큼 있고 칸마다 사건 번호가 있다: 한 사건의 첫 칸만 first', () => {
    const l = layoutOf(piece('long4'));
    expect(l.nameCells).toHaveLength(8);
    expect(l.nameCells.map((c) => [c.eventIndex, c.first])).toEqual([[0, true], [0, false], [0, false], [0, false], [1, true], [1, false], [1, false], [1, false]]);
    expect(l.nameCells.map((c) => c.kind)).toEqual(['name', 'continue', 'continue', 'continue', 'rest', 'rest', 'rest', 'rest']);
  });

  test('지금 칸: 박을 알려 주면 그 박의 칸 하나, 알려 주지 않으면 지금 음·쉼의 첫 칸 하나, 지금이 없으면 없다', () => {
    const cells = layoutOf(piece('long4')).nameCells; // 도(4박) 다음 쉼(4박)
    const current = (index: number | null, beat: number | null) => cells.map((c) => isCurrentCell(c, index, beat));
    const only = (n: number) => cells.map((_, i) => i === n);
    expect(current(0, null)).toEqual(only(0));
    expect(current(0, 2)).toEqual(only(2));
    expect(current(0, 3)).toEqual(only(3));
    expect(current(1, null)).toEqual(only(4));
    expect(current(1, 6)).toEqual(only(6));
    expect(current(null, null)).toEqual(only(-1));
    expect(current(null, 2)).toEqual(only(-1));
    // 지금 음에 속하지 않는 박은 지금이 아니다
    expect(current(0, 5)).toEqual(only(-1));
  });

  test('칸은 서로 붙어 있고 가운데가 음표·쉼표의 가운데다', () => {
    const l = layoutOf(piece('rhythm-c'));
    l.nameCells.forEach((c, i) => {
      expect(c.x).toBeCloseTo(l.notesStartX + i * l.cellWidth, 6);
      expect(c.width).toBeCloseTo(l.cellWidth, 6);
      expect(c.cx).toBeCloseTo(c.x + c.width / 2, 6);
    });
    for (const item of l.items) expect(l.nameCells[item.beat].cx).toBeCloseTo(item.cx, 6);
  });

  test('음 지도: 음 하나가 칸 하나. 7차시 "파 · 솔 · 라 · 시 · 높은 도", Q05 "도 · 미 · 솔 · 높은 도"', () => {
    expect(nameRowText(mapOf([65, 67, 69, 71, 72]).nameCells)).toBe('파 · 솔 · 라 · 시 · 높은 도');
    expect(nameRowText(mapOf([60, 64, 67, 72]).nameCells)).toBe('도 · 미 · 솔 · 높은 도');
  });
});

describe('붙임줄과 시작 표시', () => {
  test('tie-demo: 소리를 새로 내는 음은 하나(첫 솔), 둘째 솔은 이어질 뿐이고 곡선이 둘을 잇는다', () => {
    const l = layoutOf(piece('tie-demo'));
    expect(notesOf(l).map((n) => n.attack)).toEqual([true, false]);
    expect(notesOf(l).filter((n) => n.attack)).toHaveLength(1);
    expect(notesOf(l)[1].tiedFrom).toBe(0);
    expect(l.ties).toHaveLength(1);
    expect(l.ties[0]).toMatchObject({ fromIndex: 0, toIndex: 1 });
  });

  test('붙임줄이 없으면 모든 음이 시작이고 곡선이 없다', () => {
    const l = layoutOf(steps());
    expect(notesOf(l).every((n) => n.attack && n.tiedFrom === null)).toBe(true);
    expect(l.ties).toHaveLength(0);
  });

  test('곡선은 두 머리 사이에 놓이고, 기둥이 위로 가는 음은 머리 아래로 처진다(위로 가는 음 G4)', () => {
    const l = layoutOf(piece('tie-demo'));
    const [a, b] = notesOf(l);
    const tie = l.ties[0];
    expect(tie.above).toBe(false);
    expect(tie.top).toBeGreaterThan(a.y);
    expect(tie.bottom).toBeGreaterThan(tie.top);
    const xs = [...tie.d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(Math.min(...xs)).toBeGreaterThan(a.cx);
    expect(Math.max(...xs)).toBeLessThan(b.cx);
    expect(tie.d.startsWith('M ')).toBe(true);
    expect(tie.d.endsWith('Z')).toBe(true);
  });

  test('기둥이 아래로 가는 높은 음(B4)의 붙임줄은 머리 위로 처진다', () => {
    const events: NoteEvent[] = [note('a', 0, 71, PPQ, { tieGroupId: 't' }), note('b', PPQ, 71, PPQ, { tieGroupId: 't' }), rest('r', 2 * PPQ, 2 * PPQ)];
    const l = layoutOf({ events, totalTicks: 4 * PPQ, meter: 4 });
    expect(l.ties[0].above).toBe(true);
    expect(l.ties[0].bottom).toBeLessThan(notesOf(l)[0].y);
  });

  test('붙임줄이 마디선을 넘는다: 곡선이 마디선 위를 지나가고 이름은 "도 · … · 계속"', () => {
    const l = layoutOf(tieAcrossBar());
    const bar = l.barLines.find((b) => !b.final)!;
    const xs = [...l.ties[0].d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(Math.min(...xs)).toBeLessThan(bar.x);
    expect(Math.max(...xs)).toBeGreaterThan(bar.x);
    expect(l.nameCells[4].text).toBe('계속');
    expect(l.problems).toEqual([]);
  });

  test('세 음을 잇는 붙임줄: 곡선 둘, 시작은 하나', () => {
    const events: NoteEvent[] = [0, 1, 2].map((i) => note(`n${i}`, i * PPQ, 67, PPQ, { tieGroupId: 't' }));
    events.push(rest('r', 3 * PPQ, PPQ));
    const l = layoutOf({ events, totalTicks: 4 * PPQ, meter: 4 });
    expect(l.ties.map((t) => [t.fromIndex, t.toIndex])).toEqual([[0, 1], [1, 2]]);
    expect(notesOf(l).filter((n) => n.attack)).toHaveLength(1);
    expect(nameRowText(l.nameCells)).toBe('솔 · 계속 · 계속 · 쉼');
  });
});

describe('가로 배치: 왼쪽 여백 24 → 높은음자리표 → 0.6칸 → 박자표 → 1.5칸 → 음표, 박 폭 = 남은 폭 ÷ 전체 박 수', () => {
  test('넓은 배치 8박: 음표 시작 157.28, 박 폭 149.34 (약 149)', () => {
    const l = layoutOf(steps(), WIDE);
    expect(l.notesStartX).toBeCloseTo(24 + (671 / 250) * 20 + 0.6 * 20 + (470 / 250) * 20 + 1.5 * 20, 6);
    expect(l.notesStartX).toBeCloseTo(157.28, 2);
    expect(l.cellWidth).toBeCloseTo((1352 - l.notesStartX) / 8, 9);
    expect(Math.round(l.cellWidth)).toBe(149);
    expect(l.cellWidth).toBeCloseTo(149.34, 2);
  });

  test('좁은 배치 8박: 박 폭 147.67 (약 148)', () => {
    const l = layoutOf(steps(), NARROW);
    expect(l.notesStartX).toBeCloseTo(24 + (671 / 250) * 16 + 0.6 * 16 + (470 / 250) * 16 + 1.5 * 16, 6);
    expect(Math.round(l.cellWidth)).toBe(148);
    expect(l.cellWidth).toBeCloseTo(147.67, 2);
  });

  test('음표와 쉼표는 시작 박 칸의 가운데, 마디선은 칸과 칸 사이(둘째 마디가 시작하는 곳)에 선다', () => {
    const l = layoutOf(steps());
    notesOf(l).forEach((n, i) => {
      expect(n.cx).toBeCloseTo(l.notesStartX + (i + 0.5) * l.cellWidth, 6);
      expect(n.head.box.x + n.head.box.width / 2).toBeCloseTo(n.cx, 6);
    });
    expect(l.barLines).toHaveLength(2);
    expect(l.barLines[0]).toEqual({ x: expect.closeTo(l.notesStartX + 4 * l.cellWidth, 6), final: false });
    expect(l.barLines[0].x).toBeCloseTo((notesOf(l)[3].cx + notesOf(l)[4].cx) / 2, 6);
    expect(l.barLines[1]).toEqual({ x: 1352, final: true });
  });

  test('3/4는 세 박마다 마디선: 6박이면 가운데 하나', () => {
    const l = layoutOf(line([60, 62, 64, 65, 67, 69], 3));
    expect(l.barLines.filter((b) => !b.final).map((b) => b.x)).toEqual([expect.closeTo(l.notesStartX + 3 * l.cellWidth, 6)]);
  });

  test('음 지도는 박자표도 마디선도 없다: 높은음자리표 뒤 0.6칸+1.5칸, 음 하나가 칸 하나', () => {
    const l = mapOf([60, 62, 64]);
    expect(l.timeSignature).toBeNull();
    expect(l.barLines).toEqual([]);
    expect(l.notesStartX).toBeCloseTo(24 + (671 / 250) * 20 + 0.6 * 20 + 1.5 * 20, 6);
    expect(l.cellWidth).toBeCloseTo((1352 - l.notesStartX) / 3, 9);
    expect(notesOf(l).map((n) => n.head.name)).toEqual(['noteheadWhole', 'noteheadWhole', 'noteheadWhole']);
    expect(notesOf(l).every((n) => n.stem === null)).toBe(true);
  });

  test('높은음자리표는 G 줄(아래서 둘째 줄)에 원점이 있고, 박자표는 분자가 넷째 줄·분모가 둘째 줄에 놓인다', () => {
    const l = layoutOf(steps());
    expect(l.clef.name).toBe('gClef');
    expect(l.clef.y).toBeCloseTo(l.bottomLineY - 20, 6);
    expect(l.clef.x).toBe(24);
    expect(l.timeSignature!.meter).toBe(4);
    expect(l.timeSignature!.numerator.name).toBe('timeSig4');
    expect(l.timeSignature!.numerator.y).toBeCloseTo(l.bottomLineY - 60, 6);
    expect(l.timeSignature!.denominator.name).toBe('timeSig4');
    expect(l.timeSignature!.denominator.y).toBeCloseTo(l.bottomLineY - 20, 6);
    const l3 = layoutOf(line([60, 62, 64], 3));
    expect(l3.timeSignature!.numerator.name).toBe('timeSig3');
    expect(l3.timeSignature!.denominator.name).toBe('timeSig4');
    // 3과 4는 가로로 가운데를 맞춘다
    const n = l3.timeSignature!.numerator.box;
    const d = l3.timeSignature!.denominator.box;
    expect(n.x + n.width / 2).toBeCloseTo(d.x + d.width / 2, 0);
  });

  test('높은음자리표 → 박자표 → 첫 음표 사이가 0.6칸·1.5칸 이상 떨어져 있다', () => {
    const l = layoutOf(steps());
    const t = l.timeSignature!;
    expect(t.box.x - right(l.clef.box)).toBeGreaterThanOrEqual(0.6 * 20 - 1);
    const first = notesOf(l)[0];
    expect(first.head.box.x - right(t.box)).toBeGreaterThan(1.5 * 20);
    expect(t.advance).toBeCloseTo(glyphAdvance('timeSig4', 20), 9);
  });
});

describe('올림표·점·쉼표', () => {
  test('파♯(66)는 파(65)와 같은 높이에 올림표가 머리 왼쪽에 붙는다', () => {
    const l = mapOf([66]);
    const n = notesOf(l)[0];
    expect(n.accidental?.name).toBe('accidentalSharp');
    expect(right(n.accidental!.box)).toBeCloseTo(n.head.box.x - 0.2 * 20, 6);
    expect(n.accidental!.y).toBeCloseTo(n.y, 6);
    expect(overlap(n.accidental!.box, n.head.box)).toBe(false);
    expect(notesOf(mapOf([65]))[0].accidental).toBeNull();
  });

  test('점 2분음표의 점: 줄 위의 음(C4 덧줄)은 윗칸에, 칸 안의 음(D4)은 그 칸에 찍는다', () => {
    const dotted = (midi: number) => notesOf(layoutOf({ events: [note('a', 0, midi, 3 * PPQ)], totalTicks: 3 * PPQ, meter: 3 })).at(0)!;
    const onLine = dotted(60);
    const inSpace = dotted(62);
    expect(onLine.dot!.y).toBeCloseTo(onLine.y - 10, 6);
    expect(inSpace.dot!.y).toBeCloseTo(inSpace.y, 6);
    expect(onLine.dot!.box.x - right(onLine.head.box)).toBeCloseTo(0.4 * 20, 6);
  });

  test('쉼표: 4분쉼표·2분쉼표는 가운데(셋째) 줄, 온쉼표는 넷째 줄에 걸린다', () => {
    const l = layoutOf({ events: [rest('a', 0, PPQ), rest('b', PPQ, 2 * PPQ), rest('c', 3 * PPQ, PPQ)], totalTicks: 4 * PPQ, meter: 4 });
    const [quarter, half] = restsOf(l);
    expect(quarter.glyph.name).toBe('restQuarter');
    expect(quarter.glyph.y).toBeCloseTo(l.bottomLineY - 40, 6);
    expect(half.glyph.name).toBe('restHalf');
    expect(half.glyph.y).toBeCloseTo(l.bottomLineY - 40, 6);
    // 2분쉼표는 가운데 줄 위에 얹힌다: 상자 아래가 그 줄(부록 F의 값 2/250칸 아래까지)
    expect(bottom(half.glyph.box)).toBeCloseTo(l.lineYs[2] + (2 / 250) * 20, 6);
    const whole = layoutOf(piece('long4'));
    const rw = restsOf(whole)[0];
    expect(rw.glyph.name).toBe('restWhole');
    expect(rw.glyph.y).toBeCloseTo(whole.bottomLineY - 60, 6);
    // 온쉼표는 넷째 줄에 매달린다: 상자 위가 그 줄(−9/250칸 위까지)
    expect(rw.glyph.box.y).toBeCloseTo(whole.lineYs[1] - (9 / 250) * 20, 6);
    expect(rw.glyph.box.x + rw.glyph.box.width / 2).toBeCloseTo(rw.cx, 6);
  });

  test('3박 쉼: 3/4에서는 온쉼표, 4/4에서는 점 2분쉼표', () => {
    const r3 = (meter: 3 | 4) => restsOf(layoutOf({ events: [rest('a', 0, 3 * PPQ), ...(meter === 4 ? [rest('b', 3 * PPQ, PPQ)] : [])], totalTicks: meter * PPQ, meter }))[0];
    expect(r3(3).glyph.name).toBe('restWhole');
    expect(r3(3).dot).toBeNull();
    expect(r3(4).glyph.name).toBe('restHalf');
    expect(r3(4).dot?.name).toBe('augmentationDot');
  });
});

describe('겹침 없음 · 상자 안 · 그릴 수 있음 (B7의 배치 쪽 확인)', () => {
  const pieces = Object.entries(content.pieces);

  test('내용 곡 18개가 모두 그릴 수 있다: 박에 맞고 마디선을 넘지 않는다', () => {
    expect(pieces).toHaveLength(18);
    for (const [id, p] of pieces) {
      for (const [name, size] of SIZES) expect(layoutOf(p, size).problems, `${id} ${name}`).toEqual([]);
    }
  });

  test.each(SIZES)('%s: 모든 곡에서 높은음자리표·박자표·첫 음표 상자가 서로 겹치지 않는다', (_name, size) => {
    for (const [id, p] of pieces) {
      const l = layoutOf(p, size);
      const first = l.items[0];
      const firstBox = first.type === 'note' ? first.head.box : first.glyph.box;
      const boxes = [l.clef.box, l.timeSignature!.box, firstBox];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j]), `${id}: ${i}-${j}`).toBe(false);
    }
  });

  test.each(SIZES)('%s: 음 지도와 Q05에서 높은음자리표와 첫 음표가 겹치지 않는다', (_name, size) => {
    for (const notes of [[60, 72], [60, 62, 64, 65, 67], [65, 67, 69, 71, 72], [60, 64, 67, 72]]) {
      const l = mapOf(notes, size);
      expect(overlap(l.clef.box, notesOf(l)[0].head.box)).toBe(false);
    }
  });

  test.each(SIZES)('%s: 모든 곡이 악보 카드 안쪽 상자 안에 들어간다(위 0 이상, 이름 줄 아래 ≤ 높이, 오른쪽 ≤ 폭)', (_name, size) => {
    for (const [id, p] of pieces) {
      const b = layoutOf(p, size).bounds;
      expect(b.top, `${id} 위`).toBeGreaterThanOrEqual(-1e-9);
      expect(b.bottom, `${id} 아래`).toBeLessThanOrEqual(size.height + 1e-9);
      expect(b.right, `${id} 오른쪽`).toBeLessThanOrEqual(size.width + 1e-9);
    }
    for (const notes of [[60, 72], [60, 64, 67, 72]]) {
      const b = mapOf(notes, size).bounds;
      expect(b.top).toBeGreaterThanOrEqual(-1e-9);
      expect(b.bottom).toBeLessThanOrEqual(size.height + 1e-9);
    }
  });

  test.each(SIZES)('%s: 이름 줄은 모든 기호 아래에 있다(음표·기둥·덧줄·붙임줄·쉼표와 겹치지 않음)', (_name, size) => {
    for (const [id, p] of pieces) {
      const l = layoutOf(p, size);
      const top = l.nameRowY - 17;
      for (const item of l.items) {
        if (item.type === 'note') {
          expect(item.head.box.y + item.head.box.height, `${id} 머리`).toBeLessThan(top);
          if (item.stem) expect(Math.max(item.stem.y1, item.stem.y2), `${id} 기둥`).toBeLessThan(top);
        } else {
          expect(bottom(item.glyph.box), `${id} 쉼표`).toBeLessThan(top);
        }
      }
      for (const tie of l.ties) expect(tie.bottom, `${id} 붙임줄`).toBeLessThan(top);
    }
  });

  // 이름 줄 자리(N3-3에서 정한 값): 글자 줄(높이 34)의 위쪽은 맨 아랫줄 아래 2칸에 6을 더한 곳이다.
  // 2칸은 가장 낮은 기호(기둥 끝 1.67칸 · 아래 덧줄 머리 1.5칸 · 높은음자리표 꼬리 1.63칸)와 C4 커서 고리가 내려오는 만큼이다.
  test.each(SIZES)('%s: 이름 줄의 위쪽은 맨 아랫줄에서 2칸 + 6 아래, 가운데는 거기서 17 더 아래', (_name, size) => {
    for (const [id, p] of pieces) {
      const l = layoutOf(p, size);
      expect(l.nameRowY - 17 - l.bottomLineY, id).toBeCloseTo(2 * size.space + 6, 6);
    }
  });

  test('모든 곡: 사건마다 기호 하나(번호 순서 그대로), 이름 칸은 박 수만큼, 칸마다 말이 있다', () => {
    for (const [id, p] of pieces) {
      const l = layoutOf(p);
      expect(l.items.map((i) => i.index), id).toEqual(p.events.map((_, i) => i));
      expect(l.items.map((i) => i.type), id).toEqual(p.events.map((e) => e.kind));
      expect(l.nameCells, id).toHaveLength(p.totalTicks / PPQ);
      expect(l.nameCells.every((c) => c.text !== ''), id).toBe(true);
    }
  });

  test('음 번호는 건반 이름 규칙과 같다: 곡마다 이름 줄의 계이름만 모으면 그 곡의 음 이름과 같다', () => {
    const names = new Set(Object.values(content.pieces).flatMap((p) => layoutOf(p).nameCells.map((c) => c.text)));
    expect([...names].sort()).toEqual(['계속', '도', '라', '레', '미', '쉼', '시', '솔', '파', '높은 도'].sort());
  });
});

describe('세로 가운데 맞춤', () => {
  test('높이에 여유가 있으면 위아래 여유가 같다(가운데), 모자라면 맨 위에 붙는다', () => {
    const roomy = layoutOf(steps(), { space: 20, width: 1352, height: 400 });
    expect(roomy.bounds.top).toBeCloseTo(400 - roomy.bounds.bottom, 6);
    const tight = layoutOf(steps(), { space: 20, width: 1352, height: 100 });
    expect(tight.bounds.top).toBeCloseTo(0, 6);
  });

  test('높은음자리표는 맨 윗줄 위로 28, 맨 아랫줄 아래로 33 나온다(한 칸 20)', () => {
    const l = layoutOf(steps());
    expect(l.lineYs[0] - l.clef.box.y).toBeCloseTo(27.8, 1);
    expect(bottom(l.clef.box) - l.bottomLineY).toBeCloseTo(32.6, 1);
    const g = glyphBox('gClef', { x: 0, y: 0, space: 20 });
    expect(g.height).toBeCloseTo(((1098 + 658) / 250) * 20, 6);
  });

  test('음이 더 높아져도(C6) 위가 잘리지 않게 위 여유를 늘린다', () => {
    const l = mapOf([60, 84]);
    expect(l.bounds.top).toBeGreaterThanOrEqual(-1e-9);
    const c6 = notesOf(l)[1];
    expect(c6.head.box.y).toBeGreaterThanOrEqual(l.bounds.top - 1e-9);
  });
});

describe('그릴 수 없는 곡은 문제로 알린다', () => {
  const p = (events: NoteEvent[], total: number): StaffScore => ({ kind: 'piece', piece: { events, totalTicks: total, meter: 4 } });

  test('마디선을 넘는 2박(4박째 시작)', () => {
    const l = layoutStaff(p([note('a', 0, 60, 3 * PPQ), note('b', 3 * PPQ, 62, 2 * PPQ), rest('c', 5 * PPQ, 3 * PPQ)], 8 * PPQ), WIDE);
    expect(l.problems.some((m) => m.includes('b') && m.includes('마디선'))).toBe(true);
  });

  test('4박보다 긴 음, 반 박 음, 박에 맞지 않는 시작', () => {
    expect(layoutStaff(p([note('a', 0, 60, 5 * PPQ)], 5 * PPQ), WIDE).problems.length).toBeGreaterThan(0);
    expect(layoutStaff(p([note('a', 0, 60, PPQ / 2), rest('r', PPQ / 2, 3.5 * PPQ)], 4 * PPQ), WIDE).problems.length).toBeGreaterThan(0);
    expect(layoutStaff(p([rest('r', 0, PPQ / 2), note('a', PPQ / 2, 60, PPQ)], 1.5 * PPQ), WIDE).problems.length).toBeGreaterThan(0);
  });

  test('그래도 그리기는 한다: 가까운 길이로 그리고 이름 칸도 있다', () => {
    const l = layoutStaff(p([note('a', 0, 60, 5 * PPQ)], 5 * PPQ), WIDE);
    expect(l.items).toHaveLength(1);
    expect(l.nameCells).toHaveLength(5);
  });
});
