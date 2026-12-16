// 백업 파일 (설계서 7.5, N4-1): 내보내기 → 가져오기가 같고, 틀린 파일은 아무것도 바꾸지 않고, 1.x 설정 파일도 읽는다.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MemoryStorage, bootStores, type Lab } from './support/storeLab';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 세 저장소에 서로 다른 값을 채운다 */
function fill(lab: Lab): void {
  lab.settings.useSettings.getState().update({
    soundOn: false, volume: 0.4, beatVolume: 0.8, countIn: false, followGuide: false, metronome: false, latencyMs: 120,
    bpm: 85, repeat: true, showNames: false, showFingers: false, showHand: false, contrast: 'high', motion: 'full', edgeInset: 3,
    fullscreenOnStart: false, keyHints: true, ctrlLowOctave: true, instrumentLow: 55, instrumentHigh: 84,
  });
  lab.session.useSession.getState().setLesson('L08');
  lab.session.useSession.getState().setPerLesson('L08', { pairId: 'pair-do-re', position: 'f-position', octave: 1 });
  lab.session.useSession.getState().setPerLesson('L10', { pieceId: 'rhythm-b', range: 'first', noteIndex: 1 });
  lab.observations.useObservations.getState().set('L05:음 위치', '혼자 가능');
  lab.observations.useObservations.getState().set('L08:손 번호', '다시 연습');
}

type Snapshot = { settings: unknown; lessonId: string; perLesson: unknown; items: unknown };
function snapshot(lab: Lab): Snapshot {
  const session = lab.session.useSession.getState();
  return {
    settings: lab.backup.buildBackup().settings,
    lessonId: session.lessonId,
    perLesson: session.perLesson,
    items: lab.observations.useObservations.getState().items,
  };
}

const NOW = new Date(2026, 11, 11, 9, 30, 0); // 2026-12-11 (기기의 날짜)

describe('백업 내보내기', () => {
  test('파일 이름은 멜로디카-클래스-백업-날짜.json', async () => {
    const { backup } = await bootStores();
    expect(backup.backupFileName(NOW)).toBe('멜로디카-클래스-백업-2026-12-11.json');
    expect(backup.backupFileName(new Date(2027, 0, 5))).toBe('멜로디카-클래스-백업-2027-01-05.json');
  });

  test('설계서 7.5의 모양: format · schemaVersion 2 · 판 · 시각 · 설정 · 수업 위치 · 관찰', async () => {
    const lab = await bootStores();
    fill(lab);
    const file = JSON.parse(lab.backup.serializeBackup(lab.backup.buildBackup(NOW))) as Record<string, unknown>;
    expect(Object.keys(file)).toEqual(['format', 'schemaVersion', 'appVersion', 'contentVersion', 'exportedAt', 'settings', 'session', 'observations']);
    expect(file).toMatchObject({ format: 'melodica-class-backup', schemaVersion: 2, appVersion: '2.0.0', contentVersion: '2.0.0' });
    expect(file.exportedAt).toBe(NOW.toISOString());
    expect(Object.keys(file.settings as object).sort()).toEqual(Object.keys(lab.settings.DEFAULT_SETTINGS).sort());
    expect(file.session).toEqual({
      lessonId: 'L08',
      perLesson: { L08: { pairId: 'pair-do-re', position: 'f-position', octave: 1 }, L10: { pieceId: 'rhythm-b', range: 'first', noteIndex: 1 } },
    });
    expect(file.observations).toEqual({ 'L05:음 위치': '혼자 가능', 'L08:손 번호': '다시 연습' });
  });

  test('내보낸 설정 값은 저장소의 값과 같다 — 처음 상태에서도, 바꾼 뒤에도', async () => {
    const lab = await bootStores();
    const stored = () => {
      const { update: _update, reset: _reset, ...state } = lab.settings.useSettings.getState();
      return state;
    };
    const exported = () => (JSON.parse(lab.backup.serializeBackup(lab.backup.buildBackup(NOW))) as { settings: unknown }).settings;
    expect(exported()).toEqual(lab.settings.DEFAULT_SETTINGS);
    lab.settings.useSettings.getState().update({ bpm: 85, volume: 0.3, contrast: 'high', instrumentLow: 60, instrumentHigh: 72 });
    expect(exported()).toEqual(stored());
    expect(exported()).toMatchObject({ bpm: 85, volume: 0.3, contrast: 'high', instrumentLow: 60, instrumentHigh: 72 });
  });

  test('파일은 100KB 안에 들어가고, 내보내는 일은 저장소 값을 바꾸지 않는다', async () => {
    const lab = await bootStores();
    fill(lab);
    const before = snapshot(lab);
    const text = lab.backup.serializeBackup(lab.backup.buildBackup(NOW));
    expect(new TextEncoder().encode(text).length).toBeLessThan(lab.backup.BACKUP_MAX_BYTES / 10);
    expect(snapshot(lab)).toEqual(before);
  });
});

