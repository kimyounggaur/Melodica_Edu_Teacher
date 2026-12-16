import { Glyph, glyphBox, SYMBOL_KIND, type GlyphName } from '../../draw/Glyph';
import { GLYPHS } from '../../draw/glyphs';
import { Row } from './layout';

/** 한 그림의 크기, 가운데 줄의 y, 기호 원점의 x. 오선 한 칸은 넓은 배치 20, 좁은 배치 16(설계서 4.2·4.3) */
const CELL_W = 124;
const CELL_H = 190;
const STAFF_Y = 96;
const GLYPH_X = 34;
const SPACES = [20, 16] as const;

/**
 * 기호 원점이 오선 위 어디에 놓이는지(가운데 줄에서 몇 칸 아래인지). SMuFL 약속을 따른다:
 * 높은음자리표는 솔 줄(아래서 둘째 줄), 온쉼표는 위에서 둘째 줄에 매달리고, 박자표 숫자는 위쪽 절반·아래쪽 절반의 가운데.
 */
const ORIGIN_LINE: Record<GlyphName, number> = {
  gClef: 1,
  noteheadWhole: 0,
  noteheadHalf: 0,
  noteheadBlack: 0,
  restWhole: -1,
  restHalf: 0,
  restQuarter: 0,
  timeSig3: -1,
  timeSig4: 1,
  accidentalSharp: 0,
  augmentationDot: -0.5,
};

const NAMES = Object.keys(GLYPHS) as GlyphName[];

/** 오선 다섯 줄 위에 기호 하나와, 그 기호의 상자(점선)를 그린다. 상자는 Glyph와 같은 배율로 계산한 값이다. */
function GlyphSvg({ name, space }: { name: GlyphName; space: number }) {
  const y = STAFF_Y + ORIGIN_LINE[name] * space;
  const box = glyphBox(name, { x: GLYPH_X, y, space });
  return (
    <svg
      width={CELL_W}
      height={CELL_H}
      viewBox={`0 0 ${CELL_W} ${CELL_H}`}
      role="img"
      aria-label={`${name} 한 칸 ${space}`}
      data-testid={`glyph-${name}-${space}`}
      className="rounded-lg bg-card"
    >
      {[-2, -1, 0, 1, 2].map((line) => (
        <line
          key={line}
          x1={6}
          x2={CELL_W - 6}
          y1={STAFF_Y + line * space}
          y2={STAFF_Y + line * space}
          style={{ stroke: 'var(--ink)', strokeWidth: 'var(--staff-line)' }}
        />
      ))}
      <rect
        data-box-for={name}
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        fill="none"
        strokeDasharray="4 3"
        style={{ stroke: 'var(--accent)', strokeWidth: 1.5 }}
      />
      <Glyph name={name} x={GLYPH_X} y={y} space={space} fill="var(--ink)" />
    </svg>
  );
}

/** 기호 하나: 넓은 배치(한 칸 20)와 좁은 배치(한 칸 16)의 크기를 나란히 */
function GlyphCell({ name }: { name: GlyphName }) {
  return (
    <figure className="m-0 flex flex-col items-start gap-1">
      <div className="flex gap-3">
        {SPACES.map((space) => (
          <GlyphSvg key={space} name={name} space={space} />
        ))}
      </div>
      <figcaption className="text-[length:var(--fs-caption)] text-ink-2">
        {name} · {GLYPHS[name].codepoint}
      </figcaption>
    </figure>
  );
}

/** 부품 모음 5/5 — 음악 기호 11개 (설계서 부록 F). 글꼴이 아니라 path로 그려서 어느 기기에서나 같은 모양이다. */
export function GlyphsSection() {
  return (
    <>
      <Row
        title="음악 기호 11개"
        note="왼쪽은 한 칸 20(넓은 배치), 오른쪽은 한 칸 16(좁은 배치). 점선은 기호의 상자(box) — 배치 계산과 겹침 시험에 쓴다"
        stacked
        testId="row-glyphs"
      >
        {NAMES.map((name) => (
          <GlyphCell key={name} name={name} />
        ))}
      </Row>
      <p className="py-4 text-[length:var(--fs-caption)] text-ink-2" data-testid="glyph-kinds">
        종류: {Array.from(new Set(Object.values(SYMBOL_KIND))).join(' · ')}
      </p>
    </>
  );
}
