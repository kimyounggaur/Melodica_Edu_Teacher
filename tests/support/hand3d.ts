// 3D 건반 시험들이 함께 쓰는 도구 (3D 손 모션 설계서 12장, H2-0-1).
// 그래픽 장치가 없는 컴퓨터(자동 검사)는 3D 한 장을 그리는 데 1~2초가 걸린다. 그래서
//  · 움직임만 보는 시험은 그리기 명령을 비우고 돈다(skipDrawing): 자세 계산·루프·번호표 놓기는 그대로 돌고, 1초에 60장으로 볼 수 있다.
//  · 화소를 보는 시험은 손이 멈춘 뒤(untilStill) 한 장만 찍는다.
import { expect, type Page } from '@playwright/test';
import { openLesson } from './screens';
import type { LessonId } from './screenNames';

/** 흰건반 한 칸의 폭(mm). 화면의 px 를 mm 로 바꿀 때 쓴다 (stageLayout 의 KEY 와 같다) */
const KEY_MM = 21.5;
/** 번호표 가운데에서 손끝까지의 화면 거리(mm): 손끝에서 건반 안쪽으로 17.2mm 들어간 곳에 놓고(scene3d 의 BADGE_LIFT) 115도에서 내려다본다 */
const BADGE_TO_TIP_MM = 17.2 * Math.sin((115 * Math.PI) / 180);

/** 화면이 한 번 갱신된 순간의 손끝 번호표 자리. 번호표는 손끝과 같은 거리를 두고 함께 움직인다 */
export type TipSample = {
  /** 시각(ms) */
  at: number;
  /** 눌려 있는 건반(data-state=pressed). 없으면 null */
  pressed: number | null;
  /** 번호표 다섯 개의 화면 자리(mm). 손이 안 보이면 null */
  tips: ([number, number] | null)[];
};

type LabWindow = Window & { __openFrames?: Set<number>; __tips?: TipSample[]; __tipTimer?: number };

/** 그리기 명령을 비운다. 페이지를 열기 전에 부른다 */
export async function skipDrawing(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements'] as const) {
      WebGL2RenderingContext.prototype[name] = () => undefined;
    }
  });
}

/** 차시를 열고 3D 가 다 뜰 때까지 기다린다(그동안은 2D 건반이 보인다) */
export async function open3D(page: Page, id: LessonId = 'L06'): Promise<void> {
  // 예약된 장(requestAnimationFrame)을 세어 둔다: 하나도 없으면 3D 루프가 멈춘 것이다
  await page.addInitScript(() => {
    const w = window as LabWindow;
    const open = new Set<number>();
    const request = w.requestAnimationFrame.bind(w);
    const cancel = w.cancelAnimationFrame.bind(w);
    w.__openFrames = open;
    w.requestAnimationFrame = (callback) => {
      const id = request((now) => {
        open.delete(id);
        callback(now);
      });
      open.add(id);
      return id;
    };
    w.cancelAnimationFrame = (id) => {
      open.delete(id);
      cancel(id);
    };
  });
  await openLesson(page, id);
  await expect(page.getByTestId('hand3d')).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(page.getByTestId('finger-badge-1')).toBeVisible();
}

/** 손과 건반이 목표에 닿아 3D 루프가 멈출 때까지 기다린다 */
export async function untilStill(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as LabWindow).__openFrames?.size === 0, undefined, { polling: 100, timeout: 30_000 });
}

/** 손끝 번호표 가운데의 화면 자리(px, 무대를 줄이기 전 크기) */
export const badgeOf = (page: Page, finger: number): Promise<{ x: number; y: number }> =>
  page.getByTestId(`finger-badge-${finger}`).evaluate((el) => ({ x: parseFloat((el as HTMLElement).style.left), y: parseFloat((el as HTMLElement).style.top) }));

/**
 * 화면이 갱신될 때마다 손끝 번호표 다섯 개의 자리를 적기 시작한다. 이미 적고 있으면 처음부터 다시 적는다.
 * 화면을 연달아 캡처하면 소리가 늦어져 재생이 멈추므로(설계서 12장) 페이지 안에서 읽는다.
 */
export async function startTips(page: Page): Promise<void> {
  await page.evaluate((keyMm) => {
    const w = window as LabWindow;
    const samples: TipSample[] = [];
    if (w.__tipTimer !== undefined) cancelAnimationFrame(w.__tipTimer);
    w.__tips = samples;
    const read = () => {
      const whites = [...document.querySelectorAll<HTMLElement>('[data-testid="hand3d"] [data-key]')];
      const mm = keyMm / (parseFloat(whites[1].style.left) - parseFloat(whites[0].style.left)); // 흰건반이 먼저 놓인다
      const down = document.querySelector<HTMLElement>('[data-key][data-state="pressed"]');
      samples.push({
        at: performance.now(),
        pressed: down ? Number(down.dataset.midi) : null,
        tips: [1, 2, 3, 4, 5].map((finger) => {
          const badge = document.querySelector<HTMLElement>(`[data-testid="finger-badge-${finger}"]`);
          return badge && badge.style.display !== 'none' ? [parseFloat(badge.style.left) * mm, parseFloat(badge.style.top) * mm] : null;
        }),
      });
      w.__tipTimer = requestAnimationFrame(read);
    };
    read();
  }, KEY_MM);
}

