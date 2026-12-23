// 3D 손 건반 칸의 상태와 움직임 루프. three.js 와 자료는 화면이 처음 필요할 때 따로 불러온다.
// 그래서 이 파일은 three.js 를 부르는 파일(scene3d·melodica3d·handRig)에서 타입만 가져온다. 값을 가져오면 첫 화면부터 three.js 를 받는다.
// 쓸 수 없으면(WebGL 없음, 자료 실패) status 가 'off' 가 되고, 화면은 2D 건반을 그대로 보여 준다.
// 불러오는 중에도 2D 건반을 보여 주므로 화면이 비지 않는다.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useStage } from '../../stage/stageContext';
import { keyLayout } from '../keyboard/keyGeometry';
import type { HandFrame, Hand3DScene } from './scene3d';
import type { ScreenRect, StageLayout } from './stageLayout';

/** loading: 불러오는 중이거나 그래픽 장치가 잠깐 끊긴 동안(2D 건반을 보여 준다) · ready: 3D 를 보여 준다 · off: 3D 를 쓸 수 없다 */
export type Hand3DStatus = 'loading' | 'ready' | 'off';

/** 건반 이름 한 개: 화면 자리(3D 칸 안의 무대 px)와 글자 */
export type NameLabel = { midi: number; text: string; x: number; y: number };

/** 누를 수 있는 건반 한 칸: 3D 그림 위에 얹는 투명한 버튼의 자리 */
export type KeyArea = ScreenRect & { midi: number; black: boolean; name: string; index: number };

/** 3D 그림 위에 얹는 것들의 자리 */
export type Placement = { layout: StageLayout; keys: KeyArea[]; names: NameLabel[] };

export type NameBand = 'top' | 'bottom';

/** 그림 배율의 범위. 1보다 작게 그리지 않아 작은 화면에서도 윤곽이 매끈하고, 1.5를 넘기지 않아 4K 화면에서도 느려지지 않는다 */
const MIN_DPR = 1;
const MAX_DPR = 1.5;
/** 이름표 가운데의 자리: 건반 앞 끝에서 안쪽으로 들어간 길이(cm). 손이 보이면 검은건반 사이(뒤쪽), 아니면 앞쪽 */
const NAME_DEPTH: Record<NameBand, number> = { top: 6.55, bottom: 0.95 };

/** 브라우저에 WebGL 이 있는지(없으면 2D 건반을 쓴다) */
export function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
  } catch {
    return false;
  }
}

function placementOf(scene: Hand3DScene, low: number, high: number, nameBand: NameBand): Placement {
  const { whites, blacks } = keyLayout(low, high);
  return {
    layout: scene.layout(),
    // 검은건반을 뒤에 두어 흰건반 위에서 먼저 눌리게 한다
    keys: [...whites, ...blacks].map((key) => ({
      ...scene.keyRect(key.midi), midi: key.midi, black: key.black, name: key.name, index: key.whiteIndex + 1,
    })),
    names: whites.map((key) => ({ ...scene.keyPoint(key.midi, NAME_DEPTH[nameBand]), midi: key.midi, text: key.name })),
  };
}

export function useHand3D(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  low: number,
  high: number,
  nameBand: NameBand,
  frame: HandFrame,
  afterRender: (scene: Hand3DScene) => void,
) {
  const [status, setStatus] = useState<Hand3DStatus>('loading');
  const [placement, setPlacement] = useState<Placement | null>(null);
  const { scale: zoom } = useStage();
  const live = useRef<{ scene: Hand3DScene; kick: () => void; fit: () => void } | null>(null);
  const latest = useRef({ low, high, nameBand, frame, afterRender, zoom });

  useEffect(() => {
    latest.current = { low, high, nameBand, frame, afterRender, zoom };
  });

  // 장면은 캔버스마다 한 번만 만든다. 건반 범위나 이름표 자리가 바뀔 때는 아래 두 효과가 같은 장면을 고친다
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (!webglAvailable()) {
      setStatus('off');
      return undefined;
    }
    let cancelled = false;
    let close = () => {};

    const open = async () => {
      const [{ loadHandAssets }, { createHand3DScene }] = await Promise.all([import('./assets'), import('./scene3d')]);
      const assets = await loadHandAssets();
      if (cancelled) return;
      const scene = createHand3DScene(canvas, assets, latest.current.low, latest.current.high);
      let raf = 0;
      let last = 0;

      const draw = () => {
        scene.render();
        latest.current.afterRender(scene);
      };
      const frameLoop = (now: number) => {
        raf = 0;
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        const moving = scene.step(dt);
        draw();
        if (moving) raf = requestAnimationFrame(frameLoop);
      };
      const kick = () => {
        if (raf) return;
        last = performance.now();
        raf = requestAnimationFrame(frameLoop);
      };
      const fit = () => {
        const { clientWidth, clientHeight } = canvas;
        if (!clientWidth || !clientHeight) return;
        // 무대는 transform 으로 늘리고 줄인다: 얹는 글자·버튼의 자리는 무대 px(clientWidth)로 세고, 그림의 화소 수는 눈에 보이는 크기에 맞춘다
        const now = latest.current;
        scene.resize(clientWidth, clientHeight, Math.min(MAX_DPR, Math.max(MIN_DPR, (window.devicePixelRatio || 1) * now.zoom)));
        setPlacement(placementOf(scene, now.low, now.high, now.nameBand));
        draw();
      };

      // 절전에서 깨어날 때처럼 그래픽 장치가 끊겼다 돌아오면 그림이 지워진 채로 남는다: 그동안 2D 를 보여 주고 돌아오면 다시 그린다
      const lost = () => setStatus('loading');
      const restored = () => {
        scene.setFrame(latest.current.frame);
        draw();
        setStatus('ready');
      };

      const observer = new ResizeObserver(fit);
      close = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        canvas.removeEventListener('webglcontextlost', lost);
        canvas.removeEventListener('webglcontextrestored', restored);
        scene.dispose();
        live.current = null;
      };
      scene.setFrame(latest.current.frame);
      fit();
      observer.observe(canvas);
      canvas.addEventListener('webglcontextlost', lost);
      canvas.addEventListener('webglcontextrestored', restored);
      live.current = { scene, kick, fit };
      setStatus('ready');
    };
    open().catch(() => {
      if (!cancelled) setStatus('off');
    });

    return () => {
      cancelled = true;
      close();
    };
  }, [canvasRef]);

  // 얹는 것들이 화면에 놓인 뒤에 움직임을 깨운다: 번호표는 그릴 때마다 손끝 위로 옮긴다
  useEffect(() => {
    if (status === 'ready') live.current?.kick();
  }, [status]);

  // 무대 폭은 그대로인데 배율만 바뀔 때(전체화면, 4K 화면): 크기 감시가 알아채지 못하므로 직접 맞춘다
  useEffect(() => {
    live.current?.fit();
  }, [zoom]);

  // 건반 범위(옥타브)와 이름표 자리(손 숨기기)
  useEffect(() => {
    if (!live.current) return;
    const { scene, kick } = live.current;
    scene.setRange(low, high);
    setPlacement(placementOf(scene, low, high, nameBand));
    kick();
  }, [low, high, nameBand]);

  // 손과 건반의 목표: 바뀌면 움직임을 다시 깨운다
  useEffect(() => {
    if (!live.current) return;
    live.current.scene.setFrame(frame);
    live.current.kick();
  }, [frame]);

  return { status, placement };
}