describe('백업 내보내기 → 가져오기', () => {
  test('가져오면 세 저장소가 내보낸 때와 같다 (저장소를 바꿔 놓은 뒤에도, 새로고침한 뒤에도)', async () => {
    const lab = await bootStores();
    fill(lab);
    const expected = snapshot(lab);
    const text = lab.backup.serializeBackup(lab.backup.buildBackup(NOW));

    lab.settings.useSettings.getState().reset();
    lab.session.useSession.getState().reset();
    lab.observations.useObservations.getState().clear();
    expect(snapshot(lab)).not.toEqual(expected);

    const parsed = lab.backup.parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.kind).toBe('v2');
    expect(lab.backup.applyBackup(parsed.backup)).toBe(true);
    expect(snapshot(lab)).toEqual(expected);

    const reloaded = await bootStores(lab.storage); // 저장까지 되었다
    expect(snapshot(reloaded)).toEqual(expected);
  });

  test('다른 기기처럼 빈 저장소에 가져와도 같다', async () => {
    const source = await bootStores();
    fill(source);
    const expected = snapshot(source);
    const text = source.backup.serializeBackup(source.backup.buildBackup(NOW));

    const target = await bootStores(new MemoryStorage());
    const parsed = target.backup.parseBackup(text);
    expect(parsed.ok && target.backup.applyBackup(parsed.backup)).toBe(true);
    expect(snapshot(target)).toEqual(expected);
  });

  test('2.0 백업은 세 저장소를 통째로 바꾼다: 가져오기 전에만 있던 차시별 선택·관찰은 사라진다', async () => {
    const source = await bootStores();
    source.session.useSession.getState().setPerLesson('L10', { pieceId: 'rhythm-a' });
    const text = source.backup.serializeBackup(source.backup.buildBackup(NOW));

    const target = await bootStores();
    target.session.useSession.getState().setPerLesson('L03', { noteIndex: 4 });
    target.observations.useObservations.getState().set('L02:손 번호', '혼자 가능');
    const parsed = target.backup.parseBackup(text);
    expect(parsed.ok && target.backup.applyBackup(parsed.backup)).toBe(true);
    expect(target.session.useSession.getState().perLesson).toEqual({ L10: { pieceId: 'rhythm-a' } });
    expect(target.observations.useObservations.getState().items).toEqual({});
  });

  test('가져오기 전에 묻는 말은 설계서의 문장이다 (1.x 설정 파일은 설정만 바뀐다고 말한다)', async () => {
    const lab = await bootStores();
    const v2 = lab.backup.parseBackup(lab.backup.serializeBackup(lab.backup.buildBackup(NOW)));
    const v1 = lab.backup.parseBackup(JSON.stringify({ schemaVersion: 1, data: { bpm: 80 } }));
    expect(v2.ok && lab.backup.confirmMessage(v2.backup)).toBe('지금 설정·관찰 기록이 바뀝니다');
    expect(v1.ok && lab.backup.confirmMessage(v1.backup)).toBe('지금 설정이 바뀝니다');
  });
});

