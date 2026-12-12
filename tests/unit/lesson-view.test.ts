// 수업 화면 값 시험 (설계서 5.4~5.6, N4-3): 세 카드가 함께 보는 값(lessonViewOf), 가리기 토글이 있는 차시(togglesOf),
// 음 정보 글(noteInfo), 큰 계이름과 글자 크기(bigNameOf·fitFont). 화면도 저장소도 모르는 순수 함수라 표로 시험한다.
import { describe, expect, test } from 'vitest';
import { content, lessonById, type LessonId } from '../../src/content';
import { bigNameOf, fitFont, lessonViewOf, noteInfo, NO_FINGER_TEXT, nowSubtitleOf, togglesOf } from '../../src/screens/lesson/lessonView';

const IDS = content.lessons.map((lesson) => lesson.id);
/** 설계서 7.2 표: 손 그림이 없는 차시(1차시 악기 친해지기, 숨 차시 3·4차시)와 숨 차시 */
const NO_HAND: LessonId[] = ['L01', 'L03', 'L04'];
const BREATH: LessonId[] = ['L03', 'L04'];

describe('가리기 토글이 있는 차시 (5.6)', () => {
  test('표의 전제: 손이 없는 차시와 숨 차시는 내용 자료와 같다', () => {
    for (const id of IDS) {
      expect(lessonById(id).display.hand, `${id}의 손 그림`).toBe(!NO_HAND.includes(id));
      expect(lessonById(id).kind === 'breath', `${id}는 숨 차시`).toBe(BREATH.includes(id));
    }
  });
  test.each(IDS.map((id) => [id]))('%s', (id) => {
    const breath = BREATH.includes(id);
    const hand = !NO_HAND.includes(id);
    // 1차시는 계이름 가리기만, 숨 차시는 셋 다 없고, 나머지는 셋 다 있다
    expect(togglesOf(lessonById(id))).toEqual({ names: !breath, fingers: hand && !breath, hand: hand && !breath });
  });
  test('1차시는 계이름만, 3·4차시는 없고, 5차시는 셋이다 (눈으로 본 표)', () => {
    expect(togglesOf(lessonById('L01'))).toEqual({ names: true, fingers: false, hand: false });
    expect(togglesOf(lessonById('L03'))).toEqual({ names: false, fingers: false, hand: false });
    expect(togglesOf(lessonById('L04'))).toEqual({ names: false, fingers: false, hand: false });
    expect(togglesOf(lessonById('L05'))).toEqual({ names: true, fingers: true, hand: true });
  });
});

