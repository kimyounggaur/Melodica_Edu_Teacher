import type { ReactNode } from 'react';

/** 상태 억지로 보이기: 부품 모음 화면에서만 쓴다(ui.css 의 data-demo-state). 포커스·마우스 올림·누름은 실제로는 사람이 만들기 때문. */
export const DEMO_STATES = [
  { id: 'normal', label: '보통', attrs: {} },
  { id: 'hover', label: '마우스 올림', attrs: { 'data-demo-state': 'hover' } },
  { id: 'focus', label: '포커스', attrs: { 'data-demo-state': 'focus' } },
  { id: 'pressed', label: '누름 중', attrs: { 'data-demo-state': 'pressed' } },
] as const;

/**
 * 부품 모음의 한 줄: 왼쪽에 부품 이름과 규칙, 오른쪽에 상태별 칸.
 * stacked: 이름과 규칙을 위에 한 줄로 두고 칸들이 전체 폭을 쓴다(음악 기호처럼 칸이 많고 넓은 줄)
 */
export function Row({ title, note, testId, stacked = false, children }: { title: string; note?: string; testId?: string; stacked?: boolean; children: ReactNode }) {
  const heading = (
    <div className={stacked ? 'flex flex-wrap items-baseline gap-x-5' : undefined}>
      <h2 className="text-[length:var(--fs-state-line)] leading-tight font-bold text-ink">{title}</h2>
      {note && <p className={`${stacked ? '' : 'mt-1 '}text-[length:var(--fs-caption)] leading-snug text-ink-2`}>{note}</p>}
    </div>
  );
  return (
    <section
      data-testid={testId}
      className={`border-b-2 border-line py-5 ${stacked ? 'flex flex-col gap-4' : 'grid grid-cols-[230px_1fr] items-start gap-x-8'}`}
    >
      {heading}
      <div className="flex flex-wrap items-start gap-x-8 gap-y-5">{children}</div>
    </section>
  );
}

/** 상태 이름표가 붙은 칸. dark: 위 줄처럼 어두운 바탕 위에 놓는다(그 바탕에서의 포커스 고리를 보려고) */
export function Cell({ state, dark = false, children }: { state: string; dark?: boolean; children: ReactNode }) {
  return (
    <figure className="m-0 flex flex-col items-start gap-2">
      <div className={dark ? 'rounded-xl bg-header p-4' : 'p-2'}>{children}</div>
      <figcaption className="text-[length:var(--fs-caption)] text-ink-2">{state}</figcaption>
    </figure>
  );
}
