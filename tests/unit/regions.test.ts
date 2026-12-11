import { describe, expect, test } from 'vitest';
import { stageGeometry } from '../../src/stage/geometry';
import { checkRegions, keyboardDrawingBox, keyboardDrawingScale, lessonRegions, regionRect, REGION_NAMES, type Rect, type RegionSet } from '../../src/stage/regions';

// 설계서 4.2 · 4.3 · 5.8의 좌표표를 그대로 옮긴 값과, 어떤 무대 폭에서도 지켜져야 하는 성질.

const r = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

describe('수업 화면 영역: 4.2 넓은 배치', () => {
  test('W=1920', () => {
    expect(lessonRegions(1920, 'wide')).toEqual({
      header: r(0, 0, 1920, 80),
      score: r(40, 100, 1400, 240),
      keyboard: r(40, 360, 1400, 580),
      now: r(1464, 100, 416, 840),
      footer: r(0, 960, 1920, 120),
    });
  });
  test('W=1728', () => {
    expect(lessonRegions(1728, 'wide')).toEqual({
      header: r(0, 0, 1728, 80),
      score: r(40, 100, 1208, 240),
      keyboard: r(40, 360, 1208, 580),
      now: r(1272, 100, 416, 840),
      footer: r(0, 960, 1728, 120),
    });
  });
});

test('수업 화면 영역: 4.3 좁은 배치 W=1440', () => {
  expect(lessonRegions(1440, 'narrow')).toEqual({
    header: r(0, 0, 1440, 80),
    score: r(40, 96, 1360, 200),
    keyboard: r(40, 312, 1360, 500),
    info: r(40, 828, 1360, 116),
    footer: r(0, 960, 1440, 120),
  });
});

describe('확인 화면 영역: 5.8', () => {
  test('넓은 배치 W=1920', () => {
    expect(checkRegions(1920, 'wide')).toEqual({
      header: r(0, 0, 1920, 80),
      'check-question': r(40, 100, 1840, 160),
      'check-visual': r(40, 280, 1400, 660),
      'check-answers': r(1464, 280, 416, 660),
      footer: r(0, 960, 1920, 120),
    });
  });
  test('좁은 배치 W=1440', () => {
    expect(checkRegions(1440, 'narrow')).toEqual({
      header: r(0, 0, 1440, 80),
      'check-question': r(40, 96, 1360, 150),
      'check-visual': r(40, 262, 1360, 466),
      'check-answers': r(40, 744, 1360, 200),
      footer: r(0, 960, 1440, 120),
    });
  });
});

describe('건반 그림 상자와 배율 (4.2·4.3)', () => {
  test('상자: 건반 카드의 (x+40, y+56, 폭−80, 높이−56)', () => {
    expect(keyboardDrawingBox(1920, 'wide')).toEqual(r(80, 416, 1320, 524));
    expect(keyboardDrawingBox(1440, 'narrow')).toEqual(r(80, 368, 1280, 444));
  });
  test('배율: 1920에서 1.000, 1728에서 0.855, 좁은 배치(1440)에서 0.854', () => {
    expect(keyboardDrawingScale(1920, 'wide').toFixed(3)).toBe('1.000');
    expect(keyboardDrawingScale(1728, 'wide').toFixed(3)).toBe('0.855');
    expect(keyboardDrawingScale(1440, 'narrow').toFixed(3)).toBe('0.854');
  });
});

/** 어떤 화면 크기에서도: 영역이 무대 안에 있고, 서로 겹치지 않는다 */
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const SCREENS = [[1920, 1080], [1366, 768], [1280, 800], [1024, 768], [1280, 1024], [1500, 1000], [2560, 1080]] as const;

describe.each(SCREENS)('%i×%i', (vw, vh) => {
  const { width, layout } = stageGeometry(vw, vh);
  const sets: Array<[string, RegionSet]> = [['수업', lessonRegions(width, layout)], ['확인', checkRegions(width, layout)]];

  test.each(sets)('%s 화면: 영역이 모두 무대(%i×1080 안)에 있다', (_name, set) => {
    for (const [name, box] of Object.entries(set) as Array<[string, Rect]>) {
      expect(box.x, name).toBeGreaterThanOrEqual(0);
      expect(box.y, name).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, name).toBeLessThanOrEqual(width);
      expect(box.y + box.height, name).toBeLessThanOrEqual(1080);
    }
  });

  test.each(sets)('%s 화면: 영역끼리 겹치지 않는다', (_name, set) => {
    const entries = Object.entries(set) as Array<[string, Rect]>;
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        expect(overlap(entries[i][1], entries[j][1]), `${entries[i][0]} × ${entries[j][0]}`).toBe(false);
      }
    }
  });

  test('now 는 넓은 배치에만, info 는 좁은 배치에만 있다', () => {
    expect(regionRect('now', width, layout) !== undefined).toBe(layout === 'wide');
    expect(regionRect('info', width, layout) !== undefined).toBe(layout === 'narrow');
  });
});

test('regionRect: 모든 영역 이름이 어느 한 배치에는 있다', () => {
  for (const name of REGION_NAMES) {
    expect(regionRect(name, 1920, 'wide') ?? regionRect(name, 1440, 'narrow'), name).toBeDefined();
  }
});
