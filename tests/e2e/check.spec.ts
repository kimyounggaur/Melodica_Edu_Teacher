import { expect, test, type Page } from '@playwright/test';
import { content, type LessonId } from '../../src/content';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio, resetOscillators } from '../support/audio';
import { settle } from '../support/drawing';
import { KEY_CORRECT, QUESTION_PROMPT as Q } from '../support/hooks';
import { clipped, controlCount, measureText, obscuredControls, overlaps, stageInfo, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openCheck, openLesson, questionCount, questionText } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:check · B4 · B5 · C4. 완성한 PR(N6-1)이 tests/pending.json에서 번호를 지웠다.
screenAcceptance('check');

itemTest('B4', 'Q01 정답 보기 → C4·C5·C6 세 건반 모두 정답 표시', async ({ page }) => {
  await openCheck(page, 'L01'); // 1차시의 첫 문제가 Q01
  await expect(page.getByTestId('check-question')).toContainText('도를 모두 찾아보세요');

  // 공개 전에는 정답을 암시하는 표시가 하나도 없다
  await expect(page.locator(`[data-key][data-result="${KEY_CORRECT}"]`)).toHaveCount(0);

  await page.getByTestId('reveal').click();
  for (const midi of [60, 72, 84]) {
    const key = page.getByTestId(`key-${midi}`);
    await expect(key, `key-${midi}`).toHaveAttribute('data-result', KEY_CORRECT);
    await expect(key, `key-${midi}의 글자`).toContainText('정답');
    await expect(key, `key-${midi}의 이름`).toContainText('도');
  }
  // 정답은 도 세 개뿐이다
  await expect(page.locator(`[data-key][data-result="${KEY_CORRECT}"]`)).toHaveCount(3);
});

itemTest('B5', '선택형 정답 보기 → 정답 선택지에 "정답" 글자와 data-result="correct"', async ({ page }) => {
  await openCheck(page, 'L02'); // Q02: 오른손 중지는 손 몇 번일까요? 정답은 손 3
  const choices = page.locator('[data-testid^="choice-"]');
  await expect(choices).toHaveCount(5);
  const hand = (n: number) => choices.filter({ hasText: new RegExp(`^\\s*손 ${n}`) });

  // 공개 전: 정답이 드러나지 않는다
  for (const result of await choices.evaluateAll((els) => els.map((e) => e.getAttribute('data-result')))) {
    expect(['none', 'chosen']).toContain(result);
  }

  // 아무것도 고르지 않고 공개: 정답 선택지에 "정답" 글자와 data-result="correct" (색만으로 알리지 않는다)
  await page.getByTestId('reveal').click();
  await expect(hand(3)).toHaveAttribute('data-result', 'correct');
  await expect(hand(3)).toContainText('정답');
  await expect(hand(2)).toHaveAttribute('data-result', 'none');

  // 다시 가리고, 틀린 답(손 2)을 고른 뒤 공개: 정답은 그대로, 고른 답은 글자로 표시
  await page.getByTestId('reveal').click(); // '정답 다시 가리기'
  await hand(2).click();
  await expect(hand(2)).toHaveAttribute('data-result', 'chosen');
  await page.getByTestId('reveal').click();
  await expect(hand(3)).toHaveAttribute('data-result', 'correct');
  await expect(hand(3)).toContainText('정답');
  await expect(hand(2)).toHaveAttribute('data-result', 'chosen-wrong');
  await expect(hand(2)).toContainText('고른 답');
});

itemTest('C4', '확인 화면에 정지·빠르기·가리기 토글·손자리 버튼이 없음', async ({ page }) => {
  // 수업 화면에는 있는 조작이 확인 화면에서는 사라진다 (7차시는 손자리 버튼이 있는 차시)
  await openLesson(page, 'L07');
  const controls = ['stop', 'tempo', 'toggle-names', 'toggle-fingers', 'toggle-hand', 'position-toggle'];
  for (const id of controls) await expect(page.getByTestId(id), `수업 화면의 ${id}`).toBeVisible();

  await openCheck(page, 'L07');
  for (const id of controls) await expect(page.getByTestId(id), `확인 화면의 ${id}`).toBeHidden();
});

