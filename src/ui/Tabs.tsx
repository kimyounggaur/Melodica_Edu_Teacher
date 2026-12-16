import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Tabs as RadixTabs } from 'radix-ui';
import { PartIcon } from './PartIcon';

export type TabItem = {
  value: string;
  /** 탭 글자. 필수 */
  label: string;
  icon?: LucideIcon;
  /** 탭 버튼의 data-testid (설정 대화상자: tab-display 등) */
  testId?: string;
  panelTestId?: string;
  panel: ReactNode;
};

export type TabsProps = {
  tabs: readonly TabItem[];
  /** 탭 줄의 이름(화면 읽기 프로그램용). 예: "설정 항목" */
  'aria-label': string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
};

/** 탭 (설계서 4.6·5.10 설정): Radix Tabs. 화살표 키로 옮기고, 고른 탭은 굵은 글자 + 아래 막대(색만으로 알리지 않음). */
export function Tabs({ tabs, value, defaultValue, onValueChange, className, ...rest }: TabsProps) {
  return (
    <RadixTabs.Root
      value={value}
      defaultValue={value === undefined ? (defaultValue ?? tabs[0]?.value) : undefined}
      onValueChange={onValueChange}
      className={className}
    >
      <RadixTabs.List aria-label={rest['aria-label']} className="ui-tabs-list">
        {tabs.map((tab) => (
          <RadixTabs.Trigger key={tab.value} value={tab.value} data-testid={tab.testId} className="ui-ctl ui-tab">
            {tab.icon && <PartIcon icon={tab.icon} />}
            <span>{tab.label}</span>
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((tab) => (
        <RadixTabs.Content key={tab.value} value={tab.value} data-testid={tab.panelTestId} className="ui-tabs-panel">
          {tab.panel}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
