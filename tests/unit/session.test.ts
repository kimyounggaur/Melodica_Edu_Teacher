// 수업 위치·관찰 기록 저장소 (설계서 3.6·7.4, N4-1): persist 버전 2, 첫 실행 때 1.x 값 옮기기, 1.x 키는 지우지 않음.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryStorage, bootStores, v1Envelope, v2Persisted, type Lab } from './support/storeLab';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const V1_SESSION = 'melodica.session.v1';
const V1_OBS = 'melodica.observations.v1';
const V2_SESSION = 'melodica.v2.session';
const V2_OBS = 'melodica.v2.observations';

/** 수업 위치 저장소의 값(함수 제외). toMatchObject 는 빈 객체와 비교하면 무엇이든 통과하므로 toEqual 로 정확히 비교한다 */
const sessionOf = (lab: Lab) => {
  const { lessonId, perLesson } = lab.session.useSession.getState();
  return { lessonId, perLesson };
};

describe('수업 위치 저장소', () => {
  test('처음에는 1차시이고 차시별 선택은 비어 있다. 저장 키는 melodica.v2.session', async () => {
    const { session } = await bootStores();
    expect(session.SESSION_KEY).toBe(V2_SESSION);
    expect(sessionOf({ session } as Lab)).toEqual({ lessonId: 'L01', perLesson: {} });
  });

  test('마지막 차시와 차시별 선택이 새로고침 뒤에도 그대로다', async () => {
    const lab = await bootStores();
    const { setLesson, setPerLesson } = lab.session.useSession.getState();
    setLesson('L07');
    setPerLesson('L07', { position: 'f-position', octave: 1 });
    setPerLesson('L10', { pieceId: 'rhythm-b', range: 'second' });
    setPerLesson('L03', { noteIndex: 2 });
    setPerLesson('L08', { pairId: 'pair-do-re' });

    const saved = JSON.parse(lab.storage.getItem(V2_SESSION) ?? 'null') as { version: number; state: Record<string, unknown> };
    expect(saved.version).toBe(2);
    expect(Object.keys(saved.state).sort()).toEqual(['lessonId', 'perLesson']); // 동작 함수는 저장하지 않는다

    const reloaded = await bootStores(lab.storage);
    expect(reloaded.session.useSession.getState()).toMatchObject({
      lessonId: 'L07',
      perLesson: {
        L07: { position: 'f-position', octave: 1 },
        L10: { pieceId: 'rhythm-b', range: 'second' },
        L03: { noteIndex: 2 },
        L08: { pairId: 'pair-do-re' },
      },
    });
  });

  test('setPerLesson: 있는 항목은 합치고, undefined 는 지우고, 모양이 틀린 값은 무시한다', async () => {
    const { session } = await bootStores();
    const s = () => session.useSession.getState();
    s().setPerLesson('L10', { pieceId: 'rhythm-a', range: 'first' });
    s().setPerLesson('L10', { octave: -1 });
    expect(s().perLesson.L10).toEqual({ pieceId: 'rhythm-a', range: 'first', octave: -1 });

    s().setPerLesson('L10', { range: undefined }); // 지움
    expect(s().perLesson.L10).toEqual({ pieceId: 'rhythm-a', octave: -1 });

    // 틀린 값은 저장하지 않고, 이미 있는 값도 그대로 둔다
    s().setPerLesson('L10', { octave: 2 as never, pieceId: '악보 하나' as never, noteIndex: -1, range: 'third' as never });
    expect(s().perLesson.L10).toEqual({ pieceId: 'rhythm-a', octave: -1 });

    // 다른 차시는 건드리지 않는다
    s().setPerLesson('L11', { pieceId: 'rhythm-c' });
    expect(s().perLesson.L10).toEqual({ pieceId: 'rhythm-a', octave: -1 });
    expect(s().perLesson.L11).toEqual({ pieceId: 'rhythm-c' });
  });

  test('선택 음 번호(noteIndex)는 0~63 의 정수만 받는다', async () => {
    const { session } = await bootStores();
    const s = () => session.useSession.getState();
    for (const ok of [0, 1, 63]) {
      s().setPerLesson('L03', { noteIndex: ok });
      expect(s().perLesson.L03?.noteIndex, String(ok)).toBe(ok);
    }
    for (const bad of [-1, 64, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '2']) {
      s().setPerLesson('L03', { noteIndex: bad as number });
      expect(s().perLesson.L03?.noteIndex, String(bad)).toBe(63); // 앞의 값 그대로
    }
  });

  test('옥타브(−1·0·1)·구간(전체·1마디·2마디)·손자리는 정해진 값만 받는다', async () => {
    const { session } = await bootStores();
    const s = () => session.useSession.getState();
    for (const octave of [-1, 0, 1] as const) {
      s().setPerLesson('L07', { octave });
      expect(s().perLesson.L07?.octave).toBe(octave);
    }
    for (const range of ['all', 'first', 'second'] as const) {
      s().setPerLesson('L10', { range });
      expect(s().perLesson.L10?.range).toBe(range);
    }
    for (const position of ['c-position', 'f-position'] as const) {
      s().setPerLesson('L07', { position });
      expect(s().perLesson.L07?.position).toBe(position);
    }
    s().setPerLesson('L07', { octave: -2 as never, position: 'g-position' as never });
    s().setPerLesson('L10', { range: '' as never });
    expect(s().perLesson.L07).toEqual({ octave: 1, position: 'f-position' });
    expect(s().perLesson.L10).toEqual({ range: 'second' });
  });

  test('reset() 은 1차시와 빈 선택으로 되돌리고 저장도 되돌린다', async () => {
    const lab = await bootStores();
    lab.session.useSession.getState().setLesson('L09');
    lab.session.useSession.getState().setPerLesson('L09', { position: 'f-position' });
    lab.session.useSession.getState().reset();
    const reloaded = await bootStores(lab.storage);
    expect(sessionOf(reloaded)).toEqual({ lessonId: 'L01', perLesson: {} });
  });
});

