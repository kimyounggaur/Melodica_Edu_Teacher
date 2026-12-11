import { Maximize } from 'lucide-react';
import { Button } from '../ui/Button';

/**
 * '화면이 작아요' 안내 (설계서 5.12). 무대 배율이 0.46보다 작으면(예: 세로로 든 휴대폰) 수업 화면 대신 보여 준다.
 * 아래 줄 버튼이 44px보다 작아져 누르기 어렵기 때문이다. 무대가 아니라 일반 페이지이고, 글자는 24 이상이다.
 * 버튼은 공용 Button 부품이다(N1-3). 이 페이지는 글자가 모두 24 이상이어야 해서 버튼 글자만 24로 맞춘다(부품 기본은 22).
 */
export function TooSmall() {
  const goFullscreen = () => {
    // 전체화면 요청이 거절돼도(브라우저 설정) 조용히 넘어간다
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  return (
    <main
      data-testid="too-small"
      className="flex h-full flex-col items-center justify-center gap-6 p-8 text-center break-keep"
      style={{ fontSize: 24, background: 'var(--stage)', color: 'var(--ink)' }}
    >
      <h1 style={{ fontSize: 32, lineHeight: 1.2, fontWeight: 700 }}>화면이 작아요</h1>
      <p>이 화면은 수업용으로 작아요. 창을 키우거나 전체화면을 써 주세요.</p>
      <Button label="전체화면" icon={Maximize} onClick={goFullscreen} style={{ fontSize: 24 }} />
    </main>
  );
}