/** 지금까지 적은 손끝 자리 */
export const readTips = (page: Page): Promise<TipSample[]> => page.evaluate(() => (window as LabWindow).__tips ?? []);

const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** 1/60초 사이에 손끝이 가장 많이 움직인 거리(mm)와 그 손가락. 한 장이 1/60초보다 길었으면 그만큼 나눈다 */
export function largestStep(samples: readonly TipSample[]): { mm: number; finger: number; at: number } {
  let most = { mm: 0, finger: 0, at: 0 };
  for (let i = 1; i < samples.length; i++) {
    const frames = Math.max(1, ((samples[i].at - samples[i - 1].at) * 60) / 1000);
    samples[i].tips.forEach((tip, f) => {
      const before = samples[i - 1].tips[f];
      const mm = tip && before ? distance(tip, before) / frames : 0;
      if (mm > most.mm) most = { mm, finger: f + 1, at: samples[i].at };
    });
  }
  return most;
}

/** 건반이 눌리기 바로 전 `ms` 동안 그 손가락의 손끝이 움직인 거리(mm). 표본에서 처음 눌린 건반을 본다 */
export function leadBeforePress(samples: readonly TipSample[], finger: number, ms: number): number {
  const start = samples.findIndex(({ pressed }, i) => pressed !== null && i > 0 && samples[i - 1].pressed === null);
  if (start < 0) throw new Error('건반이 눌린 순간이 표본에 없습니다');
  const tips = samples.slice(0, start).filter(({ at }) => at >= samples[start].at - ms).map(({ tips: all }) => all[finger - 1]);
  const seen = tips.filter((tip) => tip !== null);
  return Math.max(0, ...seen.map((tip) => distance(tip, seen[0])));
}

/**
 * 누르는 손끝 바로 앞의 건반이 같은 건반의 먼 쪽보다 얼마나 어두운지: 0이면 같고 0.12면 12% 어둡다 (V1).
 * 가까운 자리는 손끝에서 3.2~4.5mm, 먼 자리는 18~24mm 떨어진 곳이고 폭은 6mm 다. 번호표와 계이름은 숨기고 한 장만 찍는다.
 * 손 2~4는 윤곽이 손끝에서 3mm 안쪽이라 맞지만, 엄지와 새끼는 윤곽이 더 멀리 나와 살이 섞이므로 재지 않는다.
 * 살은 건반보다 어두워서 섞이면 잘못 통과한다. 눌린 건반(노랑)보다 푸른 기가 많으면 살이 섞인 것으로 보고 멈춘다.
 */
export async function shadeUnderTip(page: Page, finger: 2 | 3 | 4): Promise<number> {
  await page.addStyleTag({ content: '.h3-badge, .h3-name { visibility: hidden !important }' });
  const png = (await page.getByTestId('hand3d').screenshot()).toString('base64');
  return page.getByTestId('hand3d').evaluate(async (stage, { png: data, finger: f, keyMm, lift }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) throw new Error('캡처를 읽을 수 없습니다');
    g.drawImage(image, 0, 0);
    // 무대가 줄어 있으면 캡처도 그만큼 작다
    const scale = image.naturalWidth / stage.clientWidth;
    const badge = stage.querySelector<HTMLElement>(`[data-testid="finger-badge-${f}"]`)!;
    const whites = [...stage.querySelectorAll<HTMLElement>('[data-key]')];
    const mm = ((parseFloat(whites[1].style.left) - parseFloat(whites[0].style.left)) / keyMm) * scale;
    const x = parseFloat(badge.style.left) * scale;
    const y = parseFloat(badge.style.top) * scale + lift * mm;
    /** 손끝에서 건반 안쪽으로 near~far mm 떨어진 네모의 평균 밝기와, 붉은 기에 견준 푸른 기 */
    const read = (near: number, far: number) => {
      const { data: px } = g.getImageData(Math.round(x - 3 * mm), Math.round(y - far * mm), Math.round(6 * mm), Math.max(1, Math.round((far - near) * mm)));
      const sum = [0, 0, 0];
      for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k];
      return { light: (0.299 * sum[0] + 0.587 * sum[1] + 0.114 * sum[2]) / (px.length / 4), blue: sum[2] / sum[0] };
    };
    const [near, far] = [read(3.2, 4.5), read(18, 24)];
    if (near.blue > far.blue + 0.06) throw new Error('재는 자리에 손가락이 섞였습니다. 번호표나 시점이 바뀌었으면 자리를 다시 맞춥니다');
    return 1 - near.light / far.light;
  }, { png, finger, keyMm: KEY_MM, lift: BADGE_TO_TIP_MM });
}
