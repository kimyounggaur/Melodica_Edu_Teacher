import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pieces } from '../../src/content/practice';
import { withFollow } from '../../src/draw/hand3d/motion/follow';
import { PROFILE } from '../../src/draw/hand3d/motion/profile';
import { shiftPose } from '../../src/draw/hand3d/motion/shiftPose';
import { fingerValue, toPress } from '../../src/draw/hand3d/motion/stroke';
import { cueAt } from '../../src/engine';
import { cueProgressOf } from '../../src/music/shiftModel';
import { contacts, motionSha256, ROOT } from './support/hand3dFiles';

// 겹침 검사(tools/hand3d/check.py)가 잴 순간들을 앱의 움직임 규칙(src/draw/hand3d/motion)에서 뽑는다 (3D 손 모션 설계서 5.10, H2-0-1).
//  · 보통 때는 순간들이 빠짐없이 나오는지만 본다.
//  · HAND3D_MOMENTS=1 이면 tools/hand3d/out/moments.json 도 쓴다. tools/hand3d/make.sh 가 이렇게 부른다.
// 범위는 시안과 같다: 다섯 손가락을 오가는 20쌍 × 이음·겹침·끊음, 2·6·9차시 시범, 손자리 이동. 모든 연습과 빠르기는 H2-1-4 에서 더한다.

type Note = { finger: number; on: number; off: number };
type Scene = { tag: string; end: number; notes: Note[]; shift?: { start: number; end: number } };
/** p[1]~p[5] 가 손 1~5의 누름 값이고 p[0] 은 비워 둔다. lift 는 손을 든 높이(cm) */
type Moment = { tag: string; p: number[]; lift: number };

const FINGERS = [1, 2, 3, 4, 5];
const STEP = 0.02;
const lifts = contacts.map((contact) => toPress(PROFILE.prepLiftMm, contact));
const touch = contacts.map((contact) => toPress(contact.rest[1], contact));

const note = (finger: number, on: number, length: number): Note => ({ finger, on, off: on + length });

const pairs: Scene[] = FINGERS.flatMap((a) => FINGERS.filter((b) => b !== a).flatMap((b) =>
  ([['이음', 0.5], ['겹침', 0.56], ['끊음', 0.3]] as const).map(([name, length]): Scene => ({
    tag: `${a}→${b} ${name}`, end: 1.5, notes: [note(a, 0.3, length), note(b, 0.8, length)],
  }))));

const demos: Scene[] = [
  { tag: 'L02', end: 5.4, notes: FINGERS.map((finger, i) => note(finger, (i + 0.3) * 0.9, 0.648)) },
  { tag: 'L06', end: 8, notes: [1, 2, 3, 4, 5, 4, 3, 2, 1].map((finger, i) => note(finger, (i + 0.3) * 0.8, i === 8 ? 1.12 : 0.752)) },
  { tag: 'L09', end: 8, notes: [note(1, 0, 1.95), note(5, 4, 1.95)], shift: { start: 2, end: 3.86 } },
];

/** 이동하는 쉼을 지난 비율(0~1) → 손 진행값. 재생과 같은 길로 구한다: 엔진의 cueAt → cueProgressOf */
function progressAt(share: number): number {
  const demo = pieces['shift-demo'];
  const move = demo.cues![0];
  const cue = cueAt(demo, move.startTick + share * move.durationTick);
  return cue ? cueProgressOf(cue) : 1;
}

function momentOf({ tag, notes, shift }: Scene, t: number): Moment {
  const press = FINGERS.map((finger, i) => fingerValue(notes.filter((n) => n.finger === finger), t, lifts[i]));
  const { lift, relax } = shiftPose(shift && t >= shift.start ? progressAt((t - shift.start) / (shift.end - shift.start)) : 0, false);
  // 모형에 느슨한 동작(relax)이 생기기 전(H2-1-1)까지는 시안처럼 손가락을 그만큼 내린 것으로 잰다
  const p = withFollow(press, touch).map((value) => value + relax * (1 - Math.max(0, value)));
  return { tag: `${tag}@${t.toFixed(2)}`, p: [0, ...p.map((value) => +value.toFixed(5))], lift: +(lift / 10).toFixed(4) };
}

const momentsOf = (scene: Scene): Moment[] =>
  Array.from({ length: Math.floor((scene.end + 0.1) / STEP + 1e-6) + 1 }, (_, i) => momentOf(scene, i * STEP - 0.1));

const scenes = [...pairs, ...demos];
const moments = scenes.flatMap(momentsOf);

describe('겹침 검사가 잴 순간들', () => {
  it('손가락을 오가는 20쌍을 세 방식으로, 그리고 2·6·9차시 시범을 모두 담는다', () => {
    expect(pairs).toHaveLength(60);
    expect(new Set(scenes.map((scene) => scene.tag)).size).toBe(63);
    expect(moments.length).toBeGreaterThan(5000);
  });

  it('장면마다 음을 누르는 손가락이 건반 바닥(1)까지 내려간 순간이 있다', () => {
    for (const scene of scenes) {
      const own = momentsOf(scene);
      for (const { finger, on } of scene.notes) {
        expect(own.some(({ p }, i) => i * STEP - 0.1 >= on - 1e-9 && p[finger] === 1), `${scene.tag}: 손 ${finger}`).toBe(true);
      }
    }
  });

  it('손자리 이동에서 가장 높이 든 순간까지 담는다', () => {
    expect(Math.max(...moments.map(({ lift }) => lift))).toBeCloseTo((PROFILE.shiftLiftMm + PROFILE.shiftArcMm) / 10, 2);
  });

  it.runIf(process.env.HAND3D_MOMENTS === '1')('순간들과 움직임 규칙의 해시를 tools/hand3d/out/moments.json 에 쓴다', () => {
    const out = join(ROOT, 'tools/hand3d/out');
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'moments.json'), JSON.stringify({ motion_sha256: motionSha256(), moments }));
    console.log(`${moments.length} 순간`);
  });
});
