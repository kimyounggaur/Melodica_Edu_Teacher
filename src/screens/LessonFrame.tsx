import { Region } from '../stage/Region';
import { useStage } from '../stage/stageContext';

/**
 * 빈 수업 화면 틀 (설계서 N1-2): 영역마다 이름만 적힌 카드. 영역 좌표와 겹침 검사를 위한 임시 화면이다.
 * 수업 화면의 실제 내용은 N4(위 줄·아래 줄·카드)에서 이 틀을 대신한다.
 */
export function LessonFrame() {
  const { layout } = useStage();
  const card = 'flex items-center justify-center rounded-[var(--radius-card)] text-ink text-[length:var(--fs-caption)]';
  return (
    <>
      <Region name="header" className="flex items-center bg-header px-10 text-header-ink">
        <span style={{ fontSize: 'var(--fs-title)' }}>멜로디카 클래스 2.0 준비 중</span>
      </Region>
      <Region name="score" className={`${card} bg-card`}>악보 카드</Region>
      <Region name="keyboard" className={`${card} bg-card`}>건반 카드</Region>
      {layout === 'wide' ? (
        <Region name="now" className={`${card} bg-now-bg`}>지금 패널</Region>
      ) : (
        <Region name="info" className={`${card} bg-now-bg`}>정보 띠</Region>
      )}
      <Region name="footer" className="flex items-center bg-card px-10 text-ink text-[length:var(--fs-caption)]">아래 줄</Region>
    </>
  );
}
