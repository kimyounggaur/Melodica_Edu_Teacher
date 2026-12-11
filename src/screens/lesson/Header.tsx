// 수업 화면의 위 줄 (설계서 5.2): 목차 · 단원·차시 제목(알림이 오면 4초 동안 알림) · 이전/다음 차시 · 메모 · 설정 · 전체화면.
// 버튼 자리는 barLayout 의 표 그대로다. 이전·다음 차시는 맨 앞·맨 뒤 차시에서 그리지 않을 뿐 자리는 비워 둔다.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { content, type Lesson } from '../../content';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { useStage } from '../../stage/stageContext';
import { applyChange, openLesson } from '../../state/playbackControl';
import { useLesson } from '../../state/lessonStore';
import { headerSlots, nextLabel, prevLabel, type Slot } from './barLayout';
import { useFullscreen } from './useFullscreen';

/** 알림이 제목 자리에 머무는 시간 (4.9) */
export const NOTICE_MS = 4000;

/** 글꼴이 내려받아질 때마다 1씩 늘어나는 수. 처음 그릴 때는 대체 글꼴로 재게 될 수 있어서, 글꼴이 바뀐 뒤에 제목 폭을 다시 잰다 */
function useFontEpoch(): number {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts) return;
    const bump = () => setEpoch((n) => n + 1);
    void fonts.ready.then(bump);
    fonts.addEventListener('loadingdone', bump);
    return () => fonts.removeEventListener('loadingdone', bump);
  }, []);
  return epoch;
}

const place = (slot: Slot): CSSProperties => ({ left: slot.x, width: slot.width });

/** 이웃 차시. 맨 앞·맨 뒤는 null */
function neighbors(id: Lesson['id']): { prev: Lesson['id'] | null; next: Lesson['id'] | null } {
  const index = content.lessons.findIndex((l) => l.id === id);
  return { prev: content.lessons[index - 1]?.id ?? null, next: content.lessons[index + 1]?.id ?? null };
}

/**
 * 제목 두 줄: 단원 이름(작게) / "7차시 · 제목". 제목 자리에 한 줄로 들어가지 않으면 짧은 제목(shortTitle)으로 바꾼다(5.2).
 * 차시·자리 폭·글꼴이 바뀌면 key 가 바뀌어 긴 제목부터 다시 잰다. 알림이 와서 가려진 동안에도 자리는 그대로(visibility)라 잴 수 있다.
 */
function LessonTitle({ lesson, hidden }: { lesson: Lesson; hidden: boolean }) {
  const unit = content.units.find((u) => u.id === lesson.unitId);
  const line = useRef<HTMLSpanElement>(null);
  const [short, setShort] = useState(false);
  useLayoutEffect(() => {
    const el = line.current;
    if (el && el.scrollWidth > el.clientWidth) setShort(true);
  }, []);
  return (
    <div className="lh-lesson" data-testid="lesson-title" style={hidden ? { visibility: 'hidden' } : undefined}>
      <span className="lh-unit">{unit?.title}</span>
      <span ref={line} className="lh-name">{`${lesson.number}차시 · ${short ? lesson.shortTitle : lesson.title}`}</span>
    </div>
  );
}

/** 알림은 4초 뒤에 지운다. 새 알림이 오면 이전 알림의 타이머는 버린다 */
function useNoticeTimer(id: number | undefined) {
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => useLesson.getState().clearNotice(id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id]);
}

export function Header({ lesson }: { lesson: Lesson }) {
  const { width, layout } = useStage();
  const slots = headerSlots(width, layout);
  const notice = useLesson((s) => s.notice);
  const memoOpen = useLesson((s) => s.memoOpen);
  const { active: fullscreen, toggle: toggleFullscreen } = useFullscreen();
  const { prev, next } = neighbors(lesson.id);
  useNoticeTimer(notice?.id);
  const fontEpoch = useFontEpoch();

  const openDialog = (id: 'contents' | 'settings') => {
    applyChange('overlay');
    useLesson.getState().openDialog(id);
  };
  const toggleMemo = () => {
    if (!memoOpen) applyChange('overlay');
    useLesson.getState().setMemoOpen(!memoOpen);
  };

  return (
    <>
      <Button className="lh-btn" label="목차" tone="dark" size="header" style={place(slots.contents)} data-testid="contents" onClick={() => openDialog('contents')} />
      <div className="lh-slot" style={place(slots.title)}>
        <LessonTitle key={`${lesson.id}:${slots.title.width}:${fontEpoch}`} lesson={lesson} hidden={notice !== null} />
        <Notice message={notice?.text ?? null} className="lh-notice" />
      </div>
      {prev && <Button className="lh-btn" label={prevLabel(layout)} tone="dark" size="header" style={place(slots.prev)} data-testid="prev-lesson" onClick={() => openLesson(prev)} />}
      {next && <Button className="lh-btn" label={nextLabel(layout)} tone="dark" size="header" style={place(slots.next)} data-testid="next-lesson" onClick={() => openLesson(next)} />}
      <Button className="lh-btn" label={memoOpen ? '메모 닫기' : '메모'} tone="dark" size="header" style={place(slots.memo)} data-testid="memo" aria-expanded={memoOpen} onClick={toggleMemo} />
      <Button className="lh-btn" label="설정" tone="dark" size="header" style={place(slots.settings)} data-testid="settings" onClick={() => openDialog('settings')} />
      <Button className="lh-btn" label={fullscreen ? '전체화면 끝' : '전체화면'} tone="dark" size="header" style={place(slots.fullscreen)} data-testid="fullscreen" onClick={toggleFullscreen} />
    </>
  );
}
