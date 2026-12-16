// 시작 화면 (설계서 5.1, 'C 미니멀 런처'): 위에서 아래로 한 줄기.
//   머리줄(앱 이름 · 사용 안내 · 설정 · 전체화면) → 지난번에 한 차시(이름 · 목표 · 건반 그림) → 큰 '수업 시작' → '다음 차시로' · '다른 차시 고르기' → 아래 상태줄(소리 · 오프라인 · 수업 기준).
//  · '수업 시작'과 차시 버튼은 startLesson 한 곳을 부른다(소리 깨우기 → 전체화면 → 차시 열기를 한 번의 클릭 안에서).
//  · 나머지 차시는 '다른 차시 고르기' 시트에 있다. 처음 쓰는 컴퓨터(저장된 것 없음)는 1차시를 '처음 시작'으로 보이고 '다음 차시로'는 없다.
//  · 새 버전 알림(시작 화면에서만)과 오프라인 상태는 N8-1 의 updateStore 에서 온다.
import { useState } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import type { LessonId } from '../../content';
import { useStage } from '../../stage/stageContext';
import { SESSION_KEY, useSession } from '../../state/sessionStore';
import { readV1 } from '../../storage/v1Import';
import { useSettings } from '../../state/settingsStore';
import { Button } from '../../ui/Button';
import { PartIcon } from '../../ui/PartIcon';
import { LessonDialogs } from '../lesson/LessonDialogs';
import { useFullscreen } from '../lesson/useFullscreen';
import { HelpDialog } from './HelpDialog';
import { KeyboardThumb } from './KeyboardThumb';
import { LessonSheet } from './LessonSheet';
import { StartFooter } from './StartFooter';
import { StartHeader } from './StartHeader';
import { TitleText } from './TitleText';
import { UpdateBanner } from './UpdateBanner';
import { heroOf } from './startModel';
import { startLesson } from './startActions';

/** 저장된 지난번 차시가 있는가(처음 방문이면 없다). 1.x 에서 막 넘어온 컴퓨터는 2.0 저장값이 아직 없어도 1.x 가 남긴 지난 차시가 있으면 '있다' */
const hasSavedLesson = (): boolean => {
  try {
    return localStorage.getItem(SESSION_KEY) !== null || readV1(localStorage).session !== null;
  } catch {
    return false;
  }
};

export function StartScreen() {
  const { layout } = useStage();
  const lastId = useSession((s) => s.lessonId);
  const soundOn = useSettings((s) => s.soundOn);
  const fullscreenOnStart = useSettings((s) => s.fullscreenOnStart);
  const fullscreenActive = useFullscreen().active;
  const [helpOpen, setHelpOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const saved = hasSavedLesson();
  const hero = heroOf({ saved, lastId, soundOn, fullscreenOnStart, fullscreenActive });
  const pick = (id: LessonId) => void startLesson(id);
  const next = hero.next;

  return (
    <div className="st-root" data-testid="start-screen" data-layout={layout}>
      <StartHeader onHelp={() => setHelpOpen(true)} />
      <UpdateBanner />
      <main className="st-main">
        <p className="st-chip" data-testid="start-chip">{hero.chip}</p>
        <h2 className="st-title" data-testid="start-title"><TitleText text={hero.lesson.title} /></h2>
        <p className="st-objective" data-testid="start-objective">{hero.lesson.objective}</p>
        <KeyboardThumb lesson={hero.lesson} />
        <button type="button" className="ui-ctl st-start" data-testid="start-lesson" data-tone="primary" onClick={() => pick(hero.lesson.id)}>
          <PartIcon icon={Play} size={56} className="st-start-icon" />
          <span className="st-start-text">
            <span className="st-start-main">수업 시작</span>
            <span className="st-start-sub" data-testid="start-sub">{hero.sub}</span>
          </span>
        </button>
        <div className="st-secondary">
          {next && <Button className="st-sec-btn" label={`다음 차시로 · ${next.number}차시`} icon={ArrowRight} data-testid="start-next" onClick={() => pick(next.id)} />}
          <Button className="st-sec-btn" label="다른 차시 고르기" disclosure aria-haspopup="dialog" data-testid="start-pick" onClick={() => setSheetOpen(true)} />
        </div>
        {!saved && <p className="st-hint" data-testid="start-hint">다른 컴퓨터에서 쓰던 기록이 있다면 설정 › 자료에서 백업을 가져올 수 있어요.</p>}
      </main>
      <StartFooter />
      <LessonSheet open={sheetOpen} onOpenChange={setSheetOpen} lastId={saved ? lastId : null} onPick={(id) => { setSheetOpen(false); pick(id); }} />
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <LessonDialogs />
    </div>
  );
}
