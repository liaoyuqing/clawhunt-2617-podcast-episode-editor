import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyDemoStateFromUrl } from './mocks/demoState';
// TDesign 组件样式必须在自写样式之前引入，否则 Tabs 等 nav 项宽度为 0、标签点不到。
import 'tdesign-react/es/style/index.css';
import './styles.css';

// 演示状态开关必须在挂载前生效，否则首个 GET 已经拿到 draft 数据。
applyDemoStateFromUrl();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
