import type { HTMLAttributes, ReactNode } from 'react';
import { regionRect, type RegionName } from './regions';
import { useStage } from './stageContext';

type Props = Omit<HTMLAttributes<HTMLDivElement>, 'style'> & {
  /** 영역 이름 (설계서 4.2·4.3·5.8의 표). 좌표는 이름으로만 정해진다. */
  name: RegionName;
  children?: ReactNode;
};

/**
 * 무대 위의 한 영역. 설계서의 자리(무대 기준 좌표)에 놓고 data-region 을 붙인다.
 * 지금 배치에 없는 영역(좁은 배치의 지금 패널, 넓은 배치의 정보 띠 등)은 그리지 않는다.
 */
export function Region({ name, children, className, ...rest }: Props) {
  const { width, layout } = useStage();
  const rect = regionRect(name, width, layout);
  if (!rect) return null;
  return (
    <div
      {...rest}
      data-region={name}
      className={className}
      style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      {children}
    </div>
  );
}
