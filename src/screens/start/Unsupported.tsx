// 지원하지 않는 브라우저 안내 (설계서 5.12). 무대를 쓰지 않는 일반 페이지다: 무대 CSS 도 못 쓰는 브라우저일 수 있어서 글자 크기를 직접 정한다(24 이상).
export function Unsupported() {
  return (
    <main className="st-plain" data-testid="unsupported">
      <h1>멜로디카 클래스</h1>
      <p>이 브라우저는 너무 오래되어 멜로디카 클래스를 쓸 수 없어요. 크롬·엣지·웨일을 최신으로 업데이트해 주세요.</p>
    </main>
  );
}