// ── 여기부터 N6-1 이 더한 시험 ──────────────────────────────────────────────

const LESSON_IDS = content.lessons.map((lesson) => lesson.id);
const result = (page: Page, testid: string) => page.getByTestId(testid).getAttribute('data-result');
const revealText = (page: Page) => page.getByTestId('reveal').innerText();
/** 확인 화면의 "n / m"에서 n */
const questionNumber = async (page: Page): Promise<number> => {
  const m = /(\d+)\s*\/\s*\d+/.exec((await page.getByTestId('check-progress').textContent()) ?? '');
  if (!m) throw new Error('check-progress 에서 번호를 읽지 못했습니다');
  return Number(m[1]);
};
/**
 * 그림 자리에서 읽히는 모든 단서: 보이는 글자 + 접근성 이름 + 제목.
 * 그림 자체의 이름표 "음 지도"는 정답이 아니다: '지도'의 '도'가 계이름처럼 잡히지 않게 뺀다.
 */
const visualClues = async (page: Page): Promise<string> => {
  const clues = await page.getByTestId('check-visual').evaluate((root) => {
    const parts = [root.textContent ?? ''];
    for (const el of root.querySelectorAll('[aria-label], title')) parts.push(el.getAttribute('aria-label') ?? el.textContent ?? '');
    return parts.join(' | ');
  });
  return clues.replaceAll('음 지도', '');
};

