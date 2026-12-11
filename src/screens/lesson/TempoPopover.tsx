// 아래 줄의 빠르기 펼침 (설계서 5.3): 빠르기 −5·+5, 50·60·70·80, 예비박 한 마디 · 반복 · 박자 소리 · 함께 연주 시범음.
// 값을 바꾸면 재생 중이었다면 일시정지하고 다음 시작부터 적용한다(6.1: playbackControl.changeSetting). 값이 그대로면 아무 일도 없다.
import type { CSSProperties } from 'react';
import { Popover as RadixPopover } from 'radix-ui';
import { ActivityButton } from '../../ui/ActivityButton';
import { Button } from '../../ui/Button';
import { Segmented } from '../../ui/Segmented';
import { Toggle } from '../../ui/Toggle';
import { useStage } from '../../stage/stageContext';
import { useLesson } from '../../state/lessonStore';
import { changeSetting } from '../../state/playbackControl';
import { useSettings, type Settings } from '../../state/settingsStore';
import { tempoName, tempoStatus } from './barLayout';

/** 빠르기 범위와 한 번에 바꾸는 폭 (설정 저장소가 받는 값: 40~120, 5의 배수) */
export const TEMPO = { min: 40, max: 120, step: 5, presets: [50, 60, 70, 80] } as const;

const OPTIONS: ReadonlyArray<{ key: 'countIn' | 'repeat' | 'metronome' | 'followGuide'; label: string; testId: string }> = [
  { key: 'countIn', label: '예비박 한 마디', testId: 'opt-count-in' },
  { key: 'repeat', label: '반복', testId: 'opt-repeat' },
  { key: 'metronome', label: '박자 소리', testId: 'opt-metronome' },
  { key: 'followGuide', label: '함께 연주 시범음', testId: 'opt-follow-guide' },
];

/** 값이 달라질 때만 설정을 바꾼다(같은 값을 눌러도 재생이 멈추지 않게) */
function change(patch: Partial<Settings>) {
  const current = useSettings.getState();
  if ((Object.keys(patch) as Array<keyof Settings>).some((key) => patch[key] !== current[key])) changeSetting(patch);
}

export const clampBpm = (bpm: number): number => Math.min(TEMPO.max, Math.max(TEMPO.min, bpm));

export function TempoPopover({ style }: { style: CSSProperties }) {
  const { container } = useStage();
  const open = useLesson((s) => s.tempoOpen);
  const settings = useSettings();
  const { bpm } = settings;
  return (
    <RadixPopover.Root open={open} onOpenChange={(next) => useLesson.getState().setTempoOpen(next)}>
      <RadixPopover.Trigger asChild>
        <ActivityButton
          className="lf-slot lf-tempo-btn"
          style={style}
          label={tempoName(bpm)}
          statusLine={tempoStatus(settings.repeat, settings.countIn)}
          state="idle"
          disclosure
          data-testid="tempo"
        />
      </RadixPopover.Trigger>
      <RadixPopover.Portal container={container}>
        <RadixPopover.Content className="ui-popover lf-tempo" side="top" align="end" sideOffset={8} collisionPadding={16} data-testid="tempo-popover">
          <div className="lf-tempo-row">
            <Button label="−5" data-testid="tempo-down" onClick={() => change({ bpm: clampBpm(bpm - TEMPO.step) })} />
            <output className="lf-tempo-value" data-testid="tempo-value" aria-live="polite">{bpm}</output>
            <Button label="+5" data-testid="tempo-up" onClick={() => change({ bpm: clampBpm(bpm + TEMPO.step) })} />
            <Segmented
              aria-label="빠르기 고르기"
              options={TEMPO.presets.map((value) => ({ value: String(value), label: String(value), testId: `tempo-${value}` }))}
              value={String(bpm)}
              onValueChange={(value) => change({ bpm: Number(value) })}
            />
          </div>
          <div className="lf-tempo-options">
            {OPTIONS.map(({ key, label, testId }) => (
              <Toggle key={key} label={label} checked={settings[key]} onCheckedChange={(checked) => change({ [key]: checked })} data-testid={testId} />
            ))}
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
