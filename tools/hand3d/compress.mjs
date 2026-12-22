// out/right-hand.src.glb 을 웹용으로 줄여 앱의 src/assets/hand3d/right-hand.glb 로 쓴다.
// 그림은 WebP, 메시는 양자화 + meshopt 로 줄인다. 규격 검사(glTF validator)에서 오류가 나오면 멈춘다.
//   node compress.mjs            앱에 넣을 파일
//   node compress.mjs --blender  Blender에서 열 수 있는, 압축하지 않은 파일(out/)도 함께 만든다
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, textureCompress } from '@gltf-transform/functions';
import validator from 'gltf-validator';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const at = (path) => new URL(path, import.meta.url).pathname;
const SOURCE = at('out/right-hand.src.glb');
const TARGET = at('../../src/assets/hand3d/right-hand.glb');
const MAX_BYTES = 420_000; // tests/unit/hand3d-asset.test.ts 와 같은 한도

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const webp = (slots, quality, size) =>
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots, quality, resize: [size, size] });

const doc = await io.read(SOURCE);
await doc.transform(
  dedup(),
  webp(/baseColor/, 82, 2048),
  webp(/normal/, 78, 2048),
  webp(/metallicRoughness/, 78, 1024),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
mkdirSync(at('../../src/assets/hand3d'), { recursive: true });
await io.write(TARGET, doc);

for (const file of [SOURCE, TARGET]) {
  const { issues } = await validator.validateBytes(new Uint8Array(readFileSync(file)));
  if (issues.numErrors) throw new Error(`${file}: 규격 오류 ${issues.numErrors}건`);
}
const bytes = readFileSync(TARGET).length;
if (bytes > MAX_BYTES) throw new Error(`손 모형이 ${bytes}바이트로 한도 ${MAX_BYTES}를 넘었어요`);
if (process.argv.includes('--blender')) copyFileSync(SOURCE, at('out/right-hand.blender.glb'));
console.log(`손 모형 ${(bytes / 1000).toFixed(0)}KB · 규격 오류 없음`);