describe('차시 화면 값 (lessonViewOf)', () => {
  test('고른 것이 없으면: 첫 음, 차시의 손자리, 기본 옥타브(C4~C5)', () => {
    const view = lessonViewOf('L05', undefined, null, true);
    expect(view).toMatchObject({ noteIndex: 0, nowMidi: 60, position: 'c-position', octave: 0, range: { low: 60, high: 72 }, handVisible: true, scoreKind: 'map' });
  });
  test('고른 음 번호가 지금 음이 된다 (5차시 도·레·미)', () => {
    expect(lessonViewOf('L05', { noteIndex: 1 }, null, true).nowMidi).toBe(62);
    expect(lessonViewOf('L05', { noteIndex: 2 }, null, true).nowMidi).toBe(64);
  });
  test('음 번호가 차시의 음 수를 넘거나 음수면 처음·끝 음으로 맞춘다', () => {
    expect(lessonViewOf('L05', { noteIndex: 63 }, null, true).noteIndex).toBe(2);
    expect(lessonViewOf('L05', { noteIndex: -4 }, null, true).noteIndex).toBe(0);
  });
  test('손자리: 7차시처럼 바꾸기를 허용한 차시만 고른 손자리를 따른다', () => {
    expect(lessonById('L07').controls).toContain('position');
    expect(lessonViewOf('L07', { position: 'c-position' }, null, true).position).toBe('c-position');
    expect(lessonViewOf('L07', undefined, null, true).position).toBe('f-position');
    expect(lessonById('L05').controls).not.toContain('position');
    expect(lessonViewOf('L05', { position: 'f-position' }, null, true).position).toBe('c-position');
  });
  test('옥타브와 범위: 옥타브가 범위를 정하고, 옮겨 간 곳이 있으면 그것이 이긴다', () => {
    expect(lessonViewOf('L05', { octave: -1 }, null, true).range).toEqual({ low: 48, high: 60 });
    expect(lessonViewOf('L05', { octave: 1 }, null, true).range).toEqual({ low: 72, high: 84 });
    const moved = lessonViewOf('L05', { octave: 1 }, 48, true);
    expect(moved.range).toEqual({ low: 48, high: 60 });
    expect(moved.octave).toBe(1); // 옮겨 가도 옥타브 설정은 그대로
  });
  test('고른 연습이 지금 연습이 된다: 고른 것이 없으면 첫 연습 (3차시 두 박·네 박, 8차시는 음 쌍)', () => {
    const ids = lessonById('L03').practice.map((item) => item.pieceId);
    expect(ids.length).toBeGreaterThan(1);
    expect(lessonViewOf('L03', undefined, null, true).piece.id).toBe(ids[0]);
    expect(lessonViewOf('L03', { pieceId: ids[1] }, null, true).piece.id).toBe(ids[1]);
    const pairs = lessonById('L08').practice.map((item) => item.pieceId);
    expect(pairs.length).toBeGreaterThan(1);
    expect(lessonViewOf('L08', { pairId: pairs[1] }, null, true).piece.id).toBe(pairs[1]);
    expect(lessonViewOf('L08', { pieceId: pairs[1] }, null, true).piece.id).toBe(pairs[0]); // 음 쌍 차시는 pairId 만 본다
  });
  test('손 그림이 보이는가: 손이 있는 차시이고 "손 그림 숨기기"가 꺼져 있을 때만', () => {
    expect(lessonViewOf('L05', undefined, null, true).handVisible).toBe(true);
    expect(lessonViewOf('L05', undefined, null, false).handVisible).toBe(false);
    expect(lessonViewOf('L01', undefined, null, true).handVisible).toBe(false); // 1차시는 손이 없다
  });
  test('악보 카드가 그리는 것: 음 익히기 차시는 음 지도, 그 밖은 지금 연습의 악보', () => {
    for (const id of IDS) {
      const view = lessonViewOf(id, undefined, null, true);
      expect(view.scoreKind, id).toBe(lessonById(id).kind === 'explore' ? 'map' : 'piece');
      expect(view.piece.meter, `${id} 박자`).toBeGreaterThan(0);
    }
  });
  test('모든 차시가 지금 음을 가진다 (차시의 음 중 하나)', () => {
    for (const id of IDS) {
      const view = lessonViewOf(id, undefined, null, true);
      expect(lessonById(id).notes, id).toContain(view.nowMidi);
    }
  });
});

describe('음 정보 (5.6의 3행)', () => {
  test.each([
    [60, 'c-position', true, 'C4 · 손 1'],
    [62, 'c-position', true, 'D4 · 손 2'],
    [64, 'c-position', true, 'E4 · 손 3'],
    [65, 'f-position', true, 'F4 · 손 1'],
    [72, 'f-position', true, 'C5 · 손 5'],
  ] as const)('MIDI %i · %s · 손 있음 → %s', (midi, position, withHand, text) => {
    expect(noteInfo(midi, position, withHand)).toBe(text);
  });
  test('손 번호가 없는 음은 가까운 손가락을 지어내지 않는다 (도 자리에서 높은 도)', () => {
    expect(noteInfo(72, 'c-position', true)).toBe(`C5 · ${NO_FINGER_TEXT}`);
    expect(NO_FINGER_TEXT).toBe('손가락은 곡에 맞게 정하기');
  });
  test('손을 보여 주지 않는 차시는 손 번호를 말하지 않고 음 이름만', () => {
    expect(noteInfo(60, 'c-position', false)).toBe('C4');
    expect(noteInfo(72, 'c-position', false)).toBe('C5');
  });
});

