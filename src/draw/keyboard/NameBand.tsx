import { KEYBOARD, type KeyShape } from './keyGeometry';

/** 이름 띠의 글자 크기 (설계서 4.4): 건반 계이름은 그림 안에서 34, 그림이 줄어도 무대에서 30 이상이 되게 키운다. */
export const KEY_LABEL_SIZE = 34;
export const MIN_STUDENT_PX = 30;

/** 그림 안의 글자 크기 = max(기본 크기, 최소 크기 ÷ 그림 배율) (설계서 4.4 그림 안 글자 규칙) */
export const drawingFont = (base: number, scale: number, min: number = MIN_STUDENT_PX): number => Math.max(base, min / scale);

/** 이름 띠 글자 한가운데의 y. 손이 보이면 건반 위쪽(시안의 y≈182), 없으면 흰건반 아래쪽 56 띠(y≈392). */
export const NAME_BAND_Y = { top: 182, bottom: 392 } as const;
export type NameBandPlace = keyof typeof NAME_BAND_Y;

type Props = {
  whites: KeyShape[];
  place: NameBandPlace;
  /** 그림 배율: 무대 크기 ÷ 그림 크기 */
  scale: number;
  /** 눌려 내려간 건반인가: 이름도 건반과 함께 내려간다 */
  down: (midi: number) => boolean;
  /** 계이름 가리기: 글자 없이 빈 둥근 상자만 남긴다(자리는 그대로) */
  conceal: boolean;
};

/**
 * 건반 이름 띠 (설계서 5.5). 이름은 계이름만("높은 도" 포함, 영문 이름은 지금 패널에).
 * 손이 보이면 건반 위쪽, 없으면 흰건반 아래쪽. 눌려 내려간 건반(눌린 건반·지금 음)의 이름은 건반과 함께 내려간다.
 */
export function NameBand({ whites, place, scale, down, conceal }: Props) {
  const font = drawingFont(KEY_LABEL_SIZE, scale);
  const height = Math.round(font + 12);
  return (
    <g className="keyboard-name-band" data-testid="name-band" data-place={place} pointerEvents="none">
      {whites.map(key => {
        const width = Math.max(40, key.width - 14);
        const y = NAME_BAND_Y[place] + (down(key.midi) ? KEYBOARD.pressDepth : 0);
        return (
          <g key={key.midi} transform={`translate(${key.center} ${y})`} data-testid={`key-name-${key.midi}`}>
            <rect className="keyboard-name-pill" x={-width / 2} y={-height / 2} width={width} height={height} rx={height / 2.6} />
            {!conceal && (
              <text className="keyboard-name-text" data-audience="student" textAnchor="middle" dominantBaseline="central" style={{ fontSize: font }}>
                {key.name}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
