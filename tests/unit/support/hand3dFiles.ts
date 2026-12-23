// 3D 손 시험들이 함께 읽는 파일: 손 모형(GLB)과 움직임 규칙(src/draw/hand3d/motion).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Contact } from '../../../src/draw/hand3d/hand3dModel';

export const ROOT = join(import.meta.dirname, '..', '..', '..');
export const handBytes = readFileSync(join(ROOT, 'src/assets/hand3d/right-hand.glb'));

/** GLB 머리말 12바이트 뒤의 첫 덩어리가 JSON 이다 */
export const handJson = <T>(): T => JSON.parse(handBytes.toString('utf8', 20, 20 + handBytes.readUInt32LE(12))) as T;

/** 손끝 접촉점 다섯 개. [0]이 손 1(엄지)이다 */
export const contacts = handJson<{ extras: { contacts: Contact[] } }>().extras.contacts;

const MOTION = join(ROOT, 'src/draw/hand3d/motion');
export const motionFiles = readdirSync(MOTION).filter((name) => name.endsWith('.ts')).sort();
/** 줄바꿈은 저장소와 같은 LF 로 맞춘다(윈도에서 받으면 CRLF 로 바뀔 수 있다) */
export const readMotion = (name: string): string => readFileSync(join(MOTION, name), 'utf8').replaceAll('\r\n', '\n');

/** 움직임 규칙의 해시. 겹침 검사가 어느 규칙을 잰 것인지 check.json 에 이 값을 적는다 */
export function motionSha256(): string {
  const hash = createHash('sha256');
  for (const name of motionFiles) hash.update(`${name}\n${readMotion(name)}\n`);
  return hash.digest('hex');
}
