import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * 단위 테스트를 돌리기 전에 내장 글꼴을 새로 만든다(1~2초).
 * 글꼴(src/styles/fonts/)은 저장소에 넣지 않으므로, 처음 받은 저장소에서도 font-coverage 검사가 돌게 한다.
 */
export default function setup() {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  for (const script of ['scripts/collect-glyphs.mjs', 'scripts/subset-font.mjs']) {
    try {
      execFileSync(process.execPath, [script], { cwd: root, stdio: 'pipe' });
    } catch (error) {
      const out = error as { stdout?: Buffer; stderr?: Buffer };
      throw new Error(`${script} 실행 실패\n${out.stdout?.toString() ?? ''}${out.stderr?.toString() ?? ''}`);
    }
  }
}
