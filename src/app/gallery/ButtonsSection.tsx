import { BookOpen, Play, Settings, Square } from 'lucide-react';
import { Button } from '../../ui/Button';
import { Cell, DEMO_STATES, Row } from './layout';

/** 부품 모음 1/4 — 버튼: 바탕 네 가지 × 상태 네 가지, 그리고 크기 */
export function ButtonsSection() {
  return (
    <>
      <Row title="보통 버튼" note="soft 바탕 · ink 글자 · outline 테두리 2px(고대비 3px). 대부분의 버튼" testId="row-button-normal">
        {DEMO_STATES.map((s) => (
          <Cell key={s.id} state={s.label}>
            <Button label="설정" icon={Settings} data-testid={`btn-normal-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
      </Row>
      <Row title="주 버튼" note="primary 바탕 · 흰 글자. 한 화면에 하나" testId="row-button-primary">
        {DEMO_STATES.map((s) => (
          <Cell key={s.id} state={s.label}>
            <Button label="수업 시작" icon={Play} tone="primary" data-testid={`btn-primary-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
      </Row>
      <Row title="정지 버튼" note="stop 바탕 · 흰 글자 · 네모 아이콘 + '정지'" testId="row-button-stop">
        {DEMO_STATES.map((s) => (
          <Cell key={s.id} state={s.label}>
            <Button label="정지" icon={Square} tone="stop" data-testid={`btn-stop-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
      </Row>
      <Row title="위 줄 버튼" note="어두운 위 줄 위: 투명 바탕 · 흰 글자 · 옅은 테두리. 포커스 고리는 focus-on-dark. 마우스를 올리면 밝아진다" testId="row-button-dark">
        {DEMO_STATES.map((s) => (
          <Cell key={s.id} state={s.label} dark>
            <Button label="목차" icon={BookOpen} tone="dark" size="header" data-testid={`btn-dark-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
      </Row>
      <Row title="크기" note="위 줄 높이 56 · 아래 줄 96 · 그 밖은 56 이상, 폭 88 이상" testId="row-button-sizes">
        <Cell state="위 줄 · 높이 56">
          <Button label="높이 56" size="header" data-testid="btn-size-header" />
        </Cell>
        <Cell state="아래 줄 · 높이 96">
          <Button label="높이 96" size="footer" data-testid="btn-size-footer" />
        </Cell>
        <Cell state="그 밖 · 56 이상">
          <Button label="그 밖의 버튼" data-testid="btn-size-regular" />
        </Cell>
        <Cell state="짧은 글자 · 폭 88 이상">
          <Button label="예" data-testid="btn-size-min" />
        </Cell>
        <Cell state="펼침 버튼 · 아래 화살표">
          <Button label="빠르기" disclosure data-testid="btn-disclosure" />
        </Cell>
      </Row>
    </>
  );
}
