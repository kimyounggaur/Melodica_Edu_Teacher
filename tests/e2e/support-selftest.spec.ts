// 점검 도구의 자체 시험: 일부러 나쁘게 만든 가짜 화면을 도구가 정말 잡는지 본다.
// 도구가 못 잡으면 인수 테스트가 화면이 나빠도 초록이 되기 때문이다. 앱과 상관없이 항상 통과해야 한다.
import { expect, test } from '@playwright/test';
import { audioCounts, countAudio, resetOscillators } from '../support/audio';
import { contrastRatio, hexToRgb } from '../support/contrast';
import { region, serveFixture, stageHtml } from '../support/fixture';
import { largestStep, leadBeforePress, readTips, shadeUnderTip, startTips, type TipSample } from '../support/hand3d';
import {
  boxesOf, clipped, controlCount, fitsInRegion, iconOnlyButtons, intersects, measureContrast, measureText, obscuredControls,
  overlaps, regionBoxes, regionOf, stageInfo, textSizes,
} from '../support/inspect';

const CIRCLE = '<svg width="20" height="20"><circle cx="10" cy="10" r="8"/></svg>';

test('stageInfo·regionBoxes: 무대 기준 좌표로 돌려준다', async ({ page }) => {
  await serveFixture(page, stageHtml(region('score', 40, 100, 1400, 240) + region('now', 1464, 100, 416, 840)));
  const info = await stageInfo(page);
  expect(info).toMatchObject({ width: 1920, scale: 0.5, layout: 'wide' });
  expect(info.rect.width).toBeCloseTo(960, 1);
  const boxes = await regionBoxes(page);
  expect(boxes.score).toMatchObject({ x: 40, y: 100, width: 1400, height: 240 });
  expect(boxes.now).toMatchObject({ x: 1464, y: 100, width: 416, height: 840 });
});

test('measureText: 작은 글자를 무대 기준으로 잡고, 그림 글자는 변환 행렬을 곱하고, 접어 둔 글자는 건너뛴다', async ({ page }) => {
  await serveFixture(
    page,
    stageHtml(
      region('header', 0, 0, 1920, 80, '<h1 data-audience="teacher" style="margin:0;font-size:34px">차시 제목</h1>') +
        region('score', 40, 100, 1400, 400, `
          <p data-audience="student" style="margin:0;font-size:40px">충분한 학생 글자</p>
          <p data-audience="student" style="margin:0;font-size:20px">작은 학생 글자</p>
          <p style="margin:0;font-size:12px">작은 교사 글자</p>
          <span style="position:absolute;width:1px;height:1px;overflow:hidden;font-size:8px">화면 읽기 전용</span>
          <svg viewBox="0 0 1000 500" width="500" height="250" style="position:absolute;left:600px;top:0">
            <text x="10" y="100" data-audience="student" font-size="34">그림 글자</text>
            <g transform="scale(2)"><text x="10" y="100" font-size="20" data-audience="student">겹친 변환</text></g>
            <text x="10" y="300" data-audience="student" font-size="130">큰 그림 글자</text>
          </svg>`),
    ),
  );
  const { samples, violations } = await measureText(page);
  expect(samples).toBe(7); // 차시 제목 + 학생 글자 둘 + 교사 글자 + 그림 글자 셋. 접어 둔 글자는 세지 않는다
  const found = Object.fromEntries(violations.map((v) => [v.text, v.stagePx]));
  expect(found).toEqual({ '작은 학생 글자': 20, '작은 교사 글자': 12, '그림 글자': 17, '겹친 변환': 20 });
  const raw = Object.fromEntries((await textSizes(page)).map((s) => [s.text, s.px]));
  expect(raw['충분한 학생 글자']).toBeCloseTo(20, 1); // 40px × 배율 0.5
  expect(raw['큰 그림 글자']).toBeCloseTo(32.5, 1); // 130 × (그림 0.5 × 무대 0.5)
});

test('overlaps: 겹친 영역은 잡고 맞닿은 영역은 놓아 준다', async ({ page }) => {
  const layout = (keyboardY: number) =>
    stageHtml(
      region('header', 0, 0, 1920, 80) + region('score', 40, 100, 1400, 240) + region('keyboard', 40, keyboardY, 1400, 580) +
        region('now', 1464, 100, 416, 840) + region('footer', 0, 960, 1920, 120),
    );
  await serveFixture(page, layout(340)); // 악보 카드 끝(340)에 건반 카드가 맞닿음
  expect(await overlaps(page)).toEqual([]);
  await serveFixture(page, layout(320)); // 20(무대 기준)만큼 겹침
  expect(await overlaps(page)).toEqual([{ a: 'score', b: 'keyboard', width: 700, height: 10 }]);
});

