import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// 실제 배포와 Vercel 미리보기는 '/'에 올린다(1.x 넘겨받기 조건, 설계서 8.3).
// GitHub Pages 미리보기처럼 하위 경로에 올릴 때만 VITE_BASE=/Melodica_Edu_Teacher/ 로 바꾼다.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss()],
});
