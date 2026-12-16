// 위 줄·아래 줄 버튼 자리 시험 (설계서 5.2·5.3의 표, N4-2). 기대값은 설계서의 표와 본문 숫자를 손으로 옮겨 적었다.
import { describe, expect, test } from 'vitest';
import { FOOTER_ROWS, footerRow, footerSlots, headerSlots, nextLabel, prevLabel, tempoName, tempoStatus, type Slot } from '../../src/screens/lesson/barLayout';
import { stageGeometry } from '../../src/stage/geometry';

const end = (s: Slot) => s.x + s.width;

describe('위 줄 (5.2)', () => {
  test('넓은 배치(1920): 목차 130 · 제목 x 194~1098(폭 904) · 이전 160 · 다음 160 · 메모 120 · 설정 120 · 전체화면 150, 사이 12, 오른쪽 끝 40 안쪽', () => {
    const s = headerSlots(1920, 'wide');
    expect(s.contents).toEqual({ x: 40, width: 130 });
    expect(s.title).toEqual({ x: 194, width: 904 });
    expect(s.prev).toEqual({ x: 1122, width: 160 });
    expect(s.next).toEqual({ x: 1294, width: 160 });
    expect(s.memo).toEqual({ x: 1466, width: 120 });
    expect(s.settings).toEqual({ x: 1598, width: 120 });
    expect(s.fullscreen).toEqual({ x: 1730, width: 150 });
    expect(end(s.fullscreen)).toBe(1880);
  });

  test('좁은 배치(1440): 목차 120 · 제목 x 184~778(폭 594) · 이전 110 · 다음 110 · 메모 100 · 설정 100 · 전체화면 130', () => {
    const s = headerSlots(1440, 'narrow');
    expect(s.contents).toEqual({ x: 40, width: 120 });
    expect(s.title).toEqual({ x: 184, width: 594 });
    expect(s.prev).toEqual({ x: 802, width: 110 });
    expect(s.next).toEqual({ x: 924, width: 110 });
    expect(s.memo).toEqual({ x: 1046, width: 100 });
    expect(s.settings).toEqual({ x: 1158, width: 100 });
    expect(s.fullscreen).toEqual({ x: 1270, width: 130 });
    expect(end(s.fullscreen)).toBe(1400);
  });

  test('1728(16:10): 제목 자리는 x 194부터 오른쪽 묶음 24 앞까지', () => {
    const s = headerSlots(1728, 'wide');
    expect(s.prev.x).toBe(930); // 1728 − 40 − 758
    expect(s.title).toEqual({ x: 194, width: 712 });
  });

  test('제목 자리의 폭: 넓은 배치는 가장 좁은 1700에서 684, 좁은 배치는 가장 좁은 1440에서 594 (더 좁은 폭은 없다)', () => {
    const widths = { wide: [] as number[], narrow: [] as number[] };
    for (let width = 1440; width <= 1920; width++) {
      const { layout } = stageGeometry(width, 1080);
      widths[layout].push(headerSlots(width, layout).title.width);
    }
    expect(Math.min(...widths.wide)).toBe(684);
    expect(Math.min(...widths.narrow)).toBe(594);
  });

  test('이전·다음 글: 넓은 배치 "이전 차시"·"다음 차시", 좁은 배치 "이전"·"다음"', () => {
    expect([prevLabel('wide'), nextLabel('wide')]).toEqual(['이전 차시', '다음 차시']);
    expect([prevLabel('narrow'), nextLabel('narrow')]).toEqual(['이전', '다음']);
  });
});

