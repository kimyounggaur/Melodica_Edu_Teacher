// 새 버전 알림 (설계서 8.2): 시작 화면에서만 보인다. 수업 화면에는 아무것도 보이지 않고 아무것도 바뀌지 않는다.
// '지금 적용' → 기다리던 새 서비스 워커를 넘겨받고 새로고침. '다음에' 또는 그대로 수업하면 브라우저 창을 모두 닫았다 열 때 새 버전이 된다.
import { useUpdate } from '../../state/updateStore';
import { Button } from '../../ui/Button';

export function UpdateBanner({ left, width, top }: { left: number; width: number; top: number }) {
  const show = useUpdate((s) => s.needRefresh && !s.dismissed);
  if (!show) return null;
  return (
    <div className="st-update" data-testid="update-banner" role="status" style={{ left, width, top }}>
      <p>새 버전이 준비됐어요</p>
      <div className="st-update-buttons">
        <Button label="지금 적용" tone="primary" data-testid="update-apply" onClick={() => useUpdate.getState().applyUpdate()} />
        <Button label="다음에" data-testid="update-later" onClick={() => useUpdate.getState().dismiss()} />
      </div>
    </div>
  );
}
