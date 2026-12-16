// 설정 '표시' 탭 (설계서 5.10): 대비 · 모션 · TV 가장자리 여백 · 수업 시작 때 전체화면 · 숫자키 안내. 바꾸면 바로 저장·적용된다.
import { useSettings, type Settings } from '../../../state/settingsStore';
import { Segmented } from '../../../ui/Segmented';
import { Toggle } from '../../../ui/Toggle';

export function DisplayTab() {
  const { contrast, motion, edgeInset, fullscreenOnStart, keyHints } = useSettings();
  const update = useSettings((s) => s.update);
  const set = (patch: Partial<Settings>) => update(patch);
  return (
    <div className="sd-tab">
      <div className="sd-item">
        <h3>대비</h3>
        <Segmented
          aria-label="대비"
          value={contrast}
          onValueChange={(v) => set({ contrast: v })}
          options={[{ value: 'normal', label: '보통', testId: 'contrast-normal' }, { value: 'high', label: '높게', testId: 'contrast-high' }]}
        />
      </div>
      <div className="sd-item">
        <h3>모션 줄이기</h3>
        <Segmented
          aria-label="모션 줄이기"
          value={motion}
          onValueChange={(v) => set({ motion: v })}
          options={[
            { value: 'system', label: '기기 설정 따름', testId: 'motion-system' },
            { value: 'reduce', label: '켬', testId: 'motion-reduce' },
            { value: 'full', label: '끔', testId: 'motion-full' },
          ]}
        />
      </div>
      <div className="sd-item">
        <h3>TV 가장자리 여백</h3>
        <Segmented
          aria-label="TV 가장자리 여백"
          value={String(edgeInset) as '0' | '3' | '5'}
          onValueChange={(v) => set({ edgeInset: Number(v) as Settings['edgeInset'] })}
          options={[{ value: '0', label: '없음', testId: 'inset-0' }, { value: '3', label: '3%', testId: 'inset-3' }, { value: '5', label: '5%', testId: 'inset-5' }]}
        />
        <p className="sd-help">TV에서 화면 가장자리가 잘려 보이면 키우세요.</p>
      </div>
      <div className="sd-item">
        <Toggle label="'수업 시작' 때 전체화면" checked={fullscreenOnStart} onCheckedChange={(v) => set({ fullscreenOnStart: v })} data-testid="fullscreen-on-start" />
        <Toggle label="숫자키 안내 보이기 (건반 아래 1~8)" checked={keyHints} onCheckedChange={(v) => set({ keyHints: v })} data-testid="setting-key-hints" />
      </div>
    </div>
  );
}
