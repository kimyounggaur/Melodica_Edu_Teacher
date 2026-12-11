// 엔진 실험실(engine-lab.ts)을 브라우저에서 돌릴 한 덩어리 스크립트로 묶는다 (설계서 N2-2, 11.4).
// 미리보기 서버는 dist/ 만 내보내므로 src/ 의 엔진 파일을 직접 불러올 수 없다. 그래서 시험 시작 때 Vite 로 묶어
// page.addScriptTag 로 넣는다. 빌드 결과(dist/)나 앱 화면에는 기대지 않는다.
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

let cached: Promise<string> | null = null;

/** 묶은 스크립트 글. 전역 이름은 EngineLab (renderCase, silentRun). 한 프로세스에서 한 번만 묶는다. */
export function engineLabScript(): Promise<string> {
  cached ??= bundle();
  return cached;
}

async function bundle(): Promise<string> {
  const entry = fileURLToPath(new URL('./engine-lab.ts', import.meta.url));
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, minify: false, target: 'es2022', lib: { entry, name: 'EngineLab', formats: ['iife'], fileName: 'engine-lab' } },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap(item => ('output' in item ? item.output : []));
  const chunk = outputs.find(output => output.type === 'chunk');
  if (!chunk || chunk.type !== 'chunk') throw new Error('엔진 실험실을 묶지 못했어요');
  return chunk.code;
}
