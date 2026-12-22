import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// 실제 배포와 Vercel 미리보기는 '/'에 올린다(1.x 넘겨받기 조건, 설계서 8.3).
// GitHub Pages 미리보기처럼 하위 경로에 올릴 때만 VITE_BASE=/Melodica_Edu_Teacher/ 로 바꾼다.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    tailwindcss(),
    // 오프라인 (설계서 8.1 — 검증된 설정): 직접 쓴 짧은 서비스 워커에 빌드 결과 목록을 넣는다. 설치용 매니페스트는 만들지 않는다.
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/offline',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: false,
      // glb: 3D 손 모형(6차시 건반 칸). 오프라인에서도 받아 둬야 3D 손이 보인다.
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,webp,woff2,glb}'] },
    }),
  ],
});