describe('큰 계이름 (5.6)', () => {
  test.each([
    [60, '도'],
    [62, '레'],
    [64, '미'],
    [65, '파'],
    [67, '솔'],
    [69, '라'],
    [71, '시'],
    [72, '높은 도'],
  ] as const)('MIDI %i → %s', (midi, name) => {
    expect(bigNameOf(midi)).toBe(name);
  });

  const NAMES = ['도', '레', '미', '파', '솔', '라', '시', '높은 도'];
  /** 화면은 min(기본 크기, 칸에 맞춘 크기)를 쓴다: 넓은 배치 132(칸 368), 좁은 배치 72(칸 260) */
  const shown = (name: string, base: number, available: number) => Math.min(base, fitFont(name, available));

  test('한 글자 이름은 기본 크기 그대로 쓴다 (넓은 배치 132 · 좁은 배치 72)', () => {
    for (const name of NAMES.slice(0, 7)) {
      expect(shown(name, 132, 368), name).toBe(132);
      expect(shown(name, 72, 260), name).toBe(72);
    }
  });
  test('"높은 도"는 넓은 배치에서만 줄고, 그래도 학생용 최소 30보다 훨씬 크다', () => {
    expect(shown('높은 도', 132, 368)).toBeLessThan(132);
    expect(shown('높은 도', 132, 368)).toBeGreaterThanOrEqual(100);
    expect(shown('높은 도', 72, 260)).toBe(72);
  });
  test('모든 이름이 두 배치 모두에서 학생용 최소(30) 이상이다', () => {
    for (const name of NAMES) {
      expect(shown(name, 132, 368), `${name} 넓은`).toBeGreaterThanOrEqual(30);
      expect(shown(name, 72, 260), `${name} 좁은`).toBeGreaterThanOrEqual(30);
    }
  });
  test('칸 폭에 맞춘 값(내가 정한 글자 폭 어림: 한글 1·띄어쓰기 0.28·그 밖 0.6, 칸의 96%)이 정확히 나온다', () => {
    // "높은 도" = 한글 3 + 띄어쓰기 → 3.28: 368×0.96÷3.28 = 107.7 → 내림 107, 260×0.96÷3.28 = 76.1 → 76
    expect(fitFont('높은 도', 368)).toBe(107);
    expect(fitFont('높은 도', 260)).toBe(76);
    // 한 글자: 368×0.96 = 353.28 → 353
    expect(fitFont('도', 368)).toBe(353);
    // 영어·숫자는 0.6: "C4" = 1.2 → 100×0.96÷1.2 = 80
    expect(fitFont('C4', 100)).toBe(80);
    // 내림이라서 칸을 넘지 않는다(올림이면 107.7 → 108 이 되어 칸 96%를 조금 넘는다)
    expect(fitFont('높은 도', 368) * 3.28).toBeLessThanOrEqual(368 * 0.96);
  });
  test('칸이 좁아질수록 글자는 같거나 작아진다', () => {
    expect(fitFont('높은 도', 200)).toBeLessThanOrEqual(fitFont('높은 도', 260));
    expect(fitFont('높은 도', 260)).toBeLessThanOrEqual(fitFont('높은 도', 368));
  });
});

describe('수행 지시: 연습마다 다르면 그 연습의 것, 아니면 차시의 것 (7.2, N5-2)', () => {
  // 기대값은 설계서 7.2 표의 문장을 손으로 옮겨 적었다
  const L03 = '가볍게 준비한 뒤 일정한 숨을 보내세요. 불편하면 멈추고 쉬어요.';
  const L04_TONGUE = '도 건반을 유지한 채 부드러운 혀의 움직임으로 네 번 시작해요.';
  test.each([
    ['L03', undefined, L03],
    ['L03', 'long2', L03],
    ['L03', 'long4', L03],
    ['L04', undefined, L04_TONGUE],
    ['L04', 'tongue4', L04_TONGUE],
    ['L04', 'rest4', '소리 둘, 쉼 둘. 쉬는 박에도 마음속으로 박을 세요.'],
    ['L04', 'long4', '한 음을 네 박 동안 고르게 불고 멈춰요.'],
    ['L04', 'tie-demo', '같은 높이의 붙임줄은 소리를 다시 시작하지 않고 이어요.'],
  ] as const)('%s · %s', (id, pieceId, text) => {
    expect(lessonViewOf(id, pieceId === undefined ? undefined : { pieceId }, null, true).instruction).toBe(text);
  });
  test('이 차시의 연습이 아닌 이름이 저장돼 있으면 첫 연습의 지시를 쓴다', () => {
    expect(lessonViewOf('L04', { pieceId: 'long2' }, null, true).instruction).toBe(L04_TONGUE);
  });
  test('연습이 없는 음 익히기 차시는 차시의 지시 그대로', () => {
    for (const id of ['L01', 'L02', 'L05', 'L06', 'L07'] as const) {
      expect(lessonViewOf(id, undefined, null, true).instruction, id).toBe(lessonById(id).instruction);
    }
  });
});

