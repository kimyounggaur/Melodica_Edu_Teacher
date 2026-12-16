import { useLayoutEffect, useState, type RefObject } from 'react';

export type Size = { width: number; height: number };

/**
 * 요소의 화면 크기. 처음 그리기 전에 한 번 재고(깜박임 없이), 이후 ResizeObserver 로 따라간다.
 * 창 크기 변경·전체화면·브라우저 확대가 모두 이 값을 바꾼다.
 */
export function useElementSize(ref: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize((previous) => (previous && previous.width === width && previous.height === height ? previous : { width, height }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
