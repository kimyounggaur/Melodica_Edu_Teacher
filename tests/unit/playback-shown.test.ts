// 재생 중 화면 값 시험 (설계서 5.4~5.6, 6.8, N4-4): 재생 값(PlaybackView) 하나에서 큰 자리·음 정보·눌린 건반·지금 음·손자리·
// 악보 커서·박 표시를 한꺼번에 만드는 순수 함수(shownOf)와, 엔진 프레임에서 재생 값을 추리는 playbackViewOf 를 표로 시험한다.
// 진짜 엔진을 돌려 같은 값이 서로 맞는지는 playback-sync.test.ts 가 본다.
import { describe, expect, test } from 'vitest';
import { IDLE_FRAME, type PlaybackFrame } from '../../src/engine';
import { lessonViewOf, noteInfo, NO_FINGER_TEXT, type LessonView } from '../../src/screens/lesson/lessonView';
import { COUNT_IN_INFO, REST_BIG, REST_INFO, breathIdleInfo, breathInfo, restingPressOf, shownOf } from '../../src/screens/lesson/playbackShown';
import { IDLE_PLAYBACK, playbackViewOf, type PlaybackView } from '../../src/state/playbackView';

const BPM = 60;
/** 5차시(음 지도): 도·레·미 중 고른 음 하나를 2박 불고 2박 쉰다 */
const explore = (noteIndex = 0): LessonView => lessonViewOf('L05', { noteIndex }, null, true);
/** 10차시(연습곡): 도 레 미 파 솔 파 미 레, 쉼이 없다 */
const piece = (): LessonView => lessonViewOf('L10', undefined, null, true);
/** 10차시 리듬 A: 도 · 도 · 미 · 쉼 (네 번째 박이 쉼) */
const rhythm = (): LessonView => lessonViewOf('L10', { pieceId: 'rhythm-a' }, null, true);
/** 9차시: 쉬는 동안 손자리를 옮기는 곡(도 자리 → 파 자리) */
const shift = (): LessonView => lessonViewOf('L09', undefined, null, true);

/** 3차시(숨·박): 첫 연습은 도 두 박 + 쉼 두 박(long2) */
const breath = (pieceId?: string): LessonView => lessonViewOf('L03', pieceId === undefined ? undefined : { pieceId }, null, true);
/** 4차시(숨·박): 첫 연습은 같은 도 네 번(tongue4), 그 밖에 소리 둘 쉼 둘·네 박·붙임줄 */
const tongue = (pieceId?: string): LessonView => lessonViewOf('L04', pieceId === undefined ? undefined : { pieceId }, null, true);

const play = (patch: Partial<PlaybackView> = {}): PlaybackView => ({ ...IDLE_PLAYBACK, state: 'PLAYING', eventIndex: 0, ...patch });
const show = (view: LessonView, playback: PlaybackView, manual: number | null = null) => shownOf({ view, playback, manual, bpm: BPM });

describe('가만히 있을 때(READY): 고른 음 그대로', () => {
  test('음 지도: 고른 음의 이름·음 정보, 커서는 고른 음, 박 점은 꺼지고 글은 박자와 빠르기', () => {
    const shown = show(explore(1), IDLE_PLAYBACK);
    expect(shown).toMatchObject({
      kind: 'idle', big: '레', info: 'D4 · 손 2', pressedMidi: null, nowMidi: 62, position: 'c-position',
      cursor: { index: 1, beat: null }, dot: null, beatText: '4/4 · 빠르기 60', active: false,
    });
  });
  test('곡: 커서가 없다(재생이 정한다). 직접 누른 건반은 눌림으로 보인다', () => {
    const shown = show(piece(), IDLE_PLAYBACK, 64);
    expect(shown.cursor).toEqual({ index: null, beat: null });
    expect(shown.pressedMidi).toBe(64);
    expect(shown.active).toBe(false);
  });
  test('3/4 곡이면 박자 글도 3/4', () => {
    const view = piece();
    const waltz: LessonView = { ...view, piece: { ...view.piece, meter: 3 } };
    expect(show(waltz, IDLE_PLAYBACK).beatText).toBe('3/4 · 빠르기 60');
  });
  test('손이 없는 차시(1차시)의 음 정보는 이름만', () => {
    expect(show(lessonViewOf('L01', undefined, null, true), IDLE_PLAYBACK).info).toBe('C4');
  });
  test('재생이 끝난 READY 의 프레임(구간 처음)이 와도 가만히 있는 모습이다', () => {
    const ended = playbackViewOf('READY', { ...IDLE_FRAME, eventIndex: 3, bar: 2, beat: 3, countInBeat: null }, IDLE_PLAYBACK);
    expect(show(piece(), ended).kind).toBe('idle');
    expect(show(piece(), ended).cursor.index).toBeNull();
  });
});