describe('두 음 연결 차시(8차시): 지금 쌍이 손자리·지금 음·이 차시의 음을 정한다 (5.7, N5-3)', () => {
  // 설계서 5.7: 7쌍, 앞 4쌍은 도 자리·뒤 3쌍은 파 자리. 두 음은 쌍 이름에서 손으로 옮겨 적었다
  const PAIRS = [
    ['pair-cd', [60, 62], 'c-position'],
    ['pair-de', [62, 64], 'c-position'],
    ['pair-ef', [64, 65], 'c-position'],
    ['pair-fg', [65, 67], 'c-position'],
    ['pair-ga', [67, 69], 'f-position'],
    ['pair-ab', [69, 71], 'f-position'],
    ['pair-bc', [71, 72], 'f-position'],
  ] as const;
  test.each(PAIRS)('%s: 이 차시의 음 %j · 손자리 %s · 지금 음은 앞 음', (pairId, notes, position) => {
    const view = lessonViewOf('L08', { pairId }, null, true);
    expect(view.piece.id).toBe(pairId);
    expect(view.notes).toEqual(notes);
    expect(view.position).toBe(position);
    expect(view.noteIndex).toBe(0);
    expect(view.nowMidi).toBe(notes[0]);
    expect(view.scoreKind).toBe('piece');
  });
  test('고르지 않았으면 처음 쌍(도 ↔ 레): 도 자리, 차시의 음과 같다', () => {
    const view = lessonViewOf('L08', undefined, null, true);
    expect(view).toMatchObject({ notes: [60, 62], position: 'c-position', nowMidi: 60 });
    expect(view.notes).toEqual(lessonById('L08').notes);
  });
  test('이 차시의 쌍이 아닌 이름이 저장돼 있으면 처음 쌍이다', () => {
    expect(lessonViewOf('L08', { pairId: '없는쌍' }, null, true)).toMatchObject({ notes: [60, 62], position: 'c-position' });
    expect(lessonViewOf('L08', { pairId: 'rhythm-a' }, null, true).piece.id).toBe('pair-cd');
  });
  test('8차시는 손자리 바꾸기가 없어서 저장돼 있던 손자리 값은 보지 않는다 — 손자리는 쌍이 정한다', () => {
    expect(lessonById('L08').controls).not.toContain('position');
    expect(lessonViewOf('L08', { pairId: 'pair-cd', position: 'f-position' }, null, true).position).toBe('c-position');
    expect(lessonViewOf('L08', { pairId: 'pair-ga', position: 'c-position' }, null, true).position).toBe('f-position');
  });
  test('손자리가 쌍을 따라 바뀌어도 쌍의 두 음은 그 손자리에서 모두 손 번호가 있다(음 정보)', () => {
    for (const [pairId, notes] of PAIRS) {
      const view = lessonViewOf('L08', { pairId }, null, true);
      for (const midi of notes) expect(noteInfo(midi, view.position, true), `${pairId} ${midi}`).not.toContain(NO_FINGER_TEXT);
    }
  });
  test('음 익히기·숨·그 밖의 차시는 이 차시의 음이 차시의 음 그대로다', () => {
    for (const id of IDS.filter((x) => lessonById(x).kind !== 'pairs')) {
      expect(lessonViewOf(id, undefined, null, true).notes, id).toEqual(lessonById(id).notes);
    }
  });
});

describe('지금 패널의 소제목 (5.6의 1행)', () => {
  test('숨 차시는 "지금 숨", 그 밖은 "지금 배우는 음"', () => {
    expect(nowSubtitleOf('breath')).toBe('지금 숨');
    for (const kind of ['explore', 'pairs', 'piece', 'review'] as const) expect(nowSubtitleOf(kind), kind).toBe('지금 배우는 음');
  });
});
