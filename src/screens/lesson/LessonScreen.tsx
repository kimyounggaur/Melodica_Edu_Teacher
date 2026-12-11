// 수업 화면 (설계서 5.2~5.8의 틀). 영역은 4.2·4.3의 자리에만 놓고, 위 줄·아래 줄과 키보드·대화상자를 잇는다.
// 카드와 지금 패널의 속(악보·건반·지금 음)은 N4-3, 확인 화면의 속은 N6 에서 채운다 — 지금은 자리만 있는 카드다.
import { useEffect } from 'react';
import { lessonById } from '../../content';
import { currentAudio } from '../../engine';
import { Region } from '../../stage/Region';
import type { RegionName } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { wakeAudio } from '../../state/audioStatus';
import { selectScreen, useLesson } from '../../state/lessonStore';
import { useSession } from '../../state/sessionStore';
import { useSettings } from '../../state/settingsStore';
import { Footer } from './Footer';
import { Header } from './Header';
import { LessonDialogs } from './LessonDialogs';
import { useLessonKeys } from './useLessonKeys';

/**
 * 무대 어디든 처음 누르면 소리 장치를 깨운다(6.7). 막히면 조용히 넘어가고(알림은 소리를 켜는 단추·시작 단추가 낸다),
 * 이미 깨어 있으면 아무것도 하지 않는다. 대화상자·펼침도 무대 안에 그려지므로 같은 창 이벤트로 받는다.
 */
function useWakeAudioOnPointer() {
  useEffect(() => {
    const wake = () => {
      if (useSettings.getState().soundOn && currentAudio()?.state !== 'running') void wakeAudio();
    };
    window.addEventListener('pointerdown', wake, true);
    return () => window.removeEventListener('pointerdown', wake, true);
  }, []);
}

/** 영역 하나를 채울 카드(자리만 있음) */
function Slot({ name, text, tone = 'card' }: { name: RegionName; text: string; tone?: 'card' | 'now' }) {
  return (
    <Region name={name} className="ls-card" data-tone={tone}>
      {text}
    </Region>
  );
}

export function LessonScreen() {
  const { layout } = useStage();
  const lessonId = useSession((s) => s.lessonId);
  const screen = useLesson(selectScreen);
  useLessonKeys();
  useWakeAudioOnPointer();
  if (screen === 'start') return null;
  const lesson = lessonById(lessonId);
  return (
    <>
      <Region name="header" className="lh-bar" data-screen={screen}>
        <Header lesson={lesson} />
      </Region>
      {screen === 'check' ? (
        <>
          <Slot name="check-question" text="확인 문제 · 준비 중" />
          <Slot name="check-visual" text="그림 · 준비 중" />
          <Slot name="check-answers" text="선택지 · 준비 중" tone="now" />
        </>
      ) : (
        <>
          <Slot name="score" text="악보 카드 · 준비 중" />
          <Slot name="keyboard" text="건반 카드 · 준비 중" />
          {layout === 'wide' ? <Slot name="now" text="지금 패널 · 준비 중" tone="now" /> : <Slot name="info" text="정보 띠 · 준비 중" tone="now" />}
        </>
      )}
      <Region name="footer" className="lf-bar">
        <Footer lesson={lesson} screen={screen} />
      </Region>
      <LessonDialogs />
    </>
  );
}
