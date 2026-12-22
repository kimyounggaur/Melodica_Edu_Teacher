// 3D 손 건반 칸의 상태와 움직임 루프. three.js 와 자료는 화면이 처음 필요할 때 따로 불러온다.
// 쓸 수 없으면(WebGL 없음, 자료 실패) status 가 'off' 가 되고, 화면은 2D 건반을 그대로 보여 준다.
// 불러오는 중에도 2D 건반을 보여 주므로 화면이 비지 않는다.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { keyLayout } from '../keyboard/keyGeometry';
import { CM } from './melodica3d';
import type { HandFrame, Hand3DScene, ScreenRect } from './scene3d';

export type Hand3DStatus = 'loading' | 'ready' | 'off';

/** 건반 이름 한 개: 화면 자리(CSS 픽셀)와 글자 */
export type NameLabel = { midi: number; text: string; x: number; y: number };

/** 누를 수 있는 건반 한 칸: 3D 그림 위에 얹는 투명한 버튼의 자리 */
export type KeyArea = ScreenRect & { midi: number; black: boolean; name: string; index: number };

/** 옆모습 칸에 가려지는 부분은 버튼에서 뺀다(그 건반은 아래쪽 보이는 곳을 누른다) */
function visibleArea(rect: ScreenRect, inset: ScreenRect): ScreenRect {
  const top = Math.max(0, rect.y);
  const center = rect.x + rect.width / 2;
  const hidden = center >= inset.x && center <= inset.x + inset.width;
  const y = hidden ? Math.max(top, inset.y + inset.height) : top;
  const width = !hidden && center < inset.x ? Math.min(rect.width, inset.x - rect.x) : rect.width;
  return { x: rect.x, y, width, height: Math.max(0, rect.y + rect.height - y) };
}

const MAX_DPR = 1.5;
/** 이름 가운데와 보이는 부분 가장자리 사이(CSS 픽셀) */
const NAME_MARGIN = 20;
/** 흰건반 윗면 기준: 이름 띠는 건반 앞(아래쪽) 또는 건반 뒤(위쪽)에 놓인다 */
const NAME_FRONT_Z = 0.01;
const NAME_BACK_Z = -7.8 * CM - 0.012;

/** 브라우저에 WebGL 이 있는지(없으면 2D 건반을 쓴다) */
export function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
  } catch {
    return false;
  }
}

export function useHand3D(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  low: number,
  high: number,
  nameBand: 'top' | 'bottom',
  frame: HandFrame,
  afterRender: (scene: Hand3DScene) => void,
) {
  const [status, setStatus] = useState<Hand3DStatus>('loading');
  const [names, setNames] = useState<NameLabel[]>([]);
  const [keys, setKeys] = useState<KeyArea[]>([]);
  const sceneRef = useRef<Hand3DScene | null>(null);
  const kickRef = useRef<() => void>(() => undefined);
  const frameRef = useRef(frame);
  const afterRef = useRef(afterRender);

  useEffect(() => {
    frameRef.current = frame;
    afterRef.current = afterRender;
  });

  // 장면: 건반 범위가 바뀌면 다시 만든다
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (!webglAvailable()) {
      setStatus('off');
      return undefined;
    }
    let cancelled = false;
    let scene: Hand3DScene | null = null;
    let observer: ResizeObserver | null = null;
    let raf = 0;
    let last = 0;

    const frameLoop = (now: number) => {
      raf = 0;
      if (!scene) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const moving = scene.step(dt);
      scene.render();
      afterRef.current(scene);
      if (moving) raf = requestAnimationFrame(frameLoop);
    };
    kickRef.current = () => {
      if (raf || !scene) return;
      last = performance.now();
      raf = requestAnimationFrame(frameLoop);
    };

    const layoutNames = (current: Hand3DScene) => {
      const shapes = keyLayout(low, high);
      const inset = current.inset();
      // 검은건반을 뒤에 두어 흰건반 위에서 먼저 눌리게 한다
      setKeys([...shapes.whites, ...shapes.blacks].map((key) => ({
        ...visibleArea(current.keyRect(key.midi), inset),
        midi: key.midi, black: key.black, name: key.name, index: key.whiteIndex + 1,
      })));
      const z = nameBand === 'top' ? NAME_BACK_Z : NAME_FRONT_Z;
      // 이름은 보이는 부분 안에 둔다(건반 뒤쪽 끝은 칸 위로 잘리고, 오른쪽 건반은 옆모습 칸에 가려진다)
      setNames(shapes.whites.map((key) => {
        const p = current.project(current.keyX(key.midi), 0, z);
        const area = visibleArea(current.keyRect(key.midi), inset);
        const y = Math.min(area.y + area.height - NAME_MARGIN, Math.max(area.y + NAME_MARGIN, p.y));
        return { midi: key.midi, text: key.name, x: p.x, y };
      }));
    };

    const resize = () => {
      if (!scene) return;
      // 무대는 transform 으로 줄이므로, 겹쳐 놓는 글자·버튼의 좌표는 줄이기 전 크기(clientWidth)로 센다
      scene.resize(canvas.clientWidth, canvas.clientHeight, Math.min(MAX_DPR, window.devicePixelRatio || 1));
      scene.render();
      layoutNames(scene);
      afterRef.current(scene);
      kickRef.current();
    };

    void (async () => {
      const [{ loadHandAssets }, { createHand3DScene }] = await Promise.all([import('./assets'), import('./scene3d')]);
      const assets = await loadHandAssets();
      if (cancelled) return;
      scene = createHand3DScene(canvas, assets, low, high);
      sceneRef.current = scene;
      observer = new ResizeObserver(resize);
      observer.observe(canvas);
      scene.setFrame(frameRef.current);
      resize();
      setStatus('ready');
      kickRef.current();
    })().catch(() => {
      if (!cancelled) setStatus('off');
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      scene?.dispose();
      sceneRef.current = null;
      kickRef.current = () => undefined;
    };
  }, [canvasRef, low, high, nameBand]);

  // 손과 건반의 목표: 바뀌면 움직임을 다시 깨운다
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setFrame(frame);
    kickRef.current();
  }, [frame]);

  return { status, names, keys, sceneRef };
}
