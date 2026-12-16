// 시작 화면 (설계서 5.1): 왼쪽 열(앱 이름·'수업 시작'·'1차시부터'·상태 카드·아래 버튼)과 오른쪽 차시 고르기.
//  · 자리는 설계서 5.1 의 표(넓은 배치 / 좁은 배치)대로 무대 좌표에 놓는다.
//  · '수업 시작'과 차시 버튼은 startLesson 한 곳을 부른다(소리 깨우기 → 전체화면 → 차시 열기를 한 번의 클릭 안에서).
//  · 새 버전 알림(시작 화면에서만)과 오프라인 상태는 N8-1 의 updateStore 에서 온다.
import { useState } from 'react';
import { content, lessonById, type LessonId } from '../../content';
import { FIRST_LESSON } from '../../storage/shapes';
import { useStage } from '../../stage/stageContext';
import { currentSoundState } from '../../state/playbackControl';
import { SESSION_KEY, useSession } from '../../state/sessionStore';
import { readV1 } from '../../storage/v1Import';
import { useSettings } from '../../state/settingsStore';
import { useLesson } from '../../state/lessonStore';
import { offlineLine, useUpdate } from '../../state/updateStore';
import { useAudioStatus } from '../../state/audioStatus';
import { Button } from '../../ui/Button';
import { LessonDialogs } from '../lesson/LessonDialogs';
import { useFullscreen } from '../lesson/useFullscreen';
import { HelpDialog } from './HelpDialog';
import { UpdateBanner } from './UpdateBanner';
import { LessonGrid } from './LessonGrid';
import { startLesson } from './startActions';

const SOUND_LINE = { on: "소리: 켬 — '수업 시작'을 누르면 준비돼요", pending: '소리: 켬 — 준비하는 중이에요', off: '소리: 끔', unavailable: '소리: 이 브라우저에서는 쓸 수 없어요' } as const;

/** 저장된 지난번 차시가 있는가(처음 방문이면 없다). 1.x 에서 막 넘어온 컴퓨터는 2.0 저장값이 아직 없어도 1.x 가 남긴 지난 차시가 있으면 '있다' */
const hasSavedLesson = (): boolean => {
  try {
    return localStorage.getItem(SESSION_KEY) !== null || readV1(localStorage).session !== null;
  } catch {
    return false;
  }
};

export function StartScreen() {
  const { width, layout } = useStage();
  const wide = layout === 'wide';
  const lastId = useSession((s) => s.lessonId);
  useSettings((s) => s.soundOn);
  useAudioStatus((s) => s.status);
  const offline = useUpdate((s) => s.offline);
  const [helpOpen, setHelpOpen] = useState(false);
  const fullscreen = useFullscreen();
  const saved = hasSavedLesson();
  const last = lessonById(lastId);

  const left = wide ? 120 : 80;
  const leftWidth = wide ? 560 : 520;
  const gridLeft = wide ? 760 : 640;
  const y = wide ? { start: 300, first: 470, status: 580 } : { start: 280, first: 450, status: 560 };
  const pick = (id: LessonId) => void startLesson(id);
  const sound = currentSoundState();

  return (
    <div className="st-root" data-testid="start-screen">
      <div className="st-left" style={{ left, width: leftWidth, top: wide ? 120 : 100 }}>
        <h1 className="st-app-name">멜로디카 클래스</h1>
        <p className="st-subtitle">{`교사용 멜로디카 수업 화면 · ${content.version}`}</p>
      </div>
      <button type="button" className="st-start" data-testid="start-lesson" style={{ left, width: leftWidth, top: y.start }} onClick={() => pick(last.id)}>
        <span className="st-start-main">수업 시작</span>
        <span className="st-start-sub">{`${saved ? '이어서' : '처음 시작'}: ${last.number}차시 · ${last.title}`}</span>
      </button>
      {saved && lastId !== FIRST_LESSON && (
        <Button className="st-first" label="1차시부터" data-testid="start-first" style={{ left, width: leftWidth, top: y.first }} onClick={() => pick(FIRST_LESSON)} />
      )}
      <div className="st-status" data-testid="start-status" style={{ left, width: leftWidth, top: y.status }}>
        <p data-testid="start-sound">{SOUND_LINE[sound]}</p>
        <p data-testid="start-offline">{`오프라인: ${offlineLine(offline, content.version)}`}</p>
        <p>학습용 합성음 · 오른손 기준 · 고정도법</p>
      </div>
      <UpdateBanner left={left} width={leftWidth} top={800} />
      <div className="st-bottom" style={{ left, width: leftWidth }}>
        <Button label="설정" data-testid="start-settings" onClick={() => useLesson.getState().openDialog('settings')} />
        <Button label="사용 안내" data-testid="help" onClick={() => setHelpOpen(true)} />
        <Button label={fullscreen.active ? '전체화면 끝' : '전체화면'} data-testid="start-fullscreen" onClick={fullscreen.toggle} />
      </div>
      <LessonGrid
        className="st-picker"
        style={{ left: gridLeft, width: width - 80 - gridLeft }}
        columns={wide ? 3 : 2}
        lastId={saved ? lastId : null}
        onPick={pick}
      />
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <LessonDialogs />
    </div>
  );
}
