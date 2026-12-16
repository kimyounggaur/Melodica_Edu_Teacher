import { useEffect, useState } from 'react';
import { Segmented } from '../ui/Segmented';
import { Toggle } from '../ui/Toggle';
import { ActivitySection } from './gallery/ActivitySection';
import { ButtonsSection } from './gallery/ButtonsSection';
import { ChoicesSection } from './gallery/ChoicesSection';
import { GlyphsSection } from './gallery/GlyphsSection';
import { HandSection } from './gallery/HandSection';
import { KeyboardSection } from './gallery/KeyboardSection';
import { OverlaysSection } from './gallery/OverlaysSection';
import { StaffSection } from './gallery/StaffSection';

/** 구역마다 한 화면(무대 높이 1080)에 다 들어가게 나눴다. 그래야 사진 한 장에 구역 전체가 담긴다. */
const SECTIONS = [
  { value: 'buttons', label: '버튼' },
  { value: 'activity', label: '활동 버튼' },
  { value: 'choices', label: '칩·토글·고르기' },
  { value: 'overlays', label: '대화상자·펼침·탭' },
  { value: 'glyphs', label: '음악 기호' },
  { value: 'keyboard', label: '건반' },
  { value: 'hand', label: '손' },
  { value: 'staff', label: '악보' },
] as const;

type SectionId = (typeof SECTIONS)[number]['value'];
type Contrast = 'normal' | 'high';

/** 주소의 ?section=…&contrast=high 를 읽는다. 모르는 값은 처음 구역·보통 대비로 둔다. */
function readParams(search: string): { section: SectionId; contrast: Contrast } {
  const params = new URLSearchParams(search);
  const section = SECTIONS.find((s) => s.value === params.get('section'))?.value ?? 'buttons';
  return { section, contrast: params.get('contrast') === 'high' ? 'high' : 'normal' };
}

/** 지금 보는 구역·대비를 주소에 남겨서, 새로 고치거나 주소를 나눠도 같은 화면이 열리게 한다 */
function rememberInUrl(section: SectionId, contrast: Contrast) {
  const url = new URL(window.location.href);
  url.searchParams.set('gallery', '1');
  url.searchParams.set('section', section);
  if (contrast === 'high') url.searchParams.set('contrast', 'high');
  else url.searchParams.delete('contrast');
  window.history.replaceState(null, '', url);
}

/**
 * 부품 모음 화면 (설계서 N1-3, ?gallery=1): src/ui 부품을 모든 상태로, 음악 기호 11개와 함께 한눈에 점검한다.
 * 고대비 토큰은 :root[data-contrast="high"] 하나뿐이라(부록 D) 보통·고대비를 한 화면에 나란히 둘 수는 없다.
 * 대신 위의 '고대비로 보기'로 같은 화면을 곧바로 바꿔 본다(?contrast=high 로도 연다).
 */
export default function Gallery() {
  const [section, setSection] = useState<SectionId>(() => readParams(window.location.search).section);
  const [contrast, setContrast] = useState<Contrast>(() => readParams(window.location.search).contrast);

  useEffect(() => {
    document.documentElement.dataset.contrast = contrast;
    return () => {
      delete document.documentElement.dataset.contrast;
    };
  }, [contrast]);

  return (
    <div data-testid="gallery" className="absolute inset-0 flex flex-col text-ink">
      <header className="flex min-h-24 flex-none flex-wrap items-center gap-x-8 gap-y-3 px-10 py-3">
        <h1 className="flex-none whitespace-nowrap text-[length:var(--fs-title-now)] leading-none font-bold">부품 모음</h1>
        <Segmented
          aria-label="구역"
          data-testid="gallery-sections"
          value={section}
          onValueChange={(next) => {
            setSection(next);
            rememberInUrl(next, contrast);
          }}
          options={SECTIONS.map((s) => ({ ...s, testId: `gallery-section-${s.value}` }))}
        />
        <div className="ml-auto">
          <Toggle
            label="고대비로 보기"
            checked={contrast === 'high'}
            data-testid="gallery-contrast"
            onCheckedChange={(on) => {
              const next = on ? 'high' : 'normal';
              setContrast(next);
              rememberInUrl(section, next);
            }}
          />
        </div>
      </header>
      <main data-testid={`gallery-${section}`} className="min-h-0 flex-1 overflow-y-auto px-10 pb-10">
        {section === 'buttons' && <ButtonsSection />}
        {section === 'activity' && <ActivitySection />}
        {section === 'choices' && <ChoicesSection />}
        {section === 'overlays' && <OverlaysSection />}
        {section === 'glyphs' && <GlyphsSection />}
        {section === 'keyboard' && <KeyboardSection />}
        {section === 'hand' && <HandSection />}
        {section === 'staff' && <StaffSection />}
      </main>
    </div>
  );
}