test('iconOnlyButtons: 글자 없는 버튼(aria-label뿐·접어 둔 글자·그림 제목뿐 포함)만 잡는다', async ({ page }) => {
  await serveFixture(
    page,
    `<button data-testid="icon-only">${CIRCLE}</button>
     <button data-testid="aria-only" aria-label="닫기">${CIRCLE}</button>
     <button data-testid="with-text">${CIRCLE} 정지</button>
     <button data-testid="hidden-text"><span style="position:absolute;width:1px;height:1px;overflow:hidden">숨은 글자</span>${CIRCLE}</button>
     <button data-testid="svg-title"><svg width="20" height="20"><title>제목</title><circle cx="10" cy="10" r="8"/></svg></button>
     <button data-key="60" data-testid="key-60">${CIRCLE}</button>
     <button data-testid="display-none" style="display:none">${CIRCLE}</button>`,
  );
  expect(await iconOnlyButtons(page)).toEqual(['icon-only', 'aria-only', 'hidden-text', 'svg-title']);
});

test('measureContrast: 낮은 대비·학생용 7:1 미달·흐린 글자를 잡고, 겹친 반투명 바탕과 color-mix를 읽는다', async ({ page }) => {
  await serveFixture(
    page,
    stageHtml(
      region('score', 40, 100, 1400, 700, `
        <p data-audience="student" style="margin:0;color:#18343d">충분한 대비</p>
        <p data-audience="student" style="margin:0;color:#9aa9a3">낮은 대비</p>
        <p style="margin:0;color:#4c626b">교사 보조 글자</p>
        <p data-audience="student" style="margin:0;color:#4c626b">학생 글자인데 보조색</p>
        <p style="margin:0;display:inline-block;color:#fff;background:#1f6b65">주 버튼 흰 글자</p>
        <div style="background:rgba(22,62,66,.9)"><p style="margin:0;color:#fff">반투명 바탕</p></div>
        <div style="background:color-mix(in srgb, #f1f5f2, black 6%)"><p style="margin:0;color:#18343d">color-mix 바탕</p></div>
        <p style="margin:0;opacity:.4;color:#18343d">흐린 글자</p>
        <div style="background-image:linear-gradient(#fff,#000)"><p style="margin:0;color:#000">그라데이션 바탕</p></div>
        <svg width="200" height="40"><text y="30" fill="#fff" data-audience="student">그림 글자는 재지 않음</text></svg>`),
    ),
  );
  const { violations, measured, unmeasured } = await measureContrast(page);
  expect(violations.map((v) => v.text)).toEqual(['낮은 대비', '학생 글자인데 보조색', '흐린 글자']);
  expect(violations[0]).toMatchObject({ ratio: 2.43, min: 7 }); // 설계서 N0-3: #9aa9a3 / #fffefa = 2.43:1
  expect(violations[1]).toMatchObject({ ratio: 6.37, min: 7 }); // 설계서 4.5: ink-2 / card = 6.37
  expect(measured).toBe(8);
  expect(unmeasured).toBe(1);
  expect(contrastRatio(hexToRgb('#ffffff'), hexToRgb('#000000'))).toBeCloseTo(21, 5);
});

