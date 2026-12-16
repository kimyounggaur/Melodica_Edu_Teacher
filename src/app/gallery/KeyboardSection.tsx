import { useMemo, useState } from 'react';
import { Keyboard } from '../../draw/keyboard/Keyboard';
import type { NameBandPlace } from '../../draw/keyboard/NameBand';
import { createCommands, type Commands } from '../../input/commands';
import { keyboardDrawingBox, keyboardDrawingScale } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { Segmented } from '../../ui/Segmented';
import { Toggle } from '../../ui/Toggle';
import { Row } from './layout';

/** 손연습이 아닌 활동(보기)에서 소리가 켜진 설정: 건반을 누르면 입력 명령 → 소리 시작·눌림 표시까지 이어진다. */
const LOOK = { soundOn: true, countIn: true, followGuide: true, metronome: false } as const;
const RANGE = { low: 60, high: 72 } as const;
/** 이 차시에 쓰는 음(도·레·미·파·솔)과 지금 음(미) */
const LESSON_MIDIS = [60, 62, 64, 65, 67];
const NOW_MIDI = 64;
/** 실제 악기 음역을 줄여 본 예: 파(F4)부터 솔(G4 위 도)까지만 소리가 나는 악기 */
const SHORT_INSTRUMENT = { low: 65, high: 72 };
const LOG_LIMIT = 8;

type Options = { band: NameBandPlace; conceal: boolean; groups: boolean; hints: boolean; limited: boolean; cover: boolean };
const DEFAULTS: Options = { band: 'bottom', conceal: false, groups: true, hints: true, limited: false, cover: false };

/** 손 그림 자리에 얹는 시험용 덮개: 흰건반 아래쪽을 가로로 덮는다. 건반 위에 얹은 그림이 누름을 가로채지 않는지 본다(손 그림은 N3-2). */
const COVER = <rect data-testid="keyboard-cover" x={64} y={240} width={1232} height={160} rx={30} fill="var(--ink)" opacity={0.22} />;

/**
 * 부품 모음 6 — 건반 (설계서 5.5, N3-1). 수업 화면의 건반 카드와 같은 크기·같은 그림 배율로 건반을 그리고,
 * 건반 입력이 진짜 입력 명령(createCommands)을 거쳐 눌림 표시와 소리 시작·끝으로 이어지는 것을 아래 기록으로 보인다.
 */
export function KeyboardSection() {
  const { width, layout } = useStage();
  const box = keyboardDrawingBox(width, layout);
  const scale = keyboardDrawingScale(width, layout);
  const [options, setOptions] = useState<Options>(DEFAULTS);
  const [pressed, setPressed] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const set = <K extends keyof Options>(key: K, value: Options[K]) => setOptions(previous => ({ ...previous, [key]: value }));

  const commands: Commands = useMemo(() => {
    const add = (line: string) => setLog(previous => [...previous.slice(-(LOG_LIMIT - 1)), line]);
    return createCommands({
      ensureAudio: () => undefined,
      context: () => ({ activity: 'look', settings: LOOK, range: RANGE }),
      showRange: () => undefined,
      setPressed: midi => {
        setPressed(midi);
        add(midi === null ? '눌림 표시 지움' : `눌림 표시 ${midi}`);
      },
      audition: midi => add(`소리 시작 ${midi}`),
      release: () => add('소리 끝'),
      stop: () => undefined,
      activity: () => undefined,
      nextQuestion: () => undefined,
      prevQuestion: () => undefined,
      closeMemo: () => undefined,
    });
  }, []);

  return (
    <Row
      title="건반 · 실제 크기"
      note={`건반 카드의 그림 상자 ${Math.round(box.width)}×${Math.round(box.height)} · 그림 배율 ${scale.toFixed(3)}. 누르고 있는 동안 소리, 떼거나 밖으로 나가면 끝`}
      testId="row-keyboard"
      stacked
    >
      <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-3">
        <Segmented
          aria-label="이름 띠 위치"
          data-testid="keyboard-band"
          value={options.band}
          onValueChange={value => set('band', value)}
          options={[
            { value: 'bottom', label: '이름 아래(손 없음)', testId: 'keyboard-band-bottom' },
            { value: 'top', label: '이름 위(손 있음)', testId: 'keyboard-band-top' },
          ]}
        />
        <Toggle label="계이름 가리기" checked={options.conceal} data-testid="keyboard-conceal" onCheckedChange={on => set('conceal', on)} />
        <Toggle label="묶음 괄호" checked={options.groups} data-testid="keyboard-groups" onCheckedChange={on => set('groups', on)} />
        <Toggle label="숫자키 안내" checked={options.hints} data-testid="keyboard-hints" onCheckedChange={on => set('hints', on)} />
        <Toggle label="악기 음역 줄이기" checked={options.limited} data-testid="keyboard-limited" onCheckedChange={on => set('limited', on)} />
        <Toggle label="손 자리 덮개" checked={options.cover} data-testid="keyboard-cover-toggle" onCheckedChange={on => set('cover', on)} />
      </div>
      <div data-testid="keyboard-card" className="overflow-hidden rounded-[var(--radius-card)] bg-card" style={{ width: box.width, height: box.height }}>
        <Keyboard
          low={RANGE.low}
          high={RANGE.high}
          scale={scale}
          lessonMidis={LESSON_MIDIS}
          nowMidi={NOW_MIDI}
          pressedMidi={pressed}
          instrumentRange={options.limited ? SHORT_INSTRUMENT : null}
          nameBand={options.band}
          concealNames={options.conceal}
          groups={options.groups}
          hints={options.hints}
          commands={commands}
          hand={options.cover ? COVER : undefined}
        />
      </div>
      <ol data-testid="keyboard-log" aria-label="입력 기록" className="m-0 flex min-h-[32px] list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[length:var(--fs-caption)] text-ink-2">
        {log.map((line, index) => (
          <li key={index} data-testid="keyboard-log-item">{line}</li>
        ))}
      </ol>
    </Row>
  );
}
