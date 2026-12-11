// 수업 화면의 아래 줄 (설계서 5.3·6.1): 활동 버튼 다섯 · 정지 · 빠르기 · 소리. 확인 화면에서는 정지·빠르기를 숨긴다(C4).
// 버튼 자리는 barLayout 의 표 그대로고, 무엇을 할지는 playbackControl(→ state/activity.ts 의 표)이 정한다. 여기는 그리기만 한다.
import type { CSSProperties } from 'react';
import { CircleCheck, Eye, Hand, Music, Square, Volume2, type LucideIcon } from 'lucide-react';
import { checkItemCount, type Lesson } from '../../content';
import type { Activity } from '../../engine';
import { ActivityButton } from '../../ui/ActivityButton';
import { Button } from '../../ui/Button';
import { useStage } from '../../stage/stageContext';
import { activityButtons } from '../../state/activityState';
import { lessonCommands } from '../../state/lessonInput';
import { useLesson, type Screen } from '../../state/lessonStore';
import { pressActivityButton } from '../../state/playbackControl';
import { footerSlots, type Slot } from './barLayout';
import { SoundButton } from './SoundButton';
import { TempoPopover } from './TempoPopover';

const ICON: Readonly<Record<Activity, LucideIcon>> = { look: Eye, hands: Hand, listen: Volume2, play: Music, check: CircleCheck };

const place = (slot: Slot): CSSProperties => ({ left: slot.x, width: slot.width });

export function Footer({ lesson, screen }: { lesson: Lesson; screen: Exclude<Screen, 'start'> }) {
  const { width, layout } = useStage();
  const slots = footerSlots(width, layout);
  const activity = useLesson((s) => s.activity);
  const transport = useLesson((s) => s.transport);
  const buttons = activityButtons(activity, transport, checkItemCount(lesson));
  return (
    <>
      {buttons.map((button, i) => (
        <ActivityButton
          key={button.activity}
          className="lf-slot"
          style={place(slots.activities[i])}
          label={button.label}
          statusLine={button.statusLine}
          state={button.state}
          icon={ICON[button.activity]}
          data-testid={`act-${button.activity}`}
          data-must-show
          onClick={() => void pressActivityButton(button.activity)}
        />
      ))}
      {screen === 'lesson' && (
        <>
          <Button className="lf-slot" label="정지" tone="stop" size="footer" icon={Square} style={place(slots.stop)} data-testid="stop" data-must-show onClick={() => lessonCommands().stop()} />
          <TempoPopover style={place(slots.tempo)} />
        </>
      )}
      <SoundButton style={place(slots.sound)} />
    </>
  );
}