describe('경계값은 받아들인다', () => {
  type Json = Record<string, unknown>;
  /** 올바른 백업에서 설정·수업 위치·관찰을 고쳐 가져와 본다 */
  async function importWith(edit: (file: { settings: Json; session: Json; observations: Json }) => void) {
    const lab = await bootStores();
    const file = JSON.parse(lab.backup.serializeBackup(lab.backup.buildBackup(NOW))) as { settings: Json; session: Json; observations: Json };
    edit(file);
    const parsed = lab.backup.parseBackup(JSON.stringify(file));
    expect(parsed.ok, JSON.stringify(file.settings)).toBe(true);
    if (parsed.ok) expect(lab.backup.applyBackup(parsed.backup)).toBe(true);
    return lab;
  }

  test.each([
    [{ bpm: 40, volume: 0, beatVolume: 0, latencyMs: 0, edgeInset: 0, instrumentLow: 0, instrumentHigh: 0 }],
    [{ bpm: 120, volume: 0.6, beatVolume: 1, latencyMs: 300, edgeInset: 5, instrumentLow: 0, instrumentHigh: 127 }],
    [{ bpm: 65, volume: 0.25, beatVolume: 0.5, latencyMs: 12.5, edgeInset: 3, instrumentLow: 127, instrumentHigh: 127 }],
  ])('설정의 가장자리 값 %j', async (patch) => {
    const lab = await importWith((f) => Object.assign(f.settings, patch));
    expect(lab.settings.useSettings.getState()).toMatchObject(patch);
  });

  test('수업 위치와 관찰의 가장자리 값', async () => {
    const lab = await importWith((f) => {
      f.session = {
        lessonId: 'L12',
        perLesson: {
          L01: {},
          L03: { noteIndex: 0 },
          L12: { noteIndex: 63, octave: -1, range: 'all', position: 'c-position', pieceId: 'a', pairId: 'x'.repeat(40) },
          L10: { octave: 0, range: 'first', position: 'f-position' },
          L11: { octave: 1, range: 'second' },
        },
      };
      f.observations = { 'L01:가': '미확인', 'L12:음 위치': '다시 연습', [`L06:${'가'.repeat(40)}`]: '힌트로 가능' };
    });
    expect(lab.session.useSession.getState().lessonId).toBe('L12');
    expect(lab.session.useSession.getState().perLesson.L12).toEqual({
      noteIndex: 63, octave: -1, range: 'all', position: 'c-position', pieceId: 'a', pairId: 'x'.repeat(40),
    });
    expect(Object.keys(lab.observations.useObservations.getState().items)).toHaveLength(3);
  });

  test('악기 음역이 둘 다 없거나(null) 둘 다 있는 것은 모두 받아들인다', async () => {
    const none = await importWith((f) => Object.assign(f.settings, { instrumentLow: null, instrumentHigh: null }));
    expect(none.settings.useSettings.getState()).toMatchObject({ instrumentLow: null, instrumentHigh: null });
    const both = await importWith((f) => Object.assign(f.settings, { instrumentLow: 60, instrumentHigh: 60 }));
    expect(both.settings.useSettings.getState()).toMatchObject({ instrumentLow: 60, instrumentHigh: 60 });
  });
});

