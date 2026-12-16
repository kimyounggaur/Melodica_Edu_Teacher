// 전체화면 켜고 끄기 (설계서 5.2의 위 줄 '전체화면 / 전체화면 끝'). 브라우저가 거절하면(허용 안 된 곳·오래된 브라우저) 알림으로 알린다.
import { useCallback, useEffect, useState } from 'react';
import { useLesson } from '../../state/lessonStore';

export const FULLSCREEN_FAILED_NOTICE = '전체화면을 켤 수 없어요. 브라우저의 전체화면 키(F11)를 써 주세요.';

export function useFullscreen(): { active: boolean; toggle: () => void } {
  const [active, setActive] = useState(() => document.fullscreenElement !== null);

  useEffect(() => {
    const sync = () => setActive(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggle = useCallback(() => {
    const result = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    result.catch(() => useLesson.getState().showNotice(FULLSCREEN_FAILED_NOTICE));
  }, []);

  return { active, toggle };
}
