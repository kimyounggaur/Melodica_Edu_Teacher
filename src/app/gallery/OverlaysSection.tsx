import { useState } from 'react';
import { BookOpen, Gauge, MessageSquare, Settings } from 'lucide-react';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Notice } from '../../ui/Notice';
import { Popover } from '../../ui/Popover';
import { Segmented } from '../../ui/Segmented';
import { Tabs } from '../../ui/Tabs';
import { Toggle } from '../../ui/Toggle';
import { Cell, Row } from './layout';

/** 설정 대화상자의 탭 다섯 개(설계서 5.10)와 같은 이름. 고른 탭의 내용은 짧은 글 */
const SETTING_TABS = [
  { value: 'display', label: '표시', testId: 'gallery-tab-display', panel: '대비, 모션 줄이기, TV 가장자리 여백, 전체화면, 숫자키 안내를 정합니다.' },
  { value: 'sound', label: '소리', testId: 'gallery-tab-sound', panel: '음량, 박자 소리 크기, 화면 늦추기를 정합니다.' },
  { value: 'input', label: '조작', testId: 'gallery-tab-input', panel: 'Ctrl 낮은 옥타브와 단축키 표를 봅니다.' },
  { value: 'instrument', label: '악기', testId: 'gallery-tab-instrument', panel: '실제 악기의 음역을 고릅니다.' },
  { value: 'data', label: '자료', testId: 'gallery-tab-data', panel: '백업 내보내기와 가져오기, 기본값으로 되돌리기, 라이선스를 봅니다.' },
] as const;

const LONG_BODY = [
  '대화상자 본문은 글자 24입니다. 본문이 길면 이 영역만 세로로 스크롤되고, 제목과 닫기 버튼은 그 자리에 남습니다.',
  '대화상자는 무대 안(80, 60, 폭 W−160, 높이 960)에 그려집니다. 그래서 창 크기가 달라져도 무대와 함께 줄고 커집니다.',
  'Esc 키나 오른쪽 위의 닫기 버튼, 바깥을 누르면 닫히고, 닫으면 초점이 이 대화상자를 연 버튼으로 돌아갑니다.',
  '쉬고, 반복하고, 천천히. 한 번에 한 가지씩 익힙니다.',
];

function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button label="대화상자 열기" icon={MessageSquare} onClick={() => setOpen(true)} data-testid="demo-dialog-open" />
      <Dialog open={open} onOpenChange={setOpen} title="대화상자 예시" testId="gallery-dialog">
        {Array.from({ length: 6 }, (_, round) => LONG_BODY.map((text, i) => <p key={`${round}-${i}`} className="mb-4">{text}</p>))}
      </Dialog>
    </>
  );
}

function PopoverDemo() {
  const [tempo, setTempo] = useState<'60' | '70' | '80'>('60');
  const [countIn, setCountIn] = useState(true);
  return (
    <Popover label="빠르기" icon={Gauge} triggerTestId="demo-popover-trigger" contentTestId="demo-popover">
      <div className="flex flex-col gap-4">
        <Segmented
          aria-label="빠르기"
          value={tempo}
          onValueChange={setTempo}
          options={[
            { value: '60', label: '60' },
            { value: '70', label: '70' },
            { value: '80', label: '80' },
          ]}
        />
        <Toggle label="예비박" checked={countIn} onCheckedChange={setCountIn} />
      </div>
    </Popover>
  );
}

/** 부품 모음 3/4 — 대화상자 · 펼침 · 탭 · 알림 */
export function OverlaysSection() {
  return (
    <>
      <Row title="대화상자" note="무대 안 (80, 60, W−160 × 960). 제목 30 · 본문 24(스크롤) · 닫기 · Esc" testId="row-dialog">
        <Cell state="누르면 열린다">
          <DialogDemo />
        </Cell>
      </Row>
      <Row title="펼침 버튼" note="보통 버튼 + 아래 화살표. 누르면 바로 아래에 펼치고, Esc·바깥 클릭으로 닫힌다" testId="row-popover">
        <Cell state="누르면 펼친다">
          <PopoverDemo />
        </Cell>
      </Row>
      <Row title="탭" note="화살표 키로 옮긴다. 고른 탭은 굵은 글자 + 아래 막대" testId="row-tabs">
        <div className="w-[760px]" data-testid="demo-tabs">
          <Tabs
            aria-label="설정 항목"
            tabs={SETTING_TABS.map((tab) => ({
              ...tab,
              icon: tab.value === 'display' ? Settings : undefined,
              panel: <p className="text-[length:var(--fs-button)] text-ink">{tab.panel}</p>,
            }))}
          />
        </div>
      </Row>
      <Row title="알림" note="위 줄의 차시 제목 자리에 4초. 학생 화면을 가리지 않는다(aria-live=polite)" stacked testId="row-notice">
        <div className="flex h-20 w-full items-center justify-between gap-6 rounded-xl bg-header px-6 text-header-ink">
          <Notice message="소리를 켤 수 없어요. 스피커 연결을 확인해 주세요." />
          <div className="flex gap-3">
            <Button label="목차" icon={BookOpen} tone="dark" size="header" data-testid="demo-header-contents" />
            <Button label="설정" icon={Settings} tone="dark" size="header" data-testid="demo-header-settings" />
          </div>
        </div>
      </Row>
    </>
  );
}