test.describe('공개 전에는 답이 드러나지 않는다 (5.8: 접근성 이름 속 정답까지)', () => {
  test('12차시의 열두 문제: 공개 전에는 정답 표시도 정답 글도 설명도 없다', async ({ page }) => {
    await openCheck(page, 'L12');
    const total = await questionCount(page);
    expect(total).toBe(12);
    for (let i = 0; i < total; i++) {
      const where = `${i + 1}번째 문제`;
      await expect(page.locator('[data-result="correct"], [data-result="chosen-correct"], [data-result="chosen-wrong"]'), `${where}: 정답 표시`).toHaveCount(0);
      for (const id of ['check-answer', 'check-explanation', 'oral-answer']) await expect(page.getByTestId(id), `${where}: ${id}`).toHaveCount(0);
      expect(await visualClues(page), `${where}: 그림 속 단서`).not.toContain('정답');
      for (const text of await page.locator('[data-testid^="choice-"]').allInnerTexts()) expect(text, `${where}: 선택지 글자`).not.toContain('정답');
      expect(await revealText(page), where).toBe('정답 보기');
      if (i < total - 1) await page.getByTestId('check-next').click();
    }
  });

  // 문제마다 그림에 가려 둔 것: [차시, 문제 번호(0부터), 공개 전에 없어야 하는 글, 공개 뒤에 있어야 하는 글, 설명]
  const HIDDEN: Array<[LessonId, number, RegExp, RegExp, string]> = [
    ['L05', 0, /[도레미파솔라시]/, /도.*레.*미.*파.*솔.*라.*시.*높은 도/s, '계이름 가리고 묻기(5차시): 건반 이름 띠'],
    ['L07', 0, /[도미솔]/, /도.*미.*솔.*높은 도/s, 'Q05 오선: 이름 칸'],
    ['L03', 0, /내쉬기|쉼/, /내쉬기.*쉼/s, '박 세기(3차시): 소리 길이를 보이는 막대와 이름'],
  ];
  for (const [lesson, index, before, after, what] of HIDDEN) {
    test(`${what}은 공개하기 전에는 글자로도 접근성 이름으로도 없다`, async ({ page }) => {
      await openCheck(page, lesson);
      for (let i = 0; i < index; i++) await page.getByTestId('check-next').click();
      expect(await visualClues(page), '공개 전').not.toMatch(before);
      await page.getByTestId('reveal').click();
      expect(await visualClues(page), '공개 뒤').toMatch(after);
      await page.getByTestId('reveal').click(); // 다시 가리기
      expect(await visualClues(page), '다시 가린 뒤').not.toMatch(before);
    });
  }

  test('손 번호 문제(2차시 Q02·6차시 손 번호 가리기): 손끝의 번호는 공개 뒤에만 보인다', async ({ page }) => {
    const digits = page.locator('[data-testid^="finger-badge-"] text');
    await openCheck(page, 'L02');
    await expect(page.locator('[data-testid^="finger-badge-"]'), 'Q02 번호표 원').toHaveCount(5);
    await expect(digits, 'Q02 공개 전').toHaveCount(0);
    await page.getByTestId('reveal').click();
    await expect(digits, 'Q02 공개 뒤').toHaveText(['1', '2', '3', '4', '5']);

    await openCheck(page, 'L06');
    for (let i = 0; i < 2; i++) await page.getByTestId('check-next').click(); // 계이름 2개 다음: 손 번호 가리기
    await expect(page.getByTestId('check-question')).toContainText(Q.CONCEAL_FINGER.source.replace(/\\/g, '').slice(0, 5));
    await expect(digits, '가리고 묻기 공개 전').toHaveCount(0);
    await page.getByTestId('reveal').click();
    await expect(digits, '가리고 묻기 공개 뒤').toHaveText(['1', '2', '3', '4', '5']);
  });

  test('말로 답하는 문제(NQ01): 공개 전에는 "말로 답해 보세요"만, 공개하면 정답 글이 크게', async ({ page }) => {
    await openCheck(page, 'L07');
    for (let i = 0; i < 2; i++) await page.getByTestId('check-next').click();
    await expect(page.getByTestId('check-question')).toHaveText(Q.NQ01);
    await expect(page.getByTestId('oral-hint')).toHaveText('말로 답해 보세요');
    await expect(page.getByTestId('oral-answer')).toHaveCount(0);
    await page.getByTestId('reveal').click();
    await expect(page.getByTestId('oral-answer')).toHaveText('도 자리 손 4 · 파 자리 손 1');
    await expect(page.getByTestId('oral-hint')).toHaveCount(0);
    await expect(page.getByTestId('check-explanation')).toContainText('손번호는 음에 고정되지 않고');
  });
});

test.describe('Q01: 건반을 눌러 고른 답을 표시한다 (5.8)', () => {
  test('누르면 "고른 답", 다시 누르면 지운다. 공개 뒤에는 맞게·틀리게 고른 것이 구분된다', async ({ page }) => {
    await openCheck(page, 'L01');
    const key = (midi: number) => page.getByTestId(`key-${midi}`);

    await key(62).click();
    await expect(key(62)).toHaveAttribute('data-result', 'chosen');
    await expect(key(62)).toContainText('고른');
    await expect(key(62)).toContainText('답');
    await expect(key(62), '접근성 이름').toHaveAttribute('aria-label', /고른 답/);
    await key(62).click();
    await expect(key(62)).not.toHaveAttribute('data-result', /./);

    // 하나만 고르는 것이 아니다: 여러 건반을 고른다
    await key(60).click();
    await key(62).click();
    expect(await result(page, 'key-60')).toBe('chosen'); // 정답인 도도 공개 전에는 "고른 답"일 뿐이다
    expect(await result(page, 'key-62')).toBe('chosen');
    await expect(page.getByTestId('key-72')).not.toHaveAttribute('data-result', /./);

    await page.getByTestId('reveal').click();
    expect(await result(page, 'key-60')).toBe('chosen-correct');
    await expect(key(60)).toContainText('정답');
    expect(await result(page, 'key-62')).toBe('chosen-wrong');
    await expect(key(62)).toContainText('고른');
    expect(await result(page, 'key-72')).toBe('correct');
    expect(await result(page, 'key-84')).toBe('correct');

    // 다시 가리면 공개 전의 표시로 돌아간다
    await page.getByTestId('reveal').click();
    expect(await result(page, 'key-60')).toBe('chosen');
    expect(await result(page, 'key-62')).toBe('chosen');
    await expect(key(72)).not.toHaveAttribute('data-result', /./);
  });

  test('확인 화면에서도 건반을 누르면 소리가 한 번 난다 (결정 3). 소리를 끄면 나지 않는다', async ({ page }) => {
    await countAudio(page);
    await openCheck(page, 'L01');
    await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', /on|pending/);
    await page.waitForTimeout(250);
    await resetOscillators(page);
    await page.getByTestId('key-60').click();
    await page.waitForTimeout(250);
    expect((await audioCounts(page)).oscillators, '소리 켬').toBe(1);

    await page.getByTestId('sound').click();
    await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', 'off');
    await resetOscillators(page);
    await page.getByTestId('key-62').click();
    await page.waitForTimeout(250);
    expect((await audioCounts(page)).oscillators, '소리 끔').toBe(0);
    await expect(page.getByTestId('key-62'), '소리를 꺼도 고른 답 표시는 한다').toHaveAttribute('data-result', 'chosen');
  });
});

