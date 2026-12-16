// 설정 대화상자 (설계서 5.10): 탭 5개(표시·소리·조작·악기·자료). 바꾸면 바로 저장·적용한다.
// 대화상자를 연 동안 재생은 일시정지돼 있다(위 줄 '설정' 버튼이 연다). 시작 화면의 '설정'도 같은 대화상자를 연다.
import { Database, Eye, Keyboard, Music, Volume2 } from 'lucide-react';
import { useLesson } from '../../state/lessonStore';
import { Dialog } from '../../ui/Dialog';
import { Tabs } from '../../ui/Tabs';
import { DataTab } from './tabs/DataTab';
import { DisplayTab } from './tabs/DisplayTab';
import { InputTab } from './tabs/InputTab';
import { InstrumentTab } from './tabs/InstrumentTab';
import { SoundTab } from './tabs/SoundTab';

const TABS = [
  { value: 'display', label: '표시', icon: Eye, testId: 'tab-display', panel: <DisplayTab /> },
  { value: 'sound', label: '소리', icon: Volume2, testId: 'tab-sound', panel: <SoundTab /> },
  { value: 'input', label: '조작', icon: Keyboard, testId: 'tab-input', panel: <InputTab /> },
  { value: 'instrument', label: '악기', icon: Music, testId: 'tab-instrument', panel: <InstrumentTab /> },
  { value: 'data', label: '자료', icon: Database, testId: 'tab-data', panel: <DataTab /> },
] as const;

export function SettingsDialog() {
  const open = useLesson((s) => s.dialog === 'settings');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && useLesson.getState().closeDialog()} title="설정" testId="settings-dialog">
      <Tabs tabs={TABS} aria-label="설정 항목" defaultValue="display" />
    </Dialog>
  );
}
