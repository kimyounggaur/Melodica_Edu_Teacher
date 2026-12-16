import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Eye, Menu } from 'lucide-react';
import { describe, expect, test } from 'vitest';
import { ActivityButton, type ActivityButtonProps } from '../../src/ui/ActivityButton';
import { Button, type ButtonProps } from '../../src/ui/Button';
import { Chip, type ChipProps } from '../../src/ui/Chip';
import { Notice } from '../../src/ui/Notice';
import type { SegmentedOption } from '../../src/ui/Segmented';
import type { TabItem } from '../../src/ui/Tabs';
import { Toggle, type ToggleProps } from '../../src/ui/Toggle';

// 설계서 4.6·N1-3: 모든 버튼 부품은 label(글자)을 필수로 받는다. 그래서 아이콘만 있는 버튼은 타입 검사(npm run typecheck)에서
// 걸러진다. 아래 `@ts-expect-error`는 "이 줄이 오류여야 한다"는 뜻이라, 누가 label을 선택 속성으로 바꾸면
// 줄이 오류가 아니게 되어 typecheck가 실패한다 — 즉 이 파일의 진짜 시험은 typecheck 단계에서 돈다.

type RequiredKeys<T> = { [K in keyof T]-?: object extends Pick<T, K> ? never : K }[keyof T];
const labelIsRequired = <T extends { label: string }>(): 'label' extends RequiredKeys<T> ? true : never => true as never;

describe('label 필수 (아이콘만 있는 버튼을 타입으로 막기)', () => {
  test('모든 버튼 부품·고르기 칸·탭의 label이 필수 속성이다', () => {
    // 아래 호출은 label이 필수가 아니면 `never`를 true로 돌려주는 자리라 컴파일이 되지 않는다.
    expect([
      labelIsRequired<ButtonProps>(),
      labelIsRequired<ActivityButtonProps>(),
      labelIsRequired<ChipProps>(),
      labelIsRequired<ToggleProps>(),
      labelIsRequired<SegmentedOption<'a'>>(),
      labelIsRequired<TabItem>(),
    ]).toEqual([true, true, true, true, true, true]);
  });

  test('label 없이, children으로, aria-label로 때우는 길이 모두 타입 오류다', () => {
    const ok: ButtonProps = { label: '목차', icon: Menu };
    // @ts-expect-error 아이콘만으로는 버튼을 만들 수 없다
    const iconOnly: ButtonProps = { icon: Menu };
    // @ts-expect-error aria-label로 이름만 붙이는 길도 막혀 있다(보이는 글자가 있어야 한다)
    const ariaOnly: ButtonProps = { icon: Menu, 'aria-label': '목차' };
    // @ts-expect-error children에 아이콘만 넣는 길도 막혀 있다
    const withChildren: ButtonProps = { label: '목차', children: 'x' };
    // @ts-expect-error 활동 버튼은 상태 줄도 필수다(6.1의 표: 상태마다 글이 있다)
    const noStatus: ActivityButtonProps = { label: '보기', state: 'idle', icon: Eye };
    // @ts-expect-error 칩은 골랐는지(selected)가 필수다 — 체크 아이콘으로 알려야 해서
    const noSelected: ChipProps = { label: '도' };
    expect([ok, iconOnly, ariaOnly, withChildren, noStatus, noSelected]).toHaveLength(6);
  });
});

describe('부품이 그리는 것(서버 렌더)', () => {
  test('Button: 글자는 span에, 아이콘은 숨김 처리, 바탕·크기가 data 속성으로', () => {
    const html = renderToStaticMarkup(createElement(Button, { label: '정지', icon: Menu, tone: 'stop', size: 'footer' }));
    expect(html).toContain('<span>정지</span>');
    expect(html).toMatch(/aria-hidden="true"/);
    expect(html).toContain('data-tone="stop"');
    expect(html).toContain('data-size="footer"');
    expect(html).toContain('type="button"'); // 폼 안에서 저절로 제출되지 않는다
    expect(html).not.toContain('aria-label');
  });

  test('Button: 펼침 화살표는 글자 오른쪽에, 아이콘은 글자 왼쪽에 온다', () => {
    const html = renderToStaticMarkup(createElement(Button, { label: '빠르기', icon: Menu, disclosure: true }));
    const label = html.indexOf('<span>빠르기</span>');
    const icons = [...html.matchAll(/<svg/g)].map((m) => m.index ?? -1);
    expect(icons).toHaveLength(2);
    expect(icons[0]).toBeLessThan(label);
    expect(icons[1]).toBeGreaterThan(label);
  });

  test('ActivityButton: 이름 줄과 상태 줄이 둘 다 글자이고 data-state를 갖는다', () => {
    for (const state of ['idle', 'current', 'running', 'paused'] as const) {
      const html = renderToStaticMarkup(createElement(ActivityButton, { label: '손연습', statusLine: '소리 없이', state, icon: Eye }));
      expect(html).toContain(`data-state="${state}"`);
      expect(html).toContain('<span>손연습</span>');
      expect(html).toContain('소리 없이');
    }
  });

  test('Chip: 학생용 글자 표시, aria-pressed, 고르면 체크가 붙는다', () => {
    const off = renderToStaticMarkup(createElement(Chip, { label: '미', selected: false }));
    const on = renderToStaticMarkup(createElement(Chip, { label: '미', selected: true }));
    expect(off).toContain('data-audience="student"');
    expect(off).toContain('aria-pressed="false"');
    expect(off).not.toContain('<svg');
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain('<svg');
  });

  test('Toggle: role=switch와 aria-checked, 글자가 스위치 옆에 있다', () => {
    const html = renderToStaticMarkup(createElement(Toggle, { label: '계이름 가리기', checked: true, onCheckedChange: () => undefined }));
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('<span>계이름 가리기</span>');
  });

  test('Notice: 메시지가 없어도 알림 자리는 남아 있고 aria-live=polite다', () => {
    const empty = renderToStaticMarkup(createElement(Notice, { message: null }));
    const full = renderToStaticMarkup(createElement(Notice, { message: '소리를 켤 수 없어요. 스피커 연결을 확인해 주세요.' }));
    for (const html of [empty, full]) {
      expect(html).toContain('data-testid="notice"');
      expect(html).toContain('aria-live="polite"');
    }
    expect(full).toContain('스피커 연결');
  });
});