test.describe('선택형 문제 (5.8)', () => {
  test('하나만 고른다: 새로 누르면 앞의 것이 바뀌고, 같은 것을 다시 누르면 지운다. 정답을 골라도 공개 전에는 "고른 답"일 뿐', async ({ page }) => {
    await openCheck(page, 'L02'); // 정답은 손 3
    const choice = (n: number) => page.getByTestId(`choice-${n - 1}`);
    await choice(2).click();
    await expect(choice(2)).toHaveAttribute('data-result', 'chosen');
    await expect(choice(2)).toContainText('고른 답');
    await expect(choice(2)).toHaveAttribute('aria-pressed', 'true');
    await choice(4).click();
    await expect(choice(2)).toHaveAttribute('data-result', 'none');
    await expect(choice(4)).toHaveAttribute('data-result', 'chosen');
    await choice(4).click();
    await expect(choice(4)).toHaveAttribute('data-result', 'none');

    await choice(3).click(); // 정답을 골랐다
    await expect(choice(3), '공개 전').toHaveAttribute('data-result', 'chosen');
    await expect(choice(3), '공개 전에는 정답이라는 말이 없다').not.toContainText('정답');
    await page.getByTestId('reveal').click();
    await expect(choice(3)).toHaveAttribute('data-result', 'chosen-correct');
    await expect(choice(3)).toContainText('정답');
    await expect(choice(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('check-explanation')).toContainText('오른손은 엄지부터 손 1·2·3·4·5예요');
  });

  test('3차시 박 세기: 두 박은 2박, 네 박은 4박이 정답이다', async ({ page }) => {
    await openCheck(page, 'L03');
    await expect(page.getByTestId('check-question')).toHaveText(Q.COUNT);
    await expect(page.locator('[data-testid^="choice-"]')).toHaveText(['2박', '4박']);
    await page.getByTestId('reveal').click();
    expect([await result(page, 'choice-0'), await result(page, 'choice-1')], '두 박 연습').toEqual(['correct', 'none']);
    await page.getByTestId('check-next').click();
    await expect(page.getByTestId('reveal'), '다음 문제는 다시 가려져 있다').toHaveText('정답 보기');
    await page.getByTestId('reveal').click();
    expect([await result(page, 'choice-0'), await result(page, 'choice-1')], '네 박 연습').toEqual(['none', 'correct']);
  });

  test('그림이 없는 글 문제(9차시 Q08)는 선택지를 그림 자리에 크게 놓는다', async ({ page }) => {
    await openCheck(page, 'L09');
    const region = page.getByTestId('check-visual');
    await expect(region.getByTestId('choices-big')).toBeVisible();
    await expect(page.getByTestId('check-answers').getByTestId('choices'), '답 패널에는 선택지가 없다').toHaveCount(0);
    const sizes = await region.locator('[data-testid^="choice-"] .ck-choice-text').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    expect(sizes, '큰 선택지 글자 크기(5.8: 56)').toEqual([56, 56]);
    await page.getByTestId('choice-0').click();
    await page.getByTestId('reveal').click();
    await expect(page.getByTestId('choice-0')).toHaveAttribute('data-result', 'chosen-wrong');
    await expect(page.getByTestId('choice-1')).toHaveAttribute('data-result', 'correct');
    await expect(page.getByTestId('choice-1')).toContainText('정답');
  });
});

test.describe('가리고 묻기 (5·6·8차시, 7.3)', () => {
  test('5차시: 도·레·미 계이름 3개 다음에 손 번호 3개. 공개하면 정답 줄에 이름이나 번호가 나온다', async ({ page }) => {
    await openCheck(page, 'L05');
    const answers: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.getByTestId('reveal').click();
      answers.push((await page.getByTestId('check-answer').innerText()).replace(/\s+/g, ' '));
      if (i < 5) await page.getByTestId('check-next').click();
    }
    expect(answers).toEqual(['정답: 도', '정답: 레', '정답: 미', '정답: 손 1', '정답: 손 2', '정답: 손 3']);
  });

  test('8차시: 지금 고른 음 쌍의 계이름을 묻는다 (쌍을 바꾸면 따라 바뀐다)', async ({ page }) => {
    await openLesson(page, 'L08');
    await page.getByTestId('pair-picker').click();
    await page.locator('[data-testid^="pair-"]:not([data-testid="pair-picker"])').nth(2).click(); // 미 ↔ 파
    await page.getByTestId('act-check').click();
    await expect(page.getByTestId('check-question')).toHaveText(Q.CONCEAL_NAME);
    expect(await questionCount(page)).toBe(2);
    await page.getByTestId('reveal').click();
    await expect(page.getByTestId('check-answer')).toHaveText('정답: 미');
    await page.getByTestId('check-next').click();
    await page.getByTestId('reveal').click();
    await expect(page.getByTestId('check-answer')).toHaveText('정답: 파');
  });
});