describe('restingPressOf: 가만히 있을 때 손이 취하는 누르는 모양 (5.7, N5-1)', () => {
  test('음 익히기 차시에서 재생하지 않을 때는 고른 음을 누른 모양이다(소리 없음)', () => {
    expect(restingPressOf(explore(0), show(explore(0), IDLE_PLAYBACK))).toBe(60);
    expect(restingPressOf(explore(2), show(explore(2), IDLE_PLAYBACK))).toBe(64);
    // 7차시: 고른 음이 높은 도여도 그대로 그 음(손 번호가 있는지는 손 그림이 정한다)
    const seven = lessonViewOf('L07', { noteIndex: 4 }, null, true);
    expect(restingPressOf(seven, show(seven, IDLE_PLAYBACK))).toBe(72);
  });

  test('예비박·재생·쉼·일시정지 중에는 없다 — 그때 손은 곡이 누르는 음을 따른다', () => {
    const view = explore(1);
    for (const playback of [
      play({ state: 'COUNT_IN', eventIndex: 0, countInBeat: 2 }),
      play(),
      play({ eventIndex: 1 }), // 쉼
      play({ state: 'PAUSED' }),
    ]) {
      expect(restingPressOf(view, show(view, playback))).toBeNull();
    }
  });

  test('음 익히기가 아닌 차시에는 가만히 있어도 없다(손은 준비 모양)', () => {
    for (const view of [piece(), rhythm(), shift(), lessonViewOf('L08', undefined, null, true)]) {
      expect(restingPressOf(view, show(view, IDLE_PLAYBACK))).toBeNull();
    }
  });
});

describe('예비박(COUNT_IN): 큰 자리는 박 수를 거꾸로 센 숫자', () => {
  test.each([[1, '4'], [2, '3'], [3, '2'], [4, '1']])('4/4 의 %s박째 → 큰 자리 %s', (countInBeat, digit) => {
    const shown = show(explore(), play({ state: 'COUNT_IN', countInBeat, eventIndex: 0 }));
    expect(shown).toMatchObject({
      kind: 'count', big: digit, info: COUNT_IN_INFO, dot: countInBeat - 1, beatText: `예비박 · ${countInBeat}박째`, active: true,
    });
  });
  test('눌린 건반은 없고(소리 나는 음 없음), 첫 사건에 커서가 선다', () => {
    const shown = show(piece(), play({ state: 'COUNT_IN', countInBeat: 2, eventIndex: 0 }));
    expect(shown.pressedMidi).toBeNull();
    expect(shown.cursor).toEqual({ index: 0, beat: 0 });
    expect(shown.nowMidi).toBe(piece().piece.events[0].midi);
  });
  test('3/4 곡은 3·2·1', () => {
    const view = piece();
    const waltz: LessonView = { ...view, piece: { ...view.piece, meter: 3 } };
    const digits = [1, 2, 3].map((countInBeat) => show(waltz, play({ state: 'COUNT_IN', countInBeat })).big);
    expect(digits).toEqual(['3', '2', '1']);
  });
  test('예비박 정보 줄은 짧다: 손 번호 없는 음의 긴 안내(좁은 배치에서 큰 글자를 줄이는 것)가 되지 않는다', () => {
    expect(COUNT_IN_INFO).not.toContain(NO_FINGER_TEXT);
    expect(show(piece(), play({ state: 'COUNT_IN', countInBeat: 1 })).info.length).toBeLessThanOrEqual(4);
  });
  test('예비박 숫자가 아직 정해지지 않았으면(countInBeat 없음) 처음 박으로 본다', () => {
    expect(show(piece(), play({ state: 'COUNT_IN', countInBeat: null })).big).toBe('4');
  });
});

