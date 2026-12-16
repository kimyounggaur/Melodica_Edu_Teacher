// 차시 이름을 그리되, 가운뎃점(·)이 든 낱말("도·레·미의")은 한 덩이로 붙여 줄바꿈이 점 앞에서 끊기지 않게 한다.
// 글자는 그대로 두고(공백도 그대로) 낱말마다 감싸기만 하므로 화면 읽기·검색·시험에서 보는 글은 달라지지 않는다.
export function TitleText({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {word.includes('·') ? <span className="st-nobreak">{word}</span> : word}
        </span>
      ))}
    </>
  );
}