test('clipped·fitsInRegion: 영역 밖·글이 잘림·잘라 내는 상자 밖을 잡고 일부러 숨긴 것은 놓아 준다', async ({ page }) => {
  await serveFixture(
    page,
    stageHtml(
      region('now', 1464, 100, 416, 840, `
        <div data-must-show data-testid="fits" style="position:absolute;left:10px;top:10px;width:300px;height:60px">잘리지 않음</div>
        <div data-must-show data-testid="out-of-region" style="position:absolute;left:300px;top:10px;width:300px;height:60px">영역 밖</div>
        <div data-must-show data-testid="text-cut" style="position:absolute;left:10px;top:100px;width:100px;height:20px;overflow:hidden;font-size:16px">긴 글이 한 줄에 다 안 들어가서 아래로 넘쳐 잘리는 경우</div>
        <div style="position:absolute;left:10px;top:200px;width:100px;height:50px;overflow:hidden">
          <div data-must-show data-testid="in-clip-box" style="position:absolute;left:0;top:40px;width:100px;height:40px">잘린 상자</div>
        </div>
        <div data-must-show data-testid="hidden-on-purpose" style="display:none">숨김</div>`),
    ),
  );
  const found = await clipped(page);
  expect(found.map((c) => c.name)).toEqual(['out-of-region', 'text-cut', 'in-clip-box']);
  expect(found[0].reason).toContain('영역(now) 밖');
  expect((await fitsInRegion(page, 'fits')).ok).toBe(true);
  expect((await fitsInRegion(page, 'out-of-region')).ok).toBe(false);
  expect(await regionOf(page, 'fits')).toBe('now');
  expect(await regionOf(page, 'nothing')).toBeNull();
});

test('controlCount: 보이는 button·switch·tab만 세고 건반은 뺀다', async ({ page }) => {
  await serveFixture(
    page,
    stageHtml(`
      <button>가</button><button>나</button>
      <div role="switch" aria-checked="false" style="width:52px;height:30px">토글</div>
      <div role="tab" style="width:80px;height:30px">탭</div>
      <button data-key="60">건반</button>
      <button style="display:none">숨김</button><button style="visibility:hidden">숨김 둘</button>
      <div role="button" style="width:80px;height:30px">역할만 버튼</div>`),
  );
  expect(await controlCount(page)).toBe(4);
});

test('obscuredControls: 다른 요소에 가운데가 덮인 조작을 잡고, 제외한 상자 안은 보지 않는다', async ({ page }) => {
  await serveFixture(
    page,
    stageHtml(`
      <button data-testid="free" style="position:absolute;left:10px;top:10px;width:100px;height:50px">자유</button>
      <button data-testid="covered" style="position:absolute;left:10px;top:100px;width:100px;height:50px">가려짐</button>
      <div style="position:absolute;left:0;top:90px;width:200px;height:80px;background:#fff6dc">메모 덮개</div>
      <div data-testid="memo" style="position:absolute;left:300px;top:90px;width:200px;height:80px">
        <button data-testid="inside-memo" style="position:absolute;left:0;top:0;width:100px;height:50px">메모 안</button>
        <div style="position:absolute;left:0;top:0;width:200px;height:80px;background:#fff6dc"></div>
      </div>`),
  );
  expect(await obscuredControls(page)).toEqual(['covered', 'inside-memo']);
  expect(await obscuredControls(page, '[data-testid="memo"]')).toEqual(['covered']);
});

test('boxesOf·intersects: 화면 상자를 모아 겹침을 판정한다', async ({ page }) => {
  await serveFixture(
    page,
    `<div class="b" style="position:absolute;left:0;top:0;width:100px;height:100px"></div>
     <div class="b" style="position:absolute;left:100px;top:0;width:100px;height:100px"></div>
     <div class="b" style="position:absolute;left:150px;top:50px;width:100px;height:100px"></div>
     <div class="b" style="display:none"></div>`,
  );
  const boxes = await boxesOf(page, '.b');
  expect(boxes).toHaveLength(3);
  expect(intersects(boxes[0], boxes[1])).toBe(false); // 맞닿기만 함
  expect(intersects(boxes[1], boxes[2])).toBe(true);
});

test('countAudio: 장치 수와 발음 수를 세고, 발음 수만 0으로 되돌릴 수 있다', async ({ page }) => {
  await countAudio(page);
  await serveFixture(page, '<p>소리 시험</p>');
  expect(await audioCounts(page)).toEqual({ contexts: 0, oscillators: 0 });
  await page.evaluate(() => {
    const context = new AudioContext();
    context.createOscillator();
    context.createOscillator();
  });
  expect(await audioCounts(page)).toEqual({ contexts: 1, oscillators: 2 });
  await resetOscillators(page);
  expect(await audioCounts(page)).toEqual({ contexts: 1, oscillators: 0 });
});