describe('재생(PLAYING): 지금 사건의 음, 쉼이면 "쉼"', () => {
  test('음: 계이름·음 정보·눌린 건반·지금 음·커서·박 표시가 한 음을 가리킨다', () => {
    const view = piece();
    const events = view.piece.events;
    const index = events.findIndex((e) => e.kind === 'note' && e.midi === 64);
    expect(index).toBeGreaterThanOrEqual(0);
    const shown = show(view, play({ eventIndex: index, soundingMidi: [64], bar: 1, beat: 3 }));
    expect(shown).toMatchObject({
      kind: 'note', big: '미', info: 'E4 · 손 3', pressedMidi: 64, nowMidi: 64, position: 'c-position',
      cursor: { index, beat: 2 }, dot: 2, beatText: '1마디 · 3박째', active: true,
    });
  });
  test('음 지도: 소리 나는 음의 번호에 커서가 서고, 쉬는 박에는 꺼진다', () => {
    const view = explore(2); // 미
    expect(show(view, play({ eventIndex: 0, soundingMidi: [64] })).cursor.index).toBe(2);
    const rest = show(view, play({ eventIndex: 1, soundingMidi: [], beat: 3 }));
    expect(rest.cursor.index).toBeNull();
    expect(rest).toMatchObject({ kind: 'rest', big: REST_BIG, info: REST_INFO, pressedMidi: null, nowMidi: null });
  });
  test('쉼(곡): 큰 자리 "쉼", 건반 눌림 없음, 커서는 그 쉼표에 선다(앞 음에 머물지 않는다)', () => {
    const view = rhythm();
    const index = view.piece.events.findIndex((e) => e.kind === 'rest');
    expect(index).toBe(3);
    const shown = show(view, play({ eventIndex: index, soundingMidi: [], bar: 1, beat: 4 }));
    expect(shown).toMatchObject({ kind: 'rest', big: '쉼', info: '쉬는 박', pressedMidi: null, nowMidi: null, cursor: { index, beat: 3 } });
  });
  test('두 번째 마디: 박 번호는 곡의 처음부터 센다(마디 2 의 2박째 = 5)', () => {
    const view = piece();
    const shown = show(view, play({ eventIndex: 5, soundingMidi: [view.piece.events[5].midi ?? 0], bar: 2, beat: 2 }));
    expect(shown.cursor.beat).toBe(5);
    expect(shown.beatText).toBe('2마디 · 2박째');
    expect(shown.dot).toBe(1);
  });
  test('3/4 곡의 커서 박: 한 마디가 세 박이다(마디 2 의 1박째 = 3, 마디 3 의 2박째 = 7)', () => {
    const view = piece();
    const waltz: LessonView = { ...view, piece: { ...view.piece, meter: 3 } };
    expect(show(waltz, play({ eventIndex: 3, bar: 2, beat: 1, soundingMidi: [65] })).cursor.beat).toBe(3);
    expect(show(waltz, play({ eventIndex: 7, bar: 3, beat: 2, soundingMidi: [62] })).cursor.beat).toBe(7);
  });
  test('음 지도 커서는 엔진이 지금 소리 내는 음을 따라간다(화면이 고른 음이 아니라)', () => {
    const view = { ...explore(2), noteIndex: 0 }; // 곡은 미를 부는데 화면의 선택은 도로 남아 있는 어긋남
    expect(show(view, play({ eventIndex: 0, soundingMidi: [64] })).cursor.index).toBe(2);
  });
  test('소리 나는 음이 직접 누른 건반보다 먼저다. 쉬는 박에는 직접 누른 건반이 보인다', () => {
    const view = rhythm();
    expect(show(view, play({ soundingMidi: [60] }), 67).pressedMidi).toBe(60);
    const index = view.piece.events.findIndex((e) => e.kind === 'rest');
    expect(show(view, play({ eventIndex: index, soundingMidi: [] }), 67).pressedMidi).toBe(67);
  });
  test('음 정보의 손 번호는 곡이 가리키는 손자리를 따른다: 9차시 마지막 음(높은 도)은 이동한 파 자리에서 손 5', () => {
    const view = shift();
    const events = view.piece.events;
    const last = events.findIndex((e) => e.kind === 'note' && e.midi === 72);
    expect(last).toBeGreaterThanOrEqual(0);
    const after = show(view, play({ eventIndex: last, soundingMidi: [72], position: 'f-position', bar: 3, beat: 1 }));
    expect(after.info).toBe('C5 · 손 5');
    expect(after.position).toBe('f-position');
    // 이동 전의 도 자리에서는 같은 음에 번호가 없다: 지어내지 않는다(5.5)
    expect(noteInfo(72, 'c-position', true)).toContain(NO_FINGER_TEXT);
  });
  test('사건 번호가 곡 밖이면(-1) 가만히 있을 때의 모습에 박 표시만 재생 중으로 둔다', () => {
    const shown = show(piece(), play({ eventIndex: -1, bar: 3, beat: 1 }));
    expect(shown).toMatchObject({ kind: 'idle', active: true, beatText: '3마디 · 1박째' });
  });
});