test.describe('이전·다음 문제 (5.8, 6.4)', () => {
  test('버튼: 7차시 네 문제를 차례로 지나고, 첫 문제의 "이전 문제"와 마지막 문제의 "다음 문제"는 자리만 두고 숨긴다', async ({ page }) => {
    await openCheck(page, 'L07');
    const prev = page.getByTestId('check-prev');
    const next = page.getByTestId('check-next');
    expect(await questionNumber(page)).toBe(1);
    await expect(prev, '첫 문제').toBeHidden();
    await expect(prev).toHaveAttribute('data-hidden', 'true');
    await expect(next).toBeVisible();
    const slot = await prev.boundingBox();
    expect(slot, '숨겨도 자리는 둔다').not.toBeNull();

    await next.click();
    expect(await questionNumber(page)).toBe(2);
    await expect(prev).toBeVisible();
    await expect(prev).toHaveText('이전 문제');
    await next.click();
    await next.click();
    expect(await questionNumber(page)).toBe(4);
    await expect(next, '마지막 문제').toBeHidden();
    await expect(prev).toBeVisible();
    await prev.click();
    expect(await questionNumber(page)).toBe(3);
  });

  test('문제가 하나뿐인 차시(2차시)는 이전도 다음도 숨는다', async ({ page }) => {
    await openCheck(page, 'L02');
    expect(await questionCount(page)).toBe(1);
    await expect(page.getByTestId('check-prev')).toBeHidden();
    await expect(page.getByTestId('check-next')).toBeHidden();
  });

  test('키보드·리모컨: PageDown·→ 는 다음, PageUp·← 는 이전. 끝에서는 멈춘다', async ({ page }) => {
    await openCheck(page, 'L07');
    const press = async (key: string, want: number) => {
      await page.keyboard.press(key);
      await expect.poll(() => questionNumber(page), { message: `${key} 뒤` }).toBe(want);
    };
    await press('PageUp', 1); // 첫 문제에서 이전은 그대로
    await press('PageDown', 2);
    await press('ArrowRight', 3);
    await press('PageDown', 4);
    await press('ArrowRight', 4); // 마지막 문제에서 다음은 그대로
    await press('PageUp', 3);
    await press('ArrowLeft', 2);
    await press('ArrowLeft', 1);
  });

  test('수업 화면에서는 PageDown·← → 가 문제를 넘기지 않는다', async ({ page }) => {
    await openLesson(page, 'L07');
    await page.keyboard.press('PageDown');
    await page.getByTestId('act-check').click();
    expect(await questionNumber(page), '수업 화면에서 누른 키는 문제 번호를 바꾸지 않는다').toBe(1);
  });

  test('문제를 옮기면 공개 상태는 문제마다 따로다', async ({ page }) => {
    await openCheck(page, 'L07');
    await page.getByTestId('reveal').click();
    await expect(page.getByTestId('check-answer')).toBeVisible();
    await page.getByTestId('check-next').click();
    await expect(page.getByTestId('check-answer'), '둘째 문제는 아직 가려져 있다').toHaveCount(0);
    expect(await revealText(page)).toBe('정답 보기');
    await page.getByTestId('check-prev').click();
    expect(await revealText(page), '첫 문제는 공개한 채로 남아 있다').toBe('정답 다시 가리기');
  });
});

