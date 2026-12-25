import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const boot = (window as unknown as { __bootProgress?: (p: number, t?: string) => void }).__bootProgress;
boot?.(70, '準備戰鬥場景…');
createRoot(document.getElementById('root')!).render(<App />);
requestAnimationFrame(() => requestAnimationFrame(() => {
  boot?.(100, '完成');
  window.setTimeout(() => document.getElementById('boot-loader')?.remove(), 180);
}));