describe('일시정지(PAUSED): 멈춘 자리를 그대로 두고 소리 나는 음은 없다', () => {
  test('음 위에서 멈춤: 그 음이 지금 음이고 눌림은 없다', () => {
    const view = piece();
    const shown = show(view, play({ state: 'PAUSED', eventIndex: 2, soundingMidi: [], bar: 1, beat: 3 }));
    expect(shown).toMatchObject({ kind: 'note', pressedMidi: null, cursor: { index: 2, beat: 2 }, dot: 2, beatText: '1마디 · 3박째', active: true });
    expect(shown.nowMidi).toBe(view.piece.events[2].midi);
  });
  test('쉼 위에서 멈춤: "쉼"', () => {
    const view = rhythm();
    const index = view.piece.events.findIndex((e) => e.kind === 'rest');
    expect(show(view, play({ state: 'PAUSED', eventIndex: index })).kind).toBe('rest');
  });
});

describe('playbackViewOf: 프레임에서 화면 값만 추린다', () => {
  const frame = (patch: Partial<PlaybackFrame> = {}): PlaybackFrame => ({ ...IDLE_FRAME, ...patch });

  test('tick·진행도만 달라진 프레임은 앞의 값을 그대로 돌려준다(같은 객체) — 카드가 tick 마다 다시 그려지지 않는다', () => {
    const first = playbackViewOf('PLAYING', frame({ tick: 100, eventIndex: 1, beat: 1, soundingMidi: [62] }), IDLE_PLAYBACK);
    const second = playbackViewOf('PLAYING', frame({ tick: 400, eventIndex: 1, beat: 1, soundingMidi: [62] }), first);
    expect(second).toBe(first);
  });
  test('음·박·상태·예비박 숫자·손자리가 바뀌면 새 값이다', () => {
    const base = playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [62] }), IDLE_PLAYBACK);
    const changes: Array<[string, PlaybackView]> = [
      ['사건', playbackViewOf('PLAYING', frame({ eventIndex: 2, beat: 1, soundingMidi: [62] }), base)],
      ['박', playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 2, soundingMidi: [62] }), base)],
      ['소리 나는 음', playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [64] }), base)],
      ['소리 끝', playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [] }), base)],
      ['상태', playbackViewOf('PAUSED', frame({ eventIndex: 1, beat: 1, soundingMidi: [62] }), base)],
      ['예비박 숫자', playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [62], countInBeat: 2 }), base)],
      ['손자리', playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [62], position: 'f-position' }), base)],
      ['마디', playbackViewOf('PLAYING', frame({ eventIndex: 1, bar: 2, beat: 1, soundingMidi: [62] }), base)],
    ];
    for (const [name, next] of changes) expect(next, name).not.toBe(base);
  });
  test('없던 소리가 막 생기거나 음이 하나 더 겹쳐도 새 값이다(다른 값이 그대로여도)', () => {
    const silent = playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [] }), IDLE_PLAYBACK);
    const started = playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [62] }), silent);
    expect(started).not.toBe(silent);
    expect(started.soundingMidi).toEqual([62]);
    const doubled = playbackViewOf('PLAYING', frame({ eventIndex: 1, beat: 1, soundingMidi: [62, 64] }), started);
    expect(doubled).not.toBe(started);
    expect(doubled.soundingMidi).toEqual([62, 64]);
  });
  test('프레임의 배열을 그대로 쥐지 않는다(엔진이 다음 프레임에서 바꿔도 화면 값은 그대로)', () => {
    const sounding = [60];
    const view = playbackViewOf('PLAYING', frame({ soundingMidi: sounding }), IDLE_PLAYBACK);
    sounding.push(62);
    expect(view.soundingMidi).toEqual([60]);
  });
});