describe('아래 줄 (5.3)', () => {
  // 표: 무대 폭 | 활동 버튼 폭 | 정지 | 빠르기 | 소리
  test.each([
    [1920, 208, 150, 210, 170],
    [1728, 184, 140, 200, 170],
    [1440, 168, 120, 150, 140],
  ] as const)('무대 폭 %i: 활동 %i · 정지 %i · 빠르기 %i · 소리 %i', (width, activity, stop, tempo, sound) => {
    const { layout } = stageGeometry(width, 1080);
    const s = footerSlots(width, layout);
    expect(s.activities.map((a) => a.width)).toEqual([activity, activity, activity, activity, activity]);
    expect(s.stop.width).toBe(stop);
    expect(s.tempo.width).toBe(tempo);
    expect(s.sound.width).toBe(sound);
    // 활동 버튼은 왼쪽 끝에서 40, 사이 12
    expect(s.activities.map((a) => a.x)).toEqual([0, 1, 2, 3, 4].map((i) => 40 + i * (activity + 12)));
    // 정지는 활동 버튼 뒤 24
    expect(s.stop.x).toBe(end(s.activities[4]) + 24);
    // 소리는 오른쪽 끝에서 40 안쪽, 빠르기는 소리 왼쪽 12
    expect(end(s.sound)).toBe(width - 40);
    expect(end(s.tempo)).toBe(s.sound.x - 12);
  });

  test('1440에서 정지 버튼 끝은 1072, 빠르기 버튼 시작은 1098, 둘 사이는 26 (설계서 본문)', () => {
    const s = footerSlots(1440, 'narrow');
    expect(end(s.stop)).toBe(1072);
    expect(s.tempo.x).toBe(1098);
    expect(s.tempo.x - end(s.stop)).toBe(26);
  });

  test('1920에서 활동 버튼 다섯 개는 x 40~1128, 정지는 1152~1302, 빠르기 1488~1698, 소리 1710~1880', () => {
    const s = footerSlots(1920, 'wide');
    expect([s.activities[0].x, end(s.activities[4])]).toEqual([40, 1128]);
    expect([s.stop.x, end(s.stop)]).toEqual([1152, 1302]);
    expect([s.tempo.x, end(s.tempo)]).toEqual([1488, 1698]);
    expect([s.sound.x, end(s.sound)]).toEqual([1710, 1880]);
  });

  test('표에 없는 폭은 가까운 줄을 쓴다: 좁은 배치 → 1440, 넓은 배치 1800 이상 → 1920, 그보다 좁으면 1728', () => {
    expect(footerRow(1440, 'narrow')).toBe(1440);
    expect(footerRow(1620, 'narrow')).toBe(1440);
    expect(footerRow(1699, 'narrow')).toBe(1440);
    expect(footerRow(1700, 'wide')).toBe(1728);
    expect(footerRow(1728, 'wide')).toBe(1728);
    expect(footerRow(1799, 'wide')).toBe(1728);
    expect(footerRow(1800, 'wide')).toBe(1920);
    expect(footerRow(1920, 'wide')).toBe(1920);
    expect(Object.keys(FOOTER_ROWS).map(Number)).toEqual([1440, 1728, 1920]);
  });

  test('모든 무대 폭(1440~1920)에서 아래 줄 버튼은 서로 겹치지 않고 무대 안에 있으며, 정지와 빠르기 사이가 24 이상이다', () => {
    for (let width = 1440; width <= 1920; width++) {
      const { layout } = stageGeometry(width, 1080);
      const s = footerSlots(width, layout);
      const all = [...s.activities, s.stop, s.tempo, s.sound];
      for (let i = 0; i < all.length; i++) {
        expect(all[i].x, `폭 ${width} #${i}`).toBeGreaterThanOrEqual(0);
        expect(end(all[i]), `폭 ${width} #${i}`).toBeLessThanOrEqual(width);
        if (i > 0) expect(all[i].x - end(all[i - 1]), `폭 ${width} #${i}`).toBeGreaterThanOrEqual(12);
      }
      expect(s.tempo.x - end(s.stop), `폭 ${width}`).toBeGreaterThanOrEqual(24);
    }
  });

  test('모든 무대 폭에서 위 줄 버튼도 서로 겹치지 않고 무대 안에 있다', () => {
    for (let width = 1440; width <= 1920; width++) {
      const { layout } = stageGeometry(width, 1080);
      const s = headerSlots(width, layout);
      const row = [s.contents, s.title, s.prev, s.next, s.memo, s.settings, s.fullscreen];
      for (let i = 0; i < row.length; i++) {
        expect(row[i].x, `폭 ${width} #${i}`).toBeGreaterThanOrEqual(0);
        expect(end(row[i]), `폭 ${width} #${i}`).toBeLessThanOrEqual(width);
        if (i > 0) expect(row[i].x - end(row[i - 1]), `폭 ${width} #${i}`).toBeGreaterThanOrEqual(12);
      }
    }
  });
});

describe('빠르기 버튼의 글 (5.3)', () => {
  test('이름 줄 "빠르기 60", 상태 줄 "반복 끔 · 예비박 켬"', () => {
    expect(tempoName(60)).toBe('빠르기 60');
    expect(tempoName(120)).toBe('빠르기 120');
    expect(tempoStatus(false, true)).toBe('반복 끔 · 예비박 켬');
    expect(tempoStatus(true, false)).toBe('반복 켬 · 예비박 끔');
    expect(tempoStatus(true, true)).toBe('반복 켬 · 예비박 켬');
    expect(tempoStatus(false, false)).toBe('반복 끔 · 예비박 끔');
  });
});