describe('수업 위치: 1.x 옮기기', () => {
  test('1.x 의 { lessonId, position } 을 옮기고, 손자리는 그 차시의 것으로 둔다. 1.x 키는 그대로', async () => {
    const storage = new MemoryStorage({ [V1_SESSION]: v1Envelope({ lessonId: 'L07', position: 'f-position' }) });
    const v1Text = storage.getItem(V1_SESSION);
    const lab = await bootStores(storage);
    expect(lab.session.useSession.getState()).toMatchObject({ lessonId: 'L07', perLesson: { L07: { position: 'f-position' } } });
    expect(storage.getItem(V1_SESSION)).toBe(v1Text);

    // 이어서 쓰고 다시 열어도 1.x 키는 그대로이고, 2.0 값이 이긴다
    lab.session.useSession.getState().setLesson('L02');
    const reloaded = await bootStores(storage);
    expect(reloaded.session.useSession.getState().lessonId).toBe('L02');
    expect(storage.getItem(V1_SESSION)).toBe(v1Text);
  });

  test('손자리가 없거나 틀리면 차시만 옮긴다', async () => {
    for (const data of [{ lessonId: 'L12' }, { lessonId: 'L12', position: 'g-position' }, { lessonId: 'L12', position: 5 }]) {
      const lab = await bootStores(new MemoryStorage({ [V1_SESSION]: v1Envelope(data) }));
      expect(sessionOf(lab), JSON.stringify(data)).toEqual({ lessonId: 'L12', perLesson: {} });
    }
  });

  test('readV1 이 손자리를 직접 걸러 낸다 — 모르는 값은 null', async () => {
    const { readV1 } = await import('../../src/storage/v1Import');
    const read = (data: unknown) => readV1(new MemoryStorage({ [V1_SESSION]: v1Envelope(data) })).session;
    expect(read({ lessonId: 'L05', position: 'c-position' })).toEqual({ lessonId: 'L05', position: 'c-position' });
    expect(read({ lessonId: 'L05', position: 'f-position' })).toEqual({ lessonId: 'L05', position: 'f-position' });
    for (const position of ['g-position', '', 5, null, {}, ['c-position']]) {
      expect(read({ lessonId: 'L05', position }), JSON.stringify(position)).toEqual({ lessonId: 'L05', position: null });
    }
    expect(read({ lessonId: 'L05' })).toEqual({ lessonId: 'L05', position: null });
    expect(read({ lessonId: 'L13', position: 'c-position' })).toBeNull();
  });

  test.each([
    ['JSON 이 깨졌다', '{oops'],
    ['다른 schemaVersion', v1Envelope({ lessonId: 'L05' }, 2)],
    ['없는 차시 L13', v1Envelope({ lessonId: 'L13', position: 'f-position' })],
    ['없는 차시 L00', v1Envelope({ lessonId: 'L00' })],
    ['차시가 문자열이 아니다', v1Envelope({ lessonId: 5 })],
    ['차시가 없다', v1Envelope({ position: 'f-position' })],
    ['data 가 객체가 아니다', v1Envelope('L05')],
  ])('깨진 1.x 값은 무시한다 — %s', async (_name, raw) => {
    const lab = await bootStores(new MemoryStorage({ [V1_SESSION]: raw }));
    expect(sessionOf(lab)).toEqual({ lessonId: 'L01', perLesson: {} });
  });
});