describe('틀린 백업은 아무것도 바꾸지 않는다', () => {
  type Json = Record<string, unknown>;
  type FileJson = Json & { settings: Json; session: Json; observations: Json };

  /** 올바른 백업 하나를 만들어 고쳐 쓴다 */
  async function fixture() {
    const lab = await bootStores();
    const good = JSON.parse(lab.backup.serializeBackup(lab.backup.buildBackup(NOW))) as FileJson;
    return { lab, good };
  }

  type Mutation = [name: string, edit: (file: FileJson) => unknown];
  const mutations: Mutation[] = [
    ['다른 format', (f) => ({ ...f, format: 'other-backup' })],
    ['format 이 없다', (f) => { const { format: _f, ...rest } = f; return rest; }],
    ['schemaVersion 3', (f) => ({ ...f, schemaVersion: 3 })],
    ['schemaVersion 이 문자열', (f) => ({ ...f, schemaVersion: '2' })],
    ['모르는 최상위 항목', (f) => ({ ...f, extra: 1 })],
    ['항목이 빠짐 (observations)', (f) => { const { observations: _o, ...rest } = f; return rest; }],
    ['항목이 빠짐 (session)', (f) => { const { session: _s, ...rest } = f; return rest; }],
    ['appVersion 이 비어 있다', (f) => ({ ...f, appVersion: '' })],
    ['contentVersion 이 숫자', (f) => ({ ...f, contentVersion: 2 })],
    ['exportedAt 이 날짜가 아니다', (f) => ({ ...f, exportedAt: '어제' })],
    ['모르는 설정 항목', (f) => ({ ...f, settings: { ...f.settings, theme: 'dark' } })],
    ['설정 항목이 빠짐', (f) => { const { bpm: _b, ...rest } = f.settings; return { ...f, settings: rest }; }],
    ['bpm 이 5 단위가 아니다', (f) => ({ ...f, settings: { ...f.settings, bpm: 47 } })],
    ['bpm 범위 밖', (f) => ({ ...f, settings: { ...f.settings, bpm: 125 } })],
    ['bpm 이 40 보다 작다', (f) => ({ ...f, settings: { ...f.settings, bpm: 35 } })],
    ['bpm 이 숫자가 아니다', (f) => ({ ...f, settings: { ...f.settings, bpm: '60' } })],
    ['volume 이 0.6 을 넘는다', (f) => ({ ...f, settings: { ...f.settings, volume: 0.7 } })],
    ['volume 이 0 보다 작다', (f) => ({ ...f, settings: { ...f.settings, volume: -0.1 } })],
    ['beatVolume 이 1 을 넘는다', (f) => ({ ...f, settings: { ...f.settings, beatVolume: 1.5 } })],
    ['beatVolume 이 0 보다 작다', (f) => ({ ...f, settings: { ...f.settings, beatVolume: -0.1 } })],
    ['latencyMs 가 300 을 넘는다', (f) => ({ ...f, settings: { ...f.settings, latencyMs: 301 } })],
    ['latencyMs 가 0 보다 작다', (f) => ({ ...f, settings: { ...f.settings, latencyMs: -1 } })],
    ['latencyMs 가 숫자가 아니다', (f) => ({ ...f, settings: { ...f.settings, latencyMs: Number.NaN } })],
    ['contrast 가 모르는 값', (f) => ({ ...f, settings: { ...f.settings, contrast: 'dark' } })],
    ['motion 이 모르는 값', (f) => ({ ...f, settings: { ...f.settings, motion: 'off' } })],
    ['edgeInset 이 0·3·5 가 아니다', (f) => ({ ...f, settings: { ...f.settings, edgeInset: 4 } })],
    ['soundOn 이 참·거짓이 아니다', (f) => ({ ...f, settings: { ...f.settings, soundOn: 'true' } })],
    ['악기 음역이 한쪽만 있다', (f) => ({ ...f, settings: { ...f.settings, instrumentLow: 60, instrumentHigh: null } })],
    ['악기 낮은 음이 더 높다', (f) => ({ ...f, settings: { ...f.settings, instrumentLow: 80, instrumentHigh: 60 } })],
    ['악기 음이 MIDI 범위 밖', (f) => ({ ...f, settings: { ...f.settings, instrumentLow: 60, instrumentHigh: 200 } })],
    ['악기 낮은 음이 MIDI 범위 밖', (f) => ({ ...f, settings: { ...f.settings, instrumentLow: -1, instrumentHigh: 60 } })],
    ['악기 음이 정수가 아니다', (f) => ({ ...f, settings: { ...f.settings, instrumentLow: 60.5, instrumentHigh: 70 } })],
    ['settings 가 배열', (f) => ({ ...f, settings: [] })],
    ['session 의 마지막 차시가 없는 차시', (f) => ({ ...f, session: { ...f.session, lessonId: 'L13' } })],
    ['session 에 모르는 항목', (f) => ({ ...f, session: { ...f.session, extra: 1 } })],
    ['session 의 차시별 선택이 없는 차시', (f) => ({ ...f, session: { ...f.session, perLesson: { L00: {} } } })],
    ['session 의 차시별 선택에 모르는 항목', (f) => ({ ...f, session: { ...f.session, perLesson: { L05: { speed: 3 } } } })],
    ['session 의 옥타브가 범위 밖', (f) => ({ ...f, session: { ...f.session, perLesson: { L05: { octave: 2 } } } })],
    ['session 의 옥타브가 -1 보다 작다', (f) => ({ ...f, session: { ...f.session, perLesson: { L05: { octave: -2 } } } })],
    ['session 의 선택 음 번호가 63 을 넘는다', (f) => ({ ...f, session: { ...f.session, perLesson: { L03: { noteIndex: 64 } } } })],
    ['session 의 선택 음 번호가 음수', (f) => ({ ...f, session: { ...f.session, perLesson: { L03: { noteIndex: -1 } } } })],
    ['session 의 선택 음 번호가 정수가 아니다', (f) => ({ ...f, session: { ...f.session, perLesson: { L03: { noteIndex: 1.5 } } } })],
    ['session 의 손자리가 모르는 값', (f) => ({ ...f, session: { ...f.session, perLesson: { L07: { position: 'g-position' } } } })],
    ['session 의 차시가 L00', (f) => ({ ...f, session: { ...f.session, lessonId: 'L00' } })],
    ['session 의 perLesson 이 없다', (f) => ({ ...f, session: { lessonId: 'L02' } })],
    ['session 의 lessonId 가 없다', (f) => ({ ...f, session: { perLesson: {} } })],
    ['session 의 구간이 모르는 값', (f) => ({ ...f, session: { ...f.session, perLesson: { L10: { range: 'all-bars' } } } })],
    ['session 의 연습 이름에 공백', (f) => ({ ...f, session: { ...f.session, perLesson: { L10: { pieceId: 'rhythm a' } } } })],
    ['session 의 연습 이름이 41 글자', (f) => ({ ...f, session: { ...f.session, perLesson: { L10: { pieceId: 'x'.repeat(41) } } } })],
    ['session 의 음 쌍 이름이 비어 있다', (f) => ({ ...f, session: { ...f.session, perLesson: { L08: { pairId: '' } } } })],
    ['session 의 연습 이름이 문자열이 아니다', (f) => ({ ...f, session: { ...f.session, perLesson: { L10: { pieceId: 7 } } } })],
    ['session 의 차시별 선택이 객체가 아니다', (f) => ({ ...f, session: { ...f.session, perLesson: { L10: 'rhythm-a' } } })],
    ['observations 의 키가 틀리다', (f) => ({ ...f, observations: { '음 위치': '혼자 가능' } })],
    ['observations 의 값이 모르는 단계', (f) => ({ ...f, observations: { 'L05:음 위치': '잘함' } })],
    ['observations 가 배열', (f) => ({ ...f, observations: [] })],
    ['observations 의 차시가 L13', (f) => ({ ...f, observations: { 'L13:음 위치': '혼자 가능' } })],
    ['observations 의 항목 이름이 41 글자', (f) => ({ ...f, observations: { [`L05:${'가'.repeat(41)}`]: '혼자 가능' } })],
    ['observations 의 항목 이름이 없다', (f) => ({ ...f, observations: { 'L05:': '혼자 가능' } })],
  ];

  test.each(mutations)('파일에 문제가 있으면 거절한다 — %s', async (_name, edit) => {
    const { lab, good } = await fixture();
    fill(lab);
    const before = snapshot(lab);
    const result = lab.backup.parseBackup(JSON.stringify(edit(good)));
    expect(result).toEqual({ ok: false, reason: 'unsupported' });
    expect(snapshot(lab)).toEqual(before); // 읽어 보는 것만으로는 아무것도 바뀌지 않는다
  });

  test.each([
    ['JSON 이 아니다', '이것은 백업이 아니에요'],
    ['비어 있다', ''],
    ['JSON 이 중간에 끊겼다', '{"format":"melodica-class-backup","schemaVersion":2'],
    ['배열', '[]'],
    ['null', 'null'],
    ['숫자', '7'],
    ['문자열', '"백업"'],
  ])('파일이 백업 모양이 아니다 — %s', async (_name, text) => {
    const { backup } = await bootStores();
    expect(backup.parseBackup(text)).toEqual({ ok: false, reason: 'unsupported' });
  });

  test('100KB 를 넘는 파일은 읽지 않고 거절한다', async () => {
    const { lab, good } = await fixture();
    const big = JSON.stringify({ ...good, padding: 'x'.repeat(lab.backup.BACKUP_MAX_BYTES) });
    expect(lab.backup.parseBackup(big)).toEqual({ ok: false, reason: 'too-big' });
    // 바이트로 센다: 한글은 글자당 3바이트이므로 글자 수로는 100KB 아래여도 거절한다
    const korean = JSON.stringify({ ...good, padding: '가'.repeat(Math.ceil(lab.backup.BACKUP_MAX_BYTES / 3)) });
    expect(korean.length).toBeLessThan(lab.backup.BACKUP_MAX_BYTES);
    expect(lab.backup.parseBackup(korean)).toEqual({ ok: false, reason: 'too-big' });
  });

  test('경계: 정확히 100KB(102400바이트)는 읽고, 1바이트라도 넘으면 거절한다', async () => {
    const { lab, good } = await fixture();
    const text = JSON.stringify(good);
    const bytes = new TextEncoder().encode(text).length;
    expect(lab.backup.BACKUP_MAX_BYTES).toBe(100 * 1024); // 설계서 7.5: 100KB 이하(1.x와 같음)
    // JSON 은 끝의 공백을 무시하므로 공백으로 크기만 맞춘다
    const exactly = text + ' '.repeat(100 * 1024 - bytes);
    expect(new TextEncoder().encode(exactly).length).toBe(100 * 1024);
    expect(lab.backup.parseBackup(exactly).ok).toBe(true);
    expect(lab.backup.parseBackup(exactly + ' ')).toEqual({ ok: false, reason: 'too-big' });
  });

  test('다른 format 이 적힌 파일은 1.x 설정 파일 모양이어도 거절한다', async () => {
    const { backup } = await bootStores();
    const v1Like = { schemaVersion: 1, appVersion: '1.0.0', contentVersion: '1.0.0', updatedAt: '2026-11-30T00:00:00.000Z', data: { bpm: 60 } };
    expect(backup.parseBackup(JSON.stringify(v1Like)).ok).toBe(true); // 대조: format 이 없으면 받아들인다
    for (const format of ['melodica-settings', 'melodica-class-backup-v3', '', 7, null]) {
      expect(backup.parseBackup(JSON.stringify({ ...v1Like, format })), String(format)).toEqual({ ok: false, reason: 'unsupported' });
    }
  });

  test('거절할 때 쓰는 문장은 설계서의 문장이다', async () => {
    const { backup } = await bootStores();
    expect(backup.BACKUP_MESSAGES.unsupported).toBe('지원하지 않는 백업이에요. 지금 설정은 그대로예요.');
  });

  test('저장 공간이 모자라 중간에 실패하면 바꾸기 전 값으로 되돌리고 false 를 돌려준다', async () => {
    const target = await bootStores();
    fill(target);
    const before = snapshot(target);

    const source = await bootStores();
    source.settings.useSettings.getState().update({ bpm: 120, contrast: 'high' });
    source.session.useSession.getState().setLesson('L02');
    source.observations.useObservations.getState().set('L02:손 번호', '혼자 가능');
    const text = source.backup.serializeBackup(source.backup.buildBackup(NOW));

    const parsed = target.backup.parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    target.storage.failOn.add('melodica.v2.observations'); // 세 번째 저장에서 실패
    expect(target.backup.applyBackup(parsed.backup)).toBe(false);
    target.storage.failOn.clear();
    expect(snapshot(target)).toEqual(before);
    const reloaded = await bootStores(target.storage);
    expect(snapshot(reloaded)).toEqual(before);
  });
});

