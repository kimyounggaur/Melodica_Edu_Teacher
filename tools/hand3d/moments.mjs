// 검사할 순간들: 다섯 손가락의 모든 이동(20쌍), 차시별 시범, 손자리 이동. 실제 움직임 규칙(motion.mjs)을 그대로 쓴다
import { SCORES, sceneAt, withFollow } from './motion.mjs'; import { writeFileSync } from 'node:fs';
const out = []; const push = (tag, s) => out.push({ tag, p: withFollow(s.p, s.lift).map((v) => +v.toFixed(5)), lift: +s.lift.toFixed(4) });
const run = (tag, score, dt = 0.01) => { const end = sceneAt(score, 0).end; for (let t = -0.1; t <= end; t += dt) push(`${tag}@${t.toFixed(2)}`, sceneAt(score, t)); };
const M = [60, 62, 64, 65, 67];
for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) if (i !== j) for (const [name, len] of [['이음', 0.5], ['겹침', 0.56], ['끊음', 0.3]]) run(`${i}→${j} ${name}`, { beat: 0.5, beats: 3, notes: (b) => [{ midi: M[i - 1], pos: 'c', finger: i, on: 0.3, off: 0.3 + len }, { midi: M[j - 1], pos: 'c', finger: j, on: 0.8, off: 0.8 + len }], shifts: () => [] }, 0.02);
for (const k of ['L02', 'L06', 'L09']) run(k, SCORES[k], 0.02);
writeFileSync(new URL('./out/moments.json', import.meta.url), JSON.stringify(out)); console.log(out.length, '순간');
