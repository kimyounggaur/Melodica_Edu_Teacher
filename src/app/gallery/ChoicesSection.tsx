import { useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Segmented } from '../../ui/Segmented';
import { Toggle } from '../../ui/Toggle';
import { Cell, DEMO_STATES, Row } from './layout';

const noop = () => undefined;

/** 지금 패널 안쪽 폭(368)에 음 칩 다섯 개가 한 줄로 들어가는지 보는 줄 (설계서 5.7의 칩 줄) */
function ChipFit() {
  const [now, setNow] = useState('미');
  return (
    <div data-testid="chip-fit" className="flex w-[368px] flex-nowrap gap-2">
      {['도', '레', '미', '파', '솔'].map((note) => (
        <Chip key={note} label={note} selected={note === now} onClick={() => setNow(note)} data-testid={`fit-chip-${note}`} />
      ))}
    </div>
  );
}

function SegmentedDemos() {
  const [contrast, setContrast] = useState<'normal' | 'high'>('normal');
  const [motion, setMotion] = useState<'system' | 'on' | 'off'>('system');
  const [range, setRange] = useState<'all' | 'bar1' | 'bar2'>('all');
  const [observe, setObserve] = useState<'none' | 'alone' | 'hint' | 'again'>('alone');
  return (
    <>
      <Cell state="대비 (설정)">
        <Segmented
          aria-label="대비"
          data-testid="seg-contrast"
          value={contrast}
          onValueChange={setContrast}
          options={[
            { value: 'normal', label: '보통' },
            { value: 'high', label: '높게' },
          ]}
        />
      </Cell>
      <Cell state="모션 줄이기 (설정)">
        <Segmented
          aria-label="모션 줄이기"
          data-testid="seg-motion"
          value={motion}
          onValueChange={setMotion}
          options={[
            { value: 'system', label: '기기 설정 따름' },
            { value: 'on', label: '켬' },
            { value: 'off', label: '끔' },
          ]}
        />
      </Cell>
      <Cell state="구간 (악보 카드)">
        <Segmented
          aria-label="구간"
          data-testid="seg-range"
          value={range}
          onValueChange={setRange}
          options={[
            { value: 'all', label: '전체', testId: 'range-all-demo' },
            { value: 'bar1', label: '1마디' },
            { value: 'bar2', label: '2마디' },
          ]}
        />
      </Cell>
      <Cell state="관찰 네 칸 · 글자 20 (메모)">
        <Segmented
          aria-label="음 위치 관찰"
          size="compact"
          data-testid="seg-observe"
          value={observe}
          onValueChange={setObserve}
          options={[
            { value: 'none', label: '미확인' },
            { value: 'alone', label: '혼자 가능' },
            { value: 'hint', label: '힌트로 가능' },
            { value: 'again', label: '다시 연습' },
          ]}
        />
      </Cell>
    </>
  );
}

function ToggleDemo() {
  const [on, setOn] = useState(false);
  return <Toggle label="계이름 가리기" checked={on} onCheckedChange={setOn} data-testid="toggle-live" />;
}

/** 부품 모음 3/5 — 칩 · 토글 · 고르기 묶음 (설계서 4.6) */
export function ChoicesSection() {
  return (
    <>
      <Row title="칩" note="높이 72 · 모서리 36 · 글자 30(학생용, ink만). 고르면 accent-soft 바탕 + accent 테두리 + 체크" testId="row-chip">
        {DEMO_STATES.map((s) => (
          <Cell key={s.id} state={s.label}>
            <Chip label="도" selected={false} onClick={noop} data-testid={`demo-chip-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
        <Cell state="고름">
          <Chip label="미" selected onClick={noop} data-testid="demo-chip-selected" />
        </Cell>
        <Cell state="고름 · 포커스">
          <Chip label="미" selected onClick={noop} data-testid="demo-chip-selected-focus" data-demo-state="focus" />
        </Cell>
        <Cell state="긴 글자">
          <Chip label="높은 도" selected={false} onClick={noop} data-testid="demo-chip-long" />
        </Cell>
      </Row>
      <Row title="칩 · 한 줄 안에" note="지금 패널 안쪽 폭 368에 음 칩 5개(고른 칩은 체크만큼 더 넓다)가 한 줄에 들어가야 한다" testId="row-chip-fit">
        <ChipFit />
      </Row>
      <Row title="토글" note="스위치(폭 52) + 글자. 켜짐은 accent 바탕, 손잡이가 오른쪽" testId="row-toggle">
        <Cell state="꺼짐">
          <Toggle label="계이름 가리기" checked={false} onCheckedChange={noop} data-testid="demo-toggle-off" />
        </Cell>
        <Cell state="마우스 올림">
          <Toggle label="계이름 가리기" checked={false} onCheckedChange={noop} data-testid="demo-toggle-hover" data-demo-state="hover" />
        </Cell>
        <Cell state="포커스">
          <Toggle label="계이름 가리기" checked={false} onCheckedChange={noop} data-testid="demo-toggle-focus" data-demo-state="focus" />
        </Cell>
        <Cell state="켜짐">
          <Toggle label="계이름 가리기" checked onCheckedChange={noop} data-testid="demo-toggle-on" />
        </Cell>
        <Cell state="켜짐 · 포커스">
          <Toggle label="계이름 가리기" checked onCheckedChange={noop} data-testid="demo-toggle-on-focus" data-demo-state="focus" />
        </Cell>
        <Cell state="눌러 보기">
          <ToggleDemo />
        </Cell>
      </Row>
      <Row title="고르기 묶음" note="여러 개 중 하나. 화살표 키로 옮긴다. 고른 칸은 accent 바탕 + 흰 글자 + 체크" testId="row-segmented">
        <SegmentedDemos />
      </Row>
    </>
  );
}
