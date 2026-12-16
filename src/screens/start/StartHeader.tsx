// 시작 화면 머리줄 (설계서 5.1): 왼쪽에 앱 이름과 "교사용 · 버전", 오른쪽에 '사용 안내'·'설정'·'전체화면'. 모두 글자가 있는 버튼이다.
import { CircleHelp, Maximize, Minimize, SlidersHorizontal } from 'lucide-react';
import { content } from '../../content';
import { useLesson } from '../../state/lessonStore';
import { Button } from '../../ui/Button';
import { useFullscreen } from '../lesson/useFullscreen';

export function StartHeader({ onHelp }: { onHelp: () => void }) {
  const fullscreen = useFullscreen();
  return (
    <header className="st-header">
      <div className="st-brand">
        <h1 className="st-app-name">멜로디카 클래스</h1>
        <span className="st-version" data-testid="start-version">{`교사용 · ${content.version}`}</span>
      </div>
      <div className="st-header-buttons">
        <Button label="사용 안내" icon={CircleHelp} size="header" data-testid="help" onClick={onHelp} />
        <Button label="설정" icon={SlidersHorizontal} size="header" data-testid="start-settings" onClick={() => useLesson.getState().openDialog('settings')} />
        <Button label={fullscreen.active ? '전체화면 끝' : '전체화면'} icon={fullscreen.active ? Minimize : Maximize} size="header" data-testid="start-fullscreen" onClick={fullscreen.toggle} />
      </div>
    </header>
  );
}
