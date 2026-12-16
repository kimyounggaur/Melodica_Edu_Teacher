// 백업 파일 (설계서 7.5). 설정·수업 위치·관찰 기록을 한 파일로 내보내고 가져온다.
// 가져오기는 먼저 파일을 엄격하게 읽어 보고(parseBackup), 모르는 항목이나 틀린 값이 하나라도 있으면 아무것도 바꾸지 않는다.
// 화면(N7-3)은 parseBackup → 확인 질문(BACKUP_MESSAGES) → applyBackup 순서로 부른다.
import { content } from '../content';
import { useObservations } from '../state/observationStore';
import { useSession } from '../state/sessionStore';
import { useSettings, type Settings } from '../state/settingsStore';
import { pickSettings, readSettingsStrict } from './settingsShape';
import { isObj, readObservations, readSession, type ObservationData, type SessionData } from './shapes';
import { isV1SettingsStrict, settingsFromV1 } from './v1Import';
import { APP_VERSION } from './version';

export const BACKUP_FORMAT = 'melodica-class-backup';
/** 파일 크기 상한 (1.x 설정 파일과 같다) */
export const BACKUP_MAX_BYTES = 100 * 1024;

export const BACKUP_MESSAGES = {
  unsupported: '지원하지 않는 백업이에요. 지금 설정은 그대로예요.',
  tooBig: '백업 파일은 100KB 이하만 가져올 수 있어요. 지금 설정은 그대로예요.',
  saveFailed: '백업을 저장하지 못했어요. 지금 설정은 그대로예요.',
  /** 가져오기 전에 한 번 더 묻는 말 */
  confirm: '지금 설정·관찰 기록이 바뀝니다',
  /** 1.x 설정 파일은 설정만 바꾼다 */
  confirmV1: '지금 설정이 바뀝니다',
} as const;

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  schemaVersion: 2;
  appVersion: string;
  contentVersion: string;
  exportedAt: string;
  settings: Settings;
  session: SessionData;
  observations: ObservationData;
};

/** 멜로디카-클래스-백업-2026-12-11.json (기기의 날짜) */
export function backupFileName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `멜로디카-클래스-백업-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.json`;
}

/** 지금 세 저장소의 값으로 백업을 만든다 */
export function buildBackup(now: Date = new Date()): BackupFile {
  const { lessonId, perLesson } = useSession.getState();
  return {
    format: BACKUP_FORMAT,
    schemaVersion: 2,
    appVersion: APP_VERSION,
    contentVersion: content.version,
    exportedAt: now.toISOString(),
    settings: pickSettings(useSettings.getState()),
    session: { lessonId, perLesson },
    observations: { ...useObservations.getState().items },
  };
}

export const serializeBackup = (backup: BackupFile): string => JSON.stringify(backup, null, 2);

export type ParsedBackup =
  | { kind: 'v2'; settings: Settings; session: SessionData; observations: ObservationData }
  /** 1.x 설정 파일: 설정만 옮긴다(바꿀 항목만 담김) */
  | { kind: 'v1-settings'; settings: Partial<Settings> };
export type ParseResult = { ok: true; backup: ParsedBackup } | { ok: false; reason: 'too-big' | 'unsupported' };

const V2_KEYS = ['format', 'schemaVersion', 'appVersion', 'contentVersion', 'exportedAt', 'settings', 'session', 'observations'];
const V1_FILE_KEYS = ['schemaVersion', 'appVersion', 'contentVersion', 'updatedAt', 'data'];
const isVersionText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 32;
const isDateText = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));

function parseV2(file: Record<string, unknown>): ParsedBackup | null {
  // 항목이 빠짐없이 있고 모르는 항목이 없어야 한다
  if (Object.keys(file).length !== V2_KEYS.length || !V2_KEYS.every((k) => Object.hasOwn(file, k))) return null;
  if (file.schemaVersion !== 2 || !isVersionText(file.appVersion) || !isVersionText(file.contentVersion)) return null;
  if (!isDateText(file.exportedAt)) return null;
  const settings = readSettingsStrict(file.settings);
  const session = readSession(file.session, true);
  const observations = readObservations(file.observations, true);
  return settings && session && observations ? { kind: 'v2', settings, session, observations } : null;
}

/** 1.x 설정 파일은 { schemaVersion: 1, appVersion, contentVersion, updatedAt, data } 모양이다 */
function parseV1File(file: Record<string, unknown>): ParsedBackup | null {
  if (file.schemaVersion !== 1 || Object.keys(file).some((k) => !V1_FILE_KEYS.includes(k))) return null;
  if (!isV1SettingsStrict(file.data)) return null;
  return { kind: 'v1-settings', settings: settingsFromV1(file.data) };
}

/** 파일 내용을 읽어 본다. 아무것도 바꾸지 않는다. */
export function parseBackup(text: string): ParseResult {
  if (new TextEncoder().encode(text).length > BACKUP_MAX_BYTES) return { ok: false, reason: 'too-big' };
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'unsupported' };
  }
  if (!isObj(file)) return { ok: false, reason: 'unsupported' };
  // 1.x 파일 검사는 최상위 항목이 정해진 것뿐이어야 통과시키므로, 다른 format 이 적힌 파일은 거기서 거절된다
  const backup = file.format === BACKUP_FORMAT ? parseV2(file) : parseV1File(file);
  return backup ? { ok: true, backup } : { ok: false, reason: 'unsupported' };
}

/** 가져오기 전에 묻는 말 */
export const confirmMessage = (backup: ParsedBackup): string =>
  backup.kind === 'v2' ? BACKUP_MESSAGES.confirm : BACKUP_MESSAGES.confirmV1;

/**
 * 읽어 본 백업을 저장소에 적용한다. 2.0 백업은 세 저장소를 통째로 바꾸고, 1.x 설정 파일은 설정 중 있는 항목만 바꾼다.
 * 저장 공간 문제 등으로 중간에 실패하면 바꾸기 전 값으로 되돌리고 false 를 돌려준다.
 */
export function applyBackup(backup: ParsedBackup): boolean {
  const before = buildBackup();
  try {
    if (backup.kind === 'v1-settings') {
      useSettings.getState().update(backup.settings);
    } else {
      useSettings.setState(backup.settings);
      useSession.setState({ lessonId: backup.session.lessonId, perLesson: backup.session.perLesson });
      useObservations.setState({ items: backup.observations });
    }
    return true;
  } catch {
    // 저장이 막혀도 메모리 값은 먼저 바뀌므로, 저장소마다 따로 되돌려 하나가 실패해도 나머지는 되돌린다
    attempt(() => useSettings.setState(before.settings));
    attempt(() => useSession.setState({ lessonId: before.session.lessonId, perLesson: before.session.perLesson }));
    attempt(() => useObservations.setState({ items: before.observations }));
    return false;
  }
}

function attempt(fn: () => void): void {
  try {
    fn();
  } catch {
    // 되돌리기 저장이 또 실패해도 계속한다
  }
}
