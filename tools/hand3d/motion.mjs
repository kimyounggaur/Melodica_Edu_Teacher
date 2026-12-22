// 연주표 → 손의 순간 상태. 시간은 초. 소리가 나는 순간(on)에 손끝이 이미 건반에 닿아 있도록 준비 동작을 앞당긴다.
// 손자리 이동은 앱과 같은 나눔을 쓴다: 쉬는 시간의 떼기 10% → 들기 20% → 이동 50% → 준비 20%.
export const STEP_NAMES = ['떼기', '들기', '이동', '준비', '완료'];
export const STEP_EDGES = [0, 0.1, 0.3, 0.8, 1];
export const LIFT = 2.6;                         // 손을 드는 높이(cm)
const TIME = { prep: 0.17, strike: 0.075, release: 0.11 };

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;

/** 한 음을 누르는 손가락의 누름값: 살짝 들었다가(음수) 내려가서 닿고, 끝나면 돌아온다 */
export function pressAt(t, on, off) {
  const a = on - TIME.strike, b = a - TIME.prep;
  if (t <= b || t >= off + TIME.release) return 0;
  if (t < a) return -0.26 * ease((t - b) / TIME.prep);
  if (t < on) { const k = (t - a) / TIME.strike; return -0.26 + 1.26 * k * k; }
  if (t < off - 0.02) return 1;
  return 1 - easeOut((t - off + 0.02) / (TIME.release + 0.02));
}

/** 손자리 이동의 진행(0~1) → 높이·가로 진행·단계 */
export function shiftAt(u) {
  u = clamp(u); const [, e1, e2, e3] = STEP_EDGES;
  if (u < e1) return { step: 0, lift: 0.18 * ease(u / e1), travel: 0 };
  if (u < e2) return { step: 1, lift: 0.18 + (LIFT - 0.18) * ease((u - e1) / (e2 - e1)), travel: 0 };
  if (u < e3) { const k = (u - e2) / (e3 - e2); return { step: 2, lift: LIFT + 0.35 * Math.sin(Math.PI * k), travel: ease(k) }; }
  return { step: 3, lift: LIFT * (1 - ease((u - e3) / (1 - e3))), travel: 1 };
}
/** 단계별 보기에서 멈춰 보여 줄 자리(이동의 진행값) */
export const STEP_STOP = [0.085, 0.28, 0.56, 0.93, 1];

export const POSITIONS = { c: [60, 62, 64, 65, 67], f: [65, 67, 69, 71, 72] };
const note = (midi, pos, on, len) => ({ midi, pos, finger: POSITIONS[pos].indexOf(midi) + 1, on, off: on + len });

/** 차시별 시범. beat는 한 박의 길이(초) */
export const SCORES = {
  L02: { beat: 0.9, silent: true, beats: 6, notes: (b) => [60, 62, 64, 65, 67].map((m, i) => note(m, 'c', (i + 0.3) * b, b * 0.72)), shifts: () => [] },
  L06: { beat: 0.8, beats: 10, notes: (b) => [60, 62, 64, 65, 67, 65, 64, 62, 60].map((m, i) => note(m, 'c', (i + 0.3) * b, i === 8 ? b * 1.4 : b * 0.94)), shifts: () => [] },
  L09: { beat: 1, beats: 8, notes: (b) => [note(60, 'c', 0, 2 * b - 0.05), note(72, 'f', 4 * b, 2 * b - 0.05)], shifts: (b) => [{ from: 'c', to: 'f', start: 2 * b, end: 4 * b - 0.14 }] },
};

/** 시각 t의 장면. 재생은 이 값만 보고 그린다 */
export function sceneAt(score, t, beat = score.beat) {
  const notes = score.notes(beat), shifts = score.shifts(beat), p = [0, 0, 0, 0, 0, 0]; let now = null, shown = null;
  const first = notes[0]?.pos ?? 'c'; let from = first, to = first, travel = 0, lift = 0, step = null;
  for (const s of shifts) if (t >= s.start) { from = s.from; to = s.to; const k = shiftAt((t - s.start) / (s.end - s.start)); travel = k.travel; lift = k.lift; step = t < s.end ? k.step : 4; }
  for (const n of notes) { const v = pressAt(t, n.on, n.off); if (v !== 0 && Math.abs(v) > Math.abs(p[n.finger])) p[n.finger] = v; if (t >= n.on - 0.01 && t < n.off) now = n; }
  // 화면의 '지금' 표시는 짧은 틈(0.3초 안쪽)에서는 앞 음을 그대로 두어 깜빡이지 않게 한다
  notes.forEach((n, i) => { const next = notes[i + 1], hold = next && next.on - n.off < 0.3 ? next.on : n.off; if (t >= n.on - 0.01 && t < hold - 0.01) shown = n; });
  return { p, from, to, travel, lift, step, now, shown, end: score.beats * beat, beatIndex: Math.floor(t / beat) };
}

/** 한 손가락이 내려가면 이웃 손가락도 조금 따라 내려간다(약지·새끼가 특히). 건반에 닿지는 않는 만큼만 */
const FOLLOW = { 1: {}, 2: { 3: 0.06 }, 3: { 2: 0.05, 4: 0.13 }, 4: { 3: 0.10, 5: 0.13 }, 5: { 4: 0.15 } };
export function withFollow(p, lift = 0) {
  const q = p.slice(); for (let i = 1; i <= 5; i++) for (const [j, k] of Object.entries(FOLLOW[i])) q[j] += k * Math.max(0, p[i]) * (1 - Math.max(0, p[j]));
  const relax = 0.10 * clamp(lift / LIFT); return q.map((v, i) => (i ? v + relax * (1 - Math.max(0, v)) : 0));
}