test.describe('차시에 머무는 동안 기억한다 (5.8)', () => {
  test('확인 → 보기 → 확인: 문제 번호 · 공개 · 고른 답이 그대로다', async ({ page }) => {
    await openCheck(page, 'L07');
    await page.getByTestId('check-next').click(); // Q06
    await page.getByTestId('choice-1').click(); // 손 2
    await page.getByTestId('reveal').click();

    await page.getByTestId('act-look').click();
    await expect(page.getByTestId('check-question')).toBeHidden();
    await page.getByTestId('act-check').click();

    expect(await questionNumber(page)).toBe(2);
    expect(await revealText(page)).toBe('정답 다시 가리기');
    expect(await result(page, 'choice-1')).toBe('chosen-wrong');
    expect(await result(page, 'choice-4')).toBe('correct');
  });

  test('다른 차시를 열면 처음부터 시작하고, 앞 차시로 돌아와도 처음부터다', async ({ page }) => {
    await openCheck(page, 'L07');
    await page.getByTestId('check-next').click();
    await page.getByTestId('reveal').click();
    await page.getByTestId('next-lesson').click(); // 8차시
    await expect(page.getByTestId('lesson-title')).toContainText('8차시');
    await page.getByTestId('act-check').click();
    expect(await questionNumber(page)).toBe(1);
    expect(await revealText(page)).toBe('정답 보기');
    await page.getByTestId('prev-lesson').click(); // 7차시
    await page.getByTestId('act-check').click();
    expect(await questionNumber(page)).toBe(1);
    expect(await revealText(page)).toBe('정답 보기');
  });
});