describe('두 음 연결 차시(8차시): 손자리와 지금 음이 지금 쌍을 따른다 (5.7, N5-3)', () => {
  const pair = (pairId?: string): LessonView => lessonViewOf('L08', pairId === undefined ? undefined : { pairId }, null, true);
  test('가만히 있을 때: 쌍의 앞 음이 지금 음이고 손자리는 쌍의 것 — 솔 ↔ 라는 파 자리에서 솔이 손 2', () => {
    expect(show(pair('pair-ga'), IDLE_PLAYBACK)).toMatchObject({
      kind: 'idle', big: '솔', info: 'G4 · 손 2', pressedMidi: null, nowMidi: 67, position: 'f-position',
    });
    expect(show(pair(), IDLE_PLAYBACK)).toMatchObject({ big: '도', info: 'C4 · 손 1', nowMidi: 60, position: 'c-position' });
  });
  test('시 ↔ 높은 도: 파 자리에서 시는 손 4(번호 없는 음이 되지 않는다)', () => {
    expect(show(pair('pair-bc'), IDLE_PLAYBACK)).toMatchObject({ big: '시', info: 'B4 · 손 4', nowMidi: 71, position: 'f-position' });
  });
  test('손은 가만히 있을 때 준비 모양이다(소리 없이 누르는 모양은 음 익히기 차시만)', () => {
    expect(restingPressOf(pair('pair-ga'), show(pair('pair-ga'), IDLE_PLAYBACK))).toBeNull();
  });
  test('재생 중 둘째 음: 라는 파 자리에서 손 3, 커서는 곡의 둘째 박', () => {
    const view = pair('pair-ga');
    const shown = show(view, play({ eventIndex: 1, soundingMidi: [69], position: 'f-position', bar: 1, beat: 2 }));
    expect(shown).toMatchObject({ kind: 'note', big: '라', info: 'A4 · 손 3', pressedMidi: 69, nowMidi: 69, position: 'f-position', cursor: { index: 1, beat: 1 } });
  });
});

