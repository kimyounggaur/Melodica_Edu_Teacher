// 화면 설정을 <html> 에 알린다 (설계서 5.10, N7-3): 대비 → html[data-contrast], 움직임 → html[data-motion].
// 색·움직임 값은 모두 tokens.css 의 `:root[data-contrast="high"]` · `:root[data-motion="reduce"]` 가 정하므로, 설정이 바뀔 때마다
// 이 두 속성만 맞추면 모든 화면이 같이 바뀐다. 설정 대화상자는 N7-3 이 만든다 — 이 파일은 N5-1 의 인수 시험(A2: 고대비에서도 글자 대비)이
// "저장한 고대비 설정이 html[data-contrast="high"] 로 나타난다"를 요구해서 먼저 만들었다.
import { reducesMotion } from '../state/motion';
import { useSettings, type Settings } from '../state/settingsStore';

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

/** 설정 값에서 html 에 붙일 속성: 대비는 normal·high, 움직임은 줄이면 reduce 아니면 속성 없음 */
export function displayAttributes(
  settings: Pick<Settings, 'contrast' | 'motion'>,
  systemReducesMotion: boolean,
): { contrast: 'normal' | 'high'; motion: 'reduce' | null } {
  return {
    contrast: settings.contrast === 'high' ? 'high' : 'normal',
    motion: reducesMotion(settings.motion, systemReducesMotion) ? 'reduce' : null,
  };
}

/**
 * 지금 설정을 html 에 적고, 설정이나 운영체제의 "움직임 줄이기"가 바뀔 때마다 다시 적는다.
 * 돌려주는 함수를 부르면 구독을 끊는다(시험에서 처음 상태로 돌릴 때).
 */
export function applyDisplaySettings(root: HTMLElement = document.documentElement): () => void {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCE_QUERY) : null;
  const apply = () => {
    const { contrast, motion } = displayAttributes(useSettings.getState(), query?.matches ?? false);
    root.dataset.contrast = contrast;
    if (motion) root.dataset.motion = motion;
    else delete root.dataset.motion;
  };
  apply();
  const unsubscribe = useSettings.subscribe(apply);
  query?.addEventListener('change', apply);
  return () => {
    unsubscribe();
    query?.removeEventListener('change', apply);
  };
}
