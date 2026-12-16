// 재생 표시 표본 모으기 (설계서 6.8, N4-4). 브라우저 안에서 화면이 한 번 갱신될 때마다 "지금 화면이 무엇을 가리키는지"를
// 한 장씩 적어 두고(requestAnimationFrame), 시험이 나중에 한꺼번에 읽는다. 앱 밖의 시험 도구이고, 앱 화면의 타이머가 아니다.
// 한 장은 한 순간의 DOM 이다: 커서·건반·손·큰 계이름·박 표시가 서로 다른 순간을 보이면 이 표본이 그것을 잡는다.
import type { Page } from '@playwright/test';

export type Snap = {
  /** 예비박 숫자 글(예비박이 아니면 null) */
  count: string | null;
  /** 큰 계이름 글과 종류(idle·note·rest) */
  big: string | null;
  bigKind: string | null;
  info: string | null;
  /** 눌린 건반(data-state=pressed)과 지금 음 건반(now)의 MIDI */
  pressed: number[];
  now: number[];
  /** 악보 커서: 종류(note·rest), 곡의 사건 번호(음 지도는 음 번호), 그 음의 MIDI */
  cursor: { kind: string; index: number; midi: number | null } | null;
  /** 지금인 이름 칸의 번호들 */
  nameCells: number[];
  /** 누르는 손가락(손끝 번호표의 data-active) */
  finger: number | null;
  /** 켜진 박 점의 번호(0부터) */
  dots: number[];
  beatText: string | null;
  /** 숨·박 판(3·4차시)의 지금 칸: 예비박 칸(ready) 또는 곡의 박 칸(piece)의 번호(0부터). 판이 없거나 가만히 있으면 null */
  board: { part: 'ready' | 'piece'; index: number } | null;
};

type SamplerWindow = Window & { __snaps?: Snap[]; __sampling?: boolean };

/** 표본 모으기를 시작한다 */
export async function startSampling(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as SamplerWindow;
    w.__snaps = [];
    w.__sampling = true;
    const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() ?? null;
    const midiOf = (el: Element) => Number((el.getAttribute('data-testid') ?? '').replace('key-', ''));
    let last = '';
    const read = (): Snap => {
      const big = document.querySelector('[data-testid="now-note"]');
      const cursorEl = document.querySelector('[data-testid="staff-cursor"]');
      const index = cursorEl ? Number(cursorEl.getAttribute('data-index')) : -1;
      const currentNote = document.querySelector('[data-testid^="staff-note-"][data-current="true"]');
      const badge = document.querySelector('[data-testid^="finger-badge-"][data-active="true"]');
      const dotEls = [...document.querySelectorAll('[data-testid="beat-dots"] > span')];
      const boardReady = document.querySelector('[data-testid^="board-ready-"][data-current="true"]');
      const boardPiece = document.querySelector('[data-testid^="board-cell-"][data-current="true"]');
      const indexOf = (el: Element, prefix: string) => Number((el.getAttribute('data-testid') ?? '').replace(prefix, ''));
      return {
        count: text('count-in'),
        big: big?.textContent?.trim() ?? null,
        bigKind: big?.getAttribute('data-kind') ?? null,
        info: text('now-info'),
        pressed: [...document.querySelectorAll('[data-testid^="key-"][data-state="pressed"]')].map(midiOf),
        now: [...document.querySelectorAll('[data-testid^="key-"][data-state="now"]')].map(midiOf),
        cursor: cursorEl
          ? {
              kind: cursorEl.getAttribute('data-kind') ?? '',
              index,
              midi: currentNote ? Number(currentNote.getAttribute('data-midi')) : null,
            }
          : null,
        nameCells: [...document.querySelectorAll('[data-testid^="name-cell-"][data-current="true"]')].map((el) =>
          Number((el.getAttribute('data-testid') ?? '').replace('name-cell-', '')),
        ),
        finger: badge ? Number((badge.getAttribute('data-testid') ?? '').replace('finger-badge-', '')) : null,
        dots: dotEls.flatMap((el, i) => (el.getAttribute('data-on') === 'true' ? [i] : [])),
        beatText: text('beat-text'),
        board: boardReady
          ? { part: 'ready', index: indexOf(boardReady, 'board-ready-') }
          : boardPiece
            ? { part: 'piece', index: indexOf(boardPiece, 'board-cell-') }
            : null,
      };
    };
    const tick = () => {
      if (!w.__sampling) return;
      const snap = read();
      const key = JSON.stringify(snap);
      if (key !== last) {
        last = key;
        w.__snaps?.push(snap);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** 표본 모으기를 멈추지 않고 지금까지 모은 것을 읽는다(재생이 어디까지 왔는지 기다릴 때) */
export async function peekSampling(page: Page): Promise<Snap[]> {
  return page.evaluate(() => (window as SamplerWindow).__snaps ?? []);
}

/** 표본 모으기를 끝내고 모은 것을 돌려받는다(앞뒤로 같은 표본이 이어지면 한 장으로 합쳐져 있다) */
export async function stopSampling(page: Page): Promise<Snap[]> {
  return page.evaluate(() => {
    const w = window as SamplerWindow;
    w.__sampling = false;
    return w.__snaps ?? [];
  });
}

/** 계이름: 큰 계이름·이름 칸이 쓰는 말 (설계서 5.6, 도·레·미…, C5 는 "높은 도") */
export const SOLFEGE: Record<number, string> = { 60: '도', 62: '레', 64: '미', 65: '파', 67: '솔', 69: '라', 71: '시', 72: '높은 도' };
