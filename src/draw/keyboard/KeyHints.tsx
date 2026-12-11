import { drawingFont } from './NameBand';
import { hintDigit, type KeyShape } from './keyGeometry';

/** 숫자키 안내의 기본 크기와 자리: 건반 아래 1~8 (교사용 보조 정보라 18 이상) */
const HINT_SIZE = 22;
const HINT_Y = 492;

type Props = {
  whites: KeyShape[];
  /** 범위의 맨 아래 도. 여기서부터 흰건반 여덟 개가 숫자키 1~8 이다. */
  low: number;
  scale: number;
};

/**
 * 숫자키 안내 (설정 '숫자키 안내 보이기', 설계서 5.5·5.10). 숫자키 1=도 … 8=높은 도를 건반 아래에 작은 키 모양으로 보인다.
 * 손가락 번호와 헷갈리지 않게 네모난 키 모양이고, 손 그림 위에도 가려지지 않게 맨 위에 그린다.
 */
export function KeyHints({ whites, low, scale }: Props) {
  const font = drawingFont(HINT_SIZE, scale, 18);
  const size = Math.round(font * 1.6);
  return (
    <g className="keyboard-hints" data-testid="key-hints" pointerEvents="none">
      {whites.map(key => {
        const digit = hintDigit(key.midi, low);
        if (digit === null) return null;
        return (
          <g key={key.midi} transform={`translate(${key.center} ${HINT_Y})`} data-testid={`key-hint-${digit}`}>
            <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={8} />
            <text data-audience="teacher" textAnchor="middle" dominantBaseline="central" style={{ fontSize: font }}>{digit}</text>
          </g>
        );
      })}
    </g>
  );
}