describe('숨 차시(3·4차시): 큰 자리는 숨 상태, 음 정보 자리는 "4박 중 2박째" (5.6·5.7, N5-2)', () => {
  test('가만히 있을 때: 큰 자리 "준비", 음 정보는 내쉬기·쉼이 몇 박씩인지, 눌림·지금 음은 쓰지 않는다', () => {
    const shown = show(breath(), IDLE_PLAYBACK);
    expect(shown).toMatchObject({ kind: 'idle', big: '준비', info: '내쉬기 2박 · 쉼 2박', active: false, dot: null, beatText: '4/4 · 빠르기 60' });
    expect(shown.cursor).toEqual({ index: null, beat: null });
    expect(show(breath('long4'), IDLE_PLAYBACK).info).toBe('내쉬기 4박 · 쉼 4박');
  });

  test('소리 나는 박: 큰 자리 "내쉬기", 음 정보 "4박 중 N박째" — 계이름·손 번호는 말하지 않는다', () => {
    const view = breath();
    for (const beat of [1, 2]) {
      const shown = show(view, play({ eventIndex: 0, bar: 1, beat, soundingMidi: [60] }));
      expect(shown).toMatchObject({ kind: 'note', big: '내쉬기', info: `4박 중 ${beat}박째`, dot: beat - 1, active: true });
      expect(shown.big).not.toMatch(/도|레|미/);
      expect(shown.info).not.toContain('손');
    }
  });

  test('쉬는 박: 큰 자리 "쉼"(준비와 다른 글자), 음 정보는 그대로 "4박 중 N박째"', () => {
    const shown = show(breath(), play({ eventIndex: 1, bar: 1, beat: 3 }));
    expect(shown).toMatchObject({ kind: 'rest', big: '쉼', info: '4박 중 3박째', dot: 2 });
    expect(shown.big).not.toBe(show(breath(), IDLE_PLAYBACK).big);
  });

  test('예비박은 다른 차시와 같다: 큰 자리 숫자 4·3·2·1, 음 정보 "예비박"', () => {
    for (const [countInBeat, digit] of [[1, '4'], [2, '3'], [3, '2'], [4, '1']] as const) {
      const shown = show(breath(), play({ state: 'COUNT_IN', eventIndex: 0, countInBeat }));
      expect(shown).toMatchObject({ kind: 'count', big: digit, info: COUNT_IN_INFO, dot: countInBeat - 1 });
    }
  });

  test('둘째 마디(네 박 연습의 쉬는 박): 마디 안의 박으로 센다 — 5박째가 아니라 "4박 중 1박째"', () => {
    const shown = show(breath('long4'), play({ eventIndex: 1, bar: 2, beat: 1 }));
    expect(shown).toMatchObject({ kind: 'rest', info: '4박 중 1박째', beatText: '2마디 · 1박째' });
    expect(shown.cursor).toEqual({ index: 1, beat: 4 });
  });

  test('커서(박 번호)는 곡의 처음부터 센다: 텅잉의 셋째 음은 2, 붙임줄의 둘째 음은 1', () => {
    expect(show(tongue(), play({ eventIndex: 2, bar: 1, beat: 3, soundingMidi: [60] })).cursor).toEqual({ index: 2, beat: 2 });
    expect(show(tongue('tie-demo'), play({ eventIndex: 1, bar: 1, beat: 2, soundingMidi: [67] })).cursor).toEqual({ index: 1, beat: 1 });
  });

  test('일시정지: 멈춘 박을 그대로 두고, 음 정보도 그 박이다', () => {
    const shown = show(tongue(), play({ state: 'PAUSED', eventIndex: 1, bar: 1, beat: 2 }));
    expect(shown).toMatchObject({ kind: 'note', big: '내쉬기', info: '4박 중 2박째', pressedMidi: null });
  });

  test('숨 차시가 아닌 곡 차시는 그대로다: 계이름과 음 정보(손 번호)', () => {
    const shown = show(piece(), play({ eventIndex: 2, bar: 1, beat: 3, soundingMidi: [64] }));
    expect(shown).toMatchObject({ big: '미', info: 'E4 · 손 3' });
  });

  test('글 만드는 함수: "N박 중 M박째" · "내쉬기 N박 · 쉼 M박"(쉼이 없으면 내쉬기만)', () => {
    expect(breathInfo(4, 2)).toBe('4박 중 2박째');
    expect(breathInfo(3, 3)).toBe('3박 중 3박째');
    // 연습 이름("두 박"·"네 박")은 소리 박 수 — 곡 전체의 박 수(4·8)가 아니다
    expect(breathIdleInfo(breath().piece)).toBe('내쉬기 2박 · 쉼 2박');
    expect(breathIdleInfo(breath('long4').piece)).toBe('내쉬기 4박 · 쉼 4박');
    expect(breathIdleInfo(tongue().piece)).toBe('내쉬기 4박');
    expect(breathIdleInfo(tongue('rest4').piece)).toBe('내쉬기 2박 · 쉼 2박');
    expect(breathIdleInfo(tongue('tie-demo').piece)).toBe('내쉬기 2박 · 쉼 2박');
  });
});
