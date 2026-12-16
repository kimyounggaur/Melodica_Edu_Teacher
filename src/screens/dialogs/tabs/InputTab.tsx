// 설정 '조작' 탭 (설계서 5.10·6.4): Ctrl 낮은 옥타브 + 단축키 표(읽기 전용). 숫자키는 손가락 번호와 다른 뜻이다.
import { useSettings } from '../../../state/settingsStore';
import { Toggle } from '../../../ui/Toggle';

const SHORTCUTS: ReadonlyArray<readonly [string, string]> = [
  ['1 ~ 8', '도 · 레 · 미 · 파 · 솔 · 라 · 시 · 높은 도 (지금 옥타브)'],
  ['Shift + 1 ~ 8', '한 옥타브 위'],
  ['Ctrl + 1 ~ 8', "한 옥타브 아래 (위 'Ctrl 낮은 옥타브'를 켰을 때만)"],
  ['0', '정지'],
  ['Space', '지금 활동 버튼을 누른 것과 같음 (보기일 때는 시범 듣기)'],
  ['Esc', '정지 + 펼침·메모 닫기 (대화상자에서는 닫기)'],
  ['PageUp · ←', '이전 문제 (확인 화면)'],
  ['PageDown · →', '다음 문제 (확인 화면)'],
  ['Tab', '화면 읽는 순서대로 이동 (대화상자 안에서만 돎)'],
];

export function InputTab() {
  const ctrlLowOctave = useSettings((s) => s.ctrlLowOctave);
  const update = useSettings((s) => s.update);
  return (
    <div className="sd-tab">
      <div className="sd-item">
        <Toggle label="Ctrl 낮은 옥타브 (Ctrl+숫자)" checked={ctrlLowOctave} onCheckedChange={(v) => update({ ctrlLowOctave: v })} data-testid="ctrl-low-octave" />
      </div>
      <table className="sd-shortcuts" data-testid="shortcut-table">
        <caption>단축키 (읽기 전용)</caption>
        <tbody>
          {SHORTCUTS.map(([keys, what]) => (
            <tr key={keys}>
              <th scope="row">{keys}</th>
              <td>{what}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sd-help">숫자키는 손가락 번호와 다른 뜻이에요.</p>
    </div>
  );
}