describe('수업 위치: 2.0 저장값', () => {
  test('모양이 틀린 항목만 버리고 나머지는 살린다', async () => {
    const state = {
      lessonId: 'L99', // 없는 차시 → 1차시
      perLesson: {
        L05: { octave: 7, pieceId: 'a b', noteIndex: 3, extra: 1 }, // 맞는 것만: noteIndex
        L13: { octave: 1 }, // 없는 차시
        L06: '문자열',
        L10: { pieceId: 'rhythm-a', range: 'second' },
      },
      unknownTop: true,
    };
    const lab = await bootStores(new MemoryStorage({ [V2_SESSION]: v2Persisted(state) }));
    expect(lab.session.useSession.getState()).toMatchObject({
      lessonId: 'L01',
      perLesson: { L05: { noteIndex: 3 }, L10: { pieceId: 'rhythm-a', range: 'second' } },
    });
    expect(Object.keys(lab.session.useSession.getState().perLesson).sort()).toEqual(['L05', 'L10']);
  });

  test('__proto__·constructor 같은 이름이 저장값을 통해 객체를 오염시키지 않는다', async () => {
    const raw = '{"state":{"lessonId":"L03","perLesson":{"__proto__":{"polluted":true},"constructor":{"octave":1},'
      + '"L04":{"__proto__":{"polluted":true},"constructor":1,"toString":2,"range":"all"}}},"version":2}';
    const lab = await bootStores(new MemoryStorage({ [V2_SESSION]: raw }));
    const s = lab.session.useSession.getState();
    expect(s.lessonId).toBe('L03');
    expect(s.perLesson).toEqual({ L04: { range: 'all' } });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.hasOwn(s.perLesson.L04 ?? {}, 'constructor')).toBe(false);
  });

  test('2.0 저장값이 있으면 1.x 값을 다시 옮기지 않는다', async () => {
    const storage = new MemoryStorage({
      [V1_SESSION]: v1Envelope({ lessonId: 'L07', position: 'f-position' }),
      [V2_SESSION]: v2Persisted({ lessonId: 'L03', perLesson: {} }),
    });
    const lab = await bootStores(storage);
    expect(sessionOf(lab)).toEqual({ lessonId: 'L03', perLesson: {} });
  });
});