test.describe('화면 짜임 (4.2·4.3·5.8)', () => {
  /** 영역마다 무대 기준 좌표(배율은 무대 폭에서 직접 구한다: data-scale 은 소수 셋째 자리까지라 1728 무대에서 어긋난다) */
  const regionDocBoxes = (page: Page): Promise<Record<string, Box>> =>
    page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-stage]');
      if (!stage) throw new Error('[data-stage]가 없습니다');
      const s = stage.getBoundingClientRect();
      const scale = s.width / Number(stage.dataset.width);
      const out: Record<string, { x: number; y: number; width: number; height: number }> = {};
      for (const el of document.querySelectorAll('[data-region]')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        out[el.getAttribute('data-region') ?? ''] = { x: (r.x - s.x) / scale, y: (r.y - s.y) / scale, width: r.width / scale, height: r.height / scale };
      }
      return out;
    });

  test('문제 띠 · 그림 · 답 세 영역이 5.8 의 표대로 놓인다', async ({ page }) => {
    await openCheck(page, 'L07');
    const { width, layout } = await stageInfo(page);
    const W = width;
    // 5.8 표: [x, y, 폭, 높이]
    const want: Record<string, [number, number, number, number]> =
      layout === 'wide'
        ? { 'check-question': [40, 100, W - 80, 160], 'check-visual': [40, 280, W - 520, 660], 'check-answers': [W - 456, 280, 416, 660] }
        : { 'check-question': [40, 96, 1360, 150], 'check-visual': [40, 262, 1360, 466], 'check-answers': [40, 744, 1360, 200] };
    const boxes = await regionDocBoxes(page);
    for (const [name, [x, y, w, h]] of Object.entries(want)) {
      expect(boxes[name], `${name} 영역이 있다`).toBeDefined();
      expect(boxes[name].x, `${name} x`).toBeCloseTo(x, 0);
      expect(boxes[name].y, `${name} y`).toBeCloseTo(y, 0);
      expect(boxes[name].width, `${name} 폭`).toBeCloseTo(w, 0);
      expect(boxes[name].height, `${name} 높이`).toBeCloseTo(h, 0);
    }
    // 수업 화면의 악보·건반·지금 패널은 확인 화면에 없다
    for (const name of ['score', 'keyboard', 'now', 'info']) expect(boxes[name], `${name} 영역은 확인 화면에 없다`).toBeUndefined();
  });

  test('열두 차시의 모든 문제(공개 전 · 고른 답 · 공개 뒤): 잘림 0, 영역 겹침 0, 가려진 조작 0, 조작 24개 이하, 글자 크기', async ({ page }) => {
    // 어긋난 곳을 모두 모아서 한 번에 보여 준다(처음 걸리는 곳에서 멈추면 고칠 곳을 하나씩 찾아야 한다)
    const problems: string[] = [];
    for (const id of LESSON_IDS) {
      await openCheck(page, id);
      const total = await questionCount(page);
      for (let i = 0; i < total; i++) {
        const measure = async (state: string) => {
          const where = `${id} 문제 ${i + 1} ${state}`;
          await settle(page);
          // 문제 글은 한 줄이다(50 × 줄 간격 1.45 = 72.5). 두 줄이 되면 좁은 배치의 150 높이 띠에 들어가지 않는다.
          const promptHeight = await page.getByTestId('check-prompt').evaluate((el) => el.clientHeight);
          if (promptHeight > 80) problems.push(`${where}: 문제 글이 두 줄 이상 (높이 ${promptHeight})`);
          for (const c of await clipped(page)) problems.push(`${where}: 잘림 ${c.name} (${c.reason})`);
          for (const o of await overlaps(page)) problems.push(`${where}: 영역 겹침 ${JSON.stringify(o)}`);
          for (const o of await obscuredControls(page)) problems.push(`${where}: 가려진 조작 ${JSON.stringify(o)}`);
          const count = await controlCount(page);
          if (count > 24) problems.push(`${where}: 조작 ${count}개`);
          for (const v of (await measureText(page)).violations) problems.push(`${where}: 글자 크기 ${JSON.stringify(v)}`);
        };
        await measure('공개 전');
        // 첫 선택지(없으면 흰건반 62)를 고른 답으로 표시해 본다: 정답이든 아니든 칸이 넘치지 않아야 한다
        const first = page.getByTestId('choice-0');
        if (await first.count()) await first.click();
        else if (await page.getByTestId('key-62').count()) await page.getByTestId('key-62').click();
        await measure('고른 답');
        await page.getByTestId('reveal').click();
        await measure('공개 뒤');
        if (i < total - 1) await page.getByTestId('check-next').click();
      }
    }
    expect(problems).toEqual([]);
  });

  test('모든 문제에서 문제 띠에 "확인 n / m · k차시"와 문제 글이 있고, 학생용 글자는 30 이상이다', async ({ page }) => {
    for (const id of ['L01', 'L07', 'L12'] as const) {
      await openCheck(page, id);
      const total = await questionCount(page);
      const lessonNumber = Number(id.slice(1));
      for (let i = 0; i < total; i++) {
        await expect(page.getByTestId('check-progress')).toHaveText(`확인 ${i + 1} / ${total} · ${lessonNumber}차시`);
        expect((await questionText(page)).length, `${id} 문제 ${i + 1}의 글`).toBeGreaterThan(20);
        const size = await page.getByTestId('check-prompt').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(size, '문제 글 크기(5.8: 50)').toBe(50);
        if (i < total - 1) await page.getByTestId('check-next').click();
      }
    }
  });
});

