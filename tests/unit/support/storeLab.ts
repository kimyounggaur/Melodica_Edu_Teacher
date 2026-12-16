// 저장소 단위 시험 도구. node 에는 localStorage 가 없어서 같은 모양의 메모리 저장소를 만들어 끼워 넣고,
// 저장소 모듈을 새로 불러온다(= 새로고침). 같은 MemoryStorage 를 다시 넘기면 "새로고침한 뒤"가 된다.
import { vi } from 'vitest';

export class MemoryStorage {
  private data = new Map<string, string>();
  /** 이 키를 쓰려 하면 저장 공간이 모자란 것처럼 실패한다 */
  failOn = new Set<string>();

  constructor(seed: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(seed)) this.data.set(key, value);
  }

  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.failOn.has(key)) throw new DOMException('저장 공간이 모자라요', 'QuotaExceededError');
    this.data.set(key, value);
  }
  /** 시험에서 저장된 모습을 보기 위한 것 */
  snapshot(): Record<string, string> {
    return Object.fromEntries(this.data);
  }
}

/** 1.x 가 저장하던 봉투 모양 (태그 v1.1.0 의 src/storage.ts 의 wrap) */
export const v1Envelope = (data: unknown, schemaVersion: number = 1): string =>
  JSON.stringify({ schemaVersion, appVersion: '1.0.0', contentVersion: '1.0.0', updatedAt: '2026-11-30T00:00:00.000Z', data });

/** 2.0 persist 형식 { state, version } */
export const v2Persisted = (state: unknown, version = 2): string => JSON.stringify({ state, version });

export type Lab = {
  storage: MemoryStorage;
  settings: typeof import('../../../src/state/settingsStore');
  session: typeof import('../../../src/state/sessionStore');
  observations: typeof import('../../../src/state/observationStore');
  lesson: typeof import('../../../src/state/lessonStore');
  backup: typeof import('../../../src/storage/backup');
};

/** 저장소 모듈을 새로 불러온다. storage 를 넘기면 그 안의 저장값을 읽는다(새로고침). */
export async function bootStores(storage: MemoryStorage = new MemoryStorage()): Promise<Lab> {
  vi.resetModules();
  vi.stubGlobal('localStorage', storage);
  const [settings, session, observations, lesson, backup] = await Promise.all([
    import('../../../src/state/settingsStore'),
    import('../../../src/state/sessionStore'),
    import('../../../src/state/observationStore'),
    import('../../../src/state/lessonStore'),
    import('../../../src/storage/backup'),
  ]);
  return { storage, settings, session, observations, lesson, backup };
}