describe('관찰 기록 저장소', () => {
  test('처음에는 비어 있고 저장 키는 melodica.v2.observations. 키는 "차시:항목" 모양', async () => {
    const { observations } = await bootStores();
    expect(observations.OBSERVATIONS_KEY).toBe(V2_OBS);
    expect(observations.useObservations.getState().items).toEqual({});
    expect(observations.observationKey('L05', '음 위치')).toBe('L05:음 위치');
    expect([...observations.OBSERVATION_VALUES]).toEqual(['미확인', '혼자 가능', '힌트로 가능', '다시 연습']);
  });

  test('기록한 단계가 새로고침 뒤에도 그대로다', async () => {
    const lab = await bootStores();
    const { set } = lab.observations.useObservations.getState();
    set('L05:음 위치', '혼자 가능');
    set('L05:손 번호', '힌트로 가능');
    set('L05:음 위치', '다시 연습'); // 같은 키는 바뀐다
    const reloaded = await bootStores(lab.storage);
    expect(reloaded.observations.useObservations.getState().items).toEqual({ 'L05:음 위치': '다시 연습', 'L05:손 번호': '힌트로 가능' });
    const saved = JSON.parse(lab.storage.getItem(V2_OBS) ?? 'null') as { version: number; state: Record<string, unknown> };
    expect(saved.version).toBe(2);
    expect(Object.keys(saved.state)).toEqual(['items']);
  });

  test('키나 값의 모양이 틀리면 기록하지 않는다', async () => {
    const { observations } = await bootStores();
    const { set } = observations.useObservations.getState();
    set('L13:음 위치', '혼자 가능'); // 없는 차시
    set('음 위치', '혼자 가능'); // 차시가 없다
    set('L05:', '혼자 가능'); // 항목 이름이 없다
    set(`L05:${'가'.repeat(41)}`, '혼자 가능'); // 항목 이름이 너무 길다
    set('L05:줄\n바꿈', '혼자 가능'); // 제어 문자
    set('L05:탭\t문자', '혼자 가능'); // 제어 문자
    set('L05:음 위치', '잘함' as never); // 없는 단계
    expect(observations.useObservations.getState().items).toEqual({});
    set('L05:음 위치', '미확인'); // '미확인'도 하나의 값이다
    expect(observations.useObservations.getState().items).toEqual({ 'L05:음 위치': '미확인' });
  });

  test('clear() 는 모두 지우고 저장도 비운다', async () => {
    const lab = await bootStores();
    lab.observations.useObservations.getState().set('L02:손 번호', '혼자 가능');
    lab.observations.useObservations.getState().clear();
    const reloaded = await bootStores(lab.storage);
    expect(reloaded.observations.useObservations.getState().items).toEqual({});
  });

  test('1.x 관찰을 옮기고 형식이 틀린 항목은 버린다. 1.x 키는 그대로', async () => {
    const data = {
      'L05:음 위치': '혼자 가능',
      'L05:박 세기': '다시 연습',
      'L12:발표': '힌트로 가능',
      'XX:abc': '미확인', // 키 모양이 틀림
      'L13:없는 차시': '미확인',
      'L03:단계 이름 틀림': '잘함',
      'L02:숫자': 5,
      'L04:빈 값': null,
    };
    const storage = new MemoryStorage({ [V1_OBS]: v1Envelope(data) });
    const v1Text = storage.getItem(V1_OBS);
    const lab = await bootStores(storage);
    expect(lab.observations.useObservations.getState().items).toEqual({
      'L05:음 위치': '혼자 가능', 'L05:박 세기': '다시 연습', 'L12:발표': '힌트로 가능',
    });
    expect(storage.getItem(V1_OBS)).toBe(v1Text);
  });

  test.each([
    ['JSON 이 깨졌다', '[[['],
    ['다른 schemaVersion', v1Envelope({ 'L05:음 위치': '혼자 가능' }, 2)],
    ['data 가 배열이다', v1Envelope(['L05:음 위치'])],
    ['data 가 문자열이다', v1Envelope('혼자 가능')],
  ])('깨진 1.x 값은 무시한다 — %s', async (_name, raw) => {
    const lab = await bootStores(new MemoryStorage({ [V1_OBS]: raw }));
    expect(lab.observations.useObservations.getState().items).toEqual({});
  });

  test('2.0 저장값이 있으면 1.x 값을 다시 옮기지 않고, 2.0 안의 틀린 항목은 버린다', async () => {
    const storage = new MemoryStorage({
      [V1_OBS]: v1Envelope({ 'L05:음 위치': '혼자 가능' }),
      [V2_OBS]: v2Persisted({ items: { 'L06:손 번호': '다시 연습', 'L06:틀림': '모름', 'constructor': '미확인' } }),
    });
    const lab = await bootStores(storage);
    expect(lab.observations.useObservations.getState().items).toEqual({ 'L06:손 번호': '다시 연습' });
  });
});
