// 내려받은 HTML의 실행기 — 편집기와 같은 엔진을 그대로 쓴다(vite.standalone.config.js).
import './memory-storage.js';
import workerSource from '../engine/pyodide-worker.js?raw';
import { createRoot } from 'react-dom/client';
import StandalonePlayer from './StandalonePlayer.jsx';
import '../index.css';
import './standalone.css';

// 사이트에 있는 worker 파일 대신, 페이지에 실은 같은 소스로 Worker를 만든다(빌드 변환이 이 함수를 부른다).
let workerUrl = null;
globalThis.__VPYLAB_CREATE_WORKER__ = () => {
  workerUrl ??= URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  return new Worker(workerUrl, { type: 'classic' });
};

const config = globalThis.__VPYLAB_STANDALONE__ || {};
const mount = document.getElementById('vpylab-root');
if (mount) createRoot(mount).render(<StandalonePlayer config={config} />);