/** 3D 건반 칸 모양: 흰건반 한 칸이 215px 라서 1mm 가 10px 다. 번호표는 모두 (100, 150)에 있고 손끝은 거기서 156px 아래다 */
const hand3dHtml = (inner = '') => `
  <div data-testid="hand3d" style="position:relative;width:860px;height:400px;background:rgb(200,200,200)">
    <div data-key data-midi="60" style="position:absolute;left:0px;top:0;width:210px;height:400px"></div>
    <div data-key data-midi="62" style="position:absolute;left:215px;top:0;width:210px;height:400px"></div>
    ${inner}
    ${[1, 2, 3, 4, 5].map((finger) => `<span class="h3-badge" data-testid="finger-badge-${finger}" style="position:absolute;left:100px;top:150px">${finger}</span>`).join('')}
  </div>`;

test('shadeUnderTip: 손끝 바로 앞이 먼 쪽보다 어두운 만큼을 재고, 번호표와 계이름은 재지 않는다', async ({ page }) => {
  /** 손끝에서 2.6~5.1mm 자리만 다른 색이고, 먼 자리에는 새까만 계이름이 놓여 있다 */
  const patch = (color: string) => hand3dHtml(`
    <div style="position:absolute;left:60px;top:255px;width:80px;height:25px;background:${color}"></div>
    <span class="h3-name" style="position:absolute;left:60px;top:70px;width:80px;height:50px;background:#000">도</span>`);
  await serveFixture(page, hand3dHtml());
  expect(await shadeUnderTip(page, 3)).toBeCloseTo(0, 2);
  await serveFixture(page, patch('rgb(150,150,150)')); // 200 → 150
  expect(await shadeUnderTip(page, 3)).toBeCloseTo(0.25, 2);
  await serveFixture(page, patch('rgb(150,150,165)')); // 건반보다 푸르다 = 건반이 아닌 것이 섞였다
  await expect(shadeUnderTip(page, 3)).rejects.toThrow('손가락이 섞였습니다');
});

test('startTips·largestStep: 손끝 자리를 mm 로 적고, 순간 이동은 잡고 부드러운 움직임은 놓아 준다', async ({ page }) => {
  await serveFixture(page, hand3dHtml());
  /** 손 1의 번호표를 `frames` 장에 걸쳐 오른쪽으로 640px(64mm) 옮긴다 */
  const move = (frames: number) => page.evaluate((count) => new Promise<void>((resolve) => {
    const badge = document.querySelector<HTMLElement>('[data-testid="finger-badge-1"]')!;
    let i = 0;
    const step = () => {
      badge.style.left = `${100 + (640 * i) / count}px`;
      if (i++ < count) requestAnimationFrame(step);
      else resolve();
    };
    step();
  }), frames);
  await startTips(page);
  await move(40); // 한 장에 1.6mm
  const smooth = largestStep(await readTips(page));
  expect(smooth).toMatchObject({ finger: 1 });
  expect(smooth.mm).toBeGreaterThan(0.5);
  expect(smooth.mm).toBeLessThan(6);
  await startTips(page);
  await move(1); // 처음 자리로 돌아간 뒤 한 장에 64mm
  expect(largestStep(await readTips(page)).mm).toBeGreaterThan(6);
});

test('largestStep·leadBeforePress: 오래 걸린 한 장은 그만큼 나누고, 건반이 눌리기 전의 움직임만 센다', () => {
  const at = (ms: number, x: number, pressed: number | null = null): TipSample => ({ at: ms, pressed, tips: [[x, 0], null, null, null, null] });
  // 0.1초(6장 몫) 동안 12mm → 1/60초에 2mm. 손이 안 보이다 나타난 것은 움직임이 아니다
  expect(largestStep([at(0, 0), at(100, 12)]).mm).toBeCloseTo(2, 6);
  expect(largestStep([{ ...at(0, 0), tips: [null, null, null, null, null] }, at(16, 50)]).mm).toBe(0);
  // 소리(1000ms)보다 먼저 준비하는 손과, 소리가 난 뒤에야 움직이는 손
  const prepares = [at(700, 0), at(850, 0), at(900, 1), at(980, 3), at(1000, 4, 60), at(1016, 9, 60)];
  const late = [at(700, 0), at(850, 0), at(900, 0), at(980, 0), at(1000, 0, 60), at(1016, 5, 60)];
  expect(leadBeforePress(prepares, 1, 200)).toBeCloseTo(3, 6);
  expect(leadBeforePress(late, 1, 200)).toBe(0);
  expect(() => leadBeforePress([at(0, 0), at(16, 1)], 1, 200)).toThrow('눌린 순간');
});
