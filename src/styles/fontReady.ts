/** 내장 글꼴을 부르는 문장(CSS font 약식). 굵기 400·700 두 가지를 미리 불러 둔다(가변 글꼴 한 파일). */
export const APP_FONT_LOADS = ['400 1em "Noto Sans KR App"', '700 1em "Noto Sans KR App"'] as const;

/** 글꼴을 기다리는 가장 긴 시간(밀리초). 이 시간이 지나면 기기 글꼴로라도 화면을 보여 준다. */
export const FONT_WAIT_MS = 3000;

/** 테스트에서 가짜로 바꿔 끼울 수 있도록 FontFaceSet 중 쓰는 부분만 적은 모양 */
export type FontLoader = { load(font: string): Promise<unknown> };

/**
 * 내장 글꼴이 준비될 때까지 기다린다(최대 FONT_WAIT_MS).
 * 글자가 기기 글꼴로 먼저 나왔다가 바뀌는 깜박임을 막으려는 것이라, 글꼴을 못 받아도 화면은 보여 준다.
 * 글꼴 불러오기가 실패해도 오류를 밖으로 내지 않는다.
 */
export async function waitForAppFont(fonts: FontLoader, timeoutMs: number = FONT_WAIT_MS): Promise<'loaded' | 'timeout' | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  const loaded = Promise.all(APP_FONT_LOADS.map((font) => fonts.load(font))).then(
    () => 'loaded' as const,
    () => 'failed' as const,
  );
  try {
    return await Promise.race([loaded, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