describe('1.x 설정 파일 가져오기', () => {
  /** 1.x 가 내려받던 melodica-settings.json 의 모양 (태그 v1.1.0 의 src/storage.ts 의 exportSettings) */
  const v1File = (data: unknown, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ schemaVersion: 1, appVersion: '1.0.0', contentVersion: '1.0.0', updatedAt: '2026-11-30T00:00:00.000Z', data, ...extra }, null, 2);
  const V1_DATA = {
    bpm: 80, volume: 0.9, showNames: false, showFingers: true, showHand: false,
    reducedMotion: true, ctrlEnabled: true, instrumentLow: 60, instrumentHigh: 84,
  };

  test('설정만 옮긴다: 있는 항목만 바꾸고, 수업 위치·관찰·나머지 설정은 그대로', async () => {
    const lab = await bootStores();
    fill(lab);
    const before = snapshot(lab);
    const parsed = lab.backup.parseBackup(v1File(V1_DATA));
    expect(parsed).toEqual({
      ok: true,
      backup: {
        kind: 'v1-settings',
        settings: { bpm: 80, volume: 0.6, showNames: false, showFingers: true, showHand: false, motion: 'reduce', ctrlLowOctave: true, instrumentLow: 60, instrumentHigh: 84 },
      },
    });
    if (!parsed.ok) return;
    expect(lab.backup.applyBackup(parsed.backup)).toBe(true);
    const after = snapshot(lab);
    expect(after.settings).toEqual({
      ...(before.settings as object), bpm: 80, volume: 0.6, showNames: false, showFingers: true, showHand: false,
      motion: 'reduce', ctrlLowOctave: true, instrumentLow: 60, instrumentHigh: 84,
    });
    expect(after.lessonId).toBe(before.lessonId);
    expect(after.perLesson).toEqual(before.perLesson);
    expect(after.items).toEqual(before.items);
    const reloaded = await bootStores(lab.storage);
    expect(snapshot(reloaded)).toEqual(after);
  });

  test('봉투 없이 { schemaVersion, data } 만 있어도 읽는다 (설계서 7.5의 표기)', async () => {
    const { backup } = await bootStores();
    expect(backup.parseBackup(JSON.stringify({ schemaVersion: 1, data: { bpm: 70 } }))).toEqual({
      ok: true, backup: { kind: 'v1-settings', settings: { bpm: 70 } },
    });
  });

  test('1.x 가 빼 둔 항목이 있어도(일부만 담겨도) 읽는다', async () => {
    const { backup } = await bootStores();
    expect(backup.parseBackup(v1File({}))).toEqual({ ok: true, backup: { kind: 'v1-settings', settings: {} } });
    expect(backup.parseBackup(v1File({ instrumentLow: null, instrumentHigh: null }))).toEqual({
      ok: true, backup: { kind: 'v1-settings', settings: {} },
    });
  });

  test.each([
    ['모르는 설정 항목', { ...V1_DATA, soundOn: true }],
    ['bpm 이 5 단위가 아니다', { ...V1_DATA, bpm: 47 }],
    ['volume 이 1 을 넘는다', { ...V1_DATA, volume: 1.2 }],
    ['showNames 가 참·거짓이 아니다', { ...V1_DATA, showNames: 'yes' }],
    ['reducedMotion 이 숫자', { ...V1_DATA, reducedMotion: 1 }],
    ['악기 음역이 한쪽만 있다', { ...V1_DATA, instrumentHigh: null }],
    ['악기 낮은 음이 더 높다', { ...V1_DATA, instrumentLow: 90, instrumentHigh: 60 }],
    ['악기 음이 정수가 아니다', { ...V1_DATA, instrumentLow: 60.5 }],
    ['data 가 배열', [V1_DATA]],
    ['data 가 문자열', '설정'],
    ['data 가 null', null],
  ])('틀린 값이 있으면 아무것도 바꾸지 않는다 — %s', async (_name, data) => {
    const lab = await bootStores();
    fill(lab);
    const before = snapshot(lab);
    expect(lab.backup.parseBackup(v1File(data))).toEqual({ ok: false, reason: 'unsupported' });
    expect(snapshot(lab)).toEqual(before);
  });

  test.each([
    ['schemaVersion 2 인데 format 이 없다', { schemaVersion: 2, data: { bpm: 70 } }],
    ['schemaVersion 이 문자열', { schemaVersion: '1', data: { bpm: 70 } }],
    ['모르는 최상위 항목', { schemaVersion: 1, data: { bpm: 70 }, backup: true }],
    ['data 가 없다', { schemaVersion: 1 }],
    ['format 이 있는데 다른 이름', { format: 'melodica-settings', schemaVersion: 1, data: { bpm: 70 } }],
  ])('1.x 설정 파일의 봉투가 틀리다 — %s', async (_name, file) => {
    const { backup } = await bootStores();
    expect(backup.parseBackup(JSON.stringify(file))).toEqual({ ok: false, reason: 'unsupported' });
  });
});