test.describe("박 세기의 '들려주기' (3차시, 6.3 · N6-2)", () => {
  /** 판의 지금 칸이 한 번이라도 켜질 때까지(짧게 지나가는 상태라 프레임마다 본다) */
  const sawNowCell = (page: Page) =>
    page.waitForFunction(() => document.querySelector('[data-testid^="board-beat-"][data-current="true"]') !== null, undefined, { polling: 'raf', timeout: 8000 });

  test("'들려주기'는 박 세기 문제에만 있고, 소리를 켜면 한 번 들려주며 판의 지금 칸이 움직인다", async ({ page }) => {
    await countAudio(page);
    await openCheck(page, 'L03');
    await expect(page.getByTestId('play-sample')).toHaveText('들려주기');
    await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', /on|pending/);
    await resetOscillators(page);
    await page.getByTestId('play-sample').click();
    await sawNowCell(page);
    await expect(page.getByTestId('play-sample')).toHaveText('멈추기');
    expect((await audioCounts(page)).oscillators, '시범음').toBeGreaterThanOrEqual(1);
    // 소리를 들려주는 동안에도 정답은 가려져 있다(소리 줄도 공개 뒤에만)
    expect(await visualClues(page)).not.toMatch(/내쉬기/);
    // 다 들려주면 단추가 돌아온다
    await expect(page.getByTestId('play-sample')).toHaveText('들려주기', { timeout: 20_000 });

    await openCheck(page, 'L01');
    await expect(page.getByTestId('play-sample')).toHaveCount(0);
  });

  test('소리를 끄면 소리는 나지 않고 판만 움직인다', async ({ page }) => {
    await countAudio(page);
    await openCheck(page, 'L03');
    await page.getByTestId('sound').click();
    await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', 'off');
    await resetOscillators(page);
    await page.getByTestId('play-sample').click();
    await sawNowCell(page);
    expect((await audioCounts(page)).oscillators).toBe(0);
  });

  test('들려주는 중에 다른 문제로 옮기면 멈추고, 같은 단추를 다시 누르면 멈춘다', async ({ page }) => {
    await openCheck(page, 'L03');
    await page.getByTestId('play-sample').click();
    await sawNowCell(page);
    await page.getByTestId('check-next').click();
    // 곧바로 한 번만 읽는다(다 들려주고 끝난 것이 아니라 옮겨서 멈춘 것을 보려고 기다리지 않는다)
    expect(await page.getByTestId('play-sample').innerText(), '문제를 옮기면 곧바로 멈춘다').toBe('들려주기');
    await page.getByTestId('play-sample').click();
    await expect(page.getByTestId('play-sample')).toHaveText('멈추기');
    await page.getByTestId('play-sample').click();
    await expect(page.getByTestId('play-sample')).toHaveText('들려주기');
  });
});
