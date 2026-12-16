import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { applyDisplaySettings } from './app/applyDisplaySettings';
import { registerOffline } from './offline/register';
import './styles/app.css';
import { waitForAppFont } from './styles/fontReady';

// 저장된 대비·움직임 설정을 첫 화면부터 적용한다(글꼴을 기다리는 동안 보통 대비가 먼저 비치지 않게)
applyDisplaySettings();

// 글자가 기기 글꼴로 먼저 나왔다가 바뀌는 깜박임을 막기 위해, 내장 글꼴을 부른 뒤(최대 3초) 화면을 그린다.
await waitForAppFont(document.fonts);

// 오프라인 준비와 새 버전 확인(빌드한 앱에서만). 화면은 기다리지 않는다
registerOffline();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
