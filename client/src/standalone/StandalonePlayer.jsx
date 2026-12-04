import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Viewport3D from '../components/viewport/Viewport3D';
import usePyodide from '../hooks/usePyodide';
import { processBatch, clearScene } from '../engine/vpython-bridge';
import { clearRegistry } from '../engine/object-registry';
import {
  ensureAudioReady, stopAllSounds, stopBgm, getAudioState, subscribeAudioState,
} from '../engine/sound-system';

const MAX_LINES = 500;

/** 편집기 출력 창처럼 파이썬 오류에 줄 번호·설명·고칠 점을 붙인다(textContent로만 그린다). */
function errorText(message, details) {
  const explained = details?.explanation;
  if (!explained) return String(message || '오류가 났습니다.');
  const parts = [];
  if (Number.isInteger(explained.line)) parts.push(`${explained.line}번 줄 · ${explained.title}`);
  else parts.push(explained.title);
  if (details.codeLine && Number.isInteger(explained.line)) parts.push(`  ${details.codeLine.trim()}`);
  if (explained.explanation) parts.push(explained.explanation);
  if (explained.hint) parts.push(`고칠 점: ${explained.hint}`);
  parts.push(`(${details.type}: ${details.pyMessage})`);
  return parts.join('\n');
}

/**
 * 내려받은 HTML의 화면. 편집기와 같은 Worker·렌더러·3D 화면(Viewport3D)을 쓰고,
 * 시작 버튼(소리 잠금 해제)·정지·다시 실행·출력 창만 덧붙인다.
 */
export default function StandalonePlayer({ config }) {
  const sceneRef = useRef(null);
  const consoleRef = useRef(null);
  const pendingStartRef = useRef(false);
  const startProgramRef = useRef(null);
  const lineIdRef = useRef(0);
  const [lines, setLines] = useState([]);
  const [started, setStarted] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const audio = useSyncExternalStore(subscribeAudioState, getAudioState, getAudioState);

  const addLine = useCallback((text, kind = 'log') => {
    const id = ++lineIdRef.current;
    setLines(previous => [...previous.slice(-(MAX_LINES - 1)), { id, kind, text: String(text ?? '') }]);
  }, []);

  const handleBatch = useCallback((commands) => {
    if (sceneRef.current) processBatch(commands, sceneRef.current);
  }, []);

  const {
    initWorker, runCode, stopExecution, isReady, isRunning, isLoading, progress, progressMessage,
  } = usePyodide({
    onOutput: addLine,
    onError: (message, details) => { addLine(errorText(message, details), 'error'); stopAllSounds(); },
    onBatch: handleBatch,
    onDone: ({ stopped } = {}) => { if (stopped) stopAllSounds(); },
    // 시작을 엔진 준비 전에 눌렀으면 준비되는 대로 실행한다.
    onReady: () => {
      if (!pendingStartRef.current) return;
      pendingStartRef.current = false;
      startProgramRef.current?.();
    },
    locale: 'ko',
  });

  // 시작 버튼을 누르기 전에 파이썬 엔진을 미리 받아 둔다.
  useEffect(() => { void initWorker(); }, [initWorker]);

  // 그림을 다른 사이트에서 받지 못했을 때(그 사이트가 다른 페이지에서 쓰는 것을 허용하지 않음) 알린다.
  useEffect(() => {
    const reported = new Set();
    globalThis.__VPYLAB_TEXTURE_FAILED__ = (spec) => {
      if (reported.has(spec) || !/^https?:/i.test(String(spec))) return;
      reported.add(spec);
      addLine(`⚠️ 그림을 불러오지 못했습니다: ${spec}\n   그 사이트가 다른 페이지에서 그림을 쓰는 것을 허용하지 않거나(CORS) 주소가 바뀌었습니다. 다른 그림 주소(https)를 쓰거나 VPyLab 편집기에서 확인하세요. / This image host does not allow use on other sites.`, 'warning');
    };
    return () => { delete globalThis.__VPYLAB_TEXTURE_FAILED__; };
  }, [addLine]);

  const startProgram = useCallback(() => {
    stopAllSounds();
    if (sceneRef.current) clearScene(sceneRef.current);
    clearRegistry();
    sceneRef.current?._cameraSystem?.onCodeStart?.();
    setLines([]);
    setHasRun(true);
    runCode(String(config.code ?? ''));
  }, [config.code, runCode]);

  useEffect(() => { startProgramRef.current = startProgram; }, [startProgram]);

  const start = () => {
    setStarted(true);
    // 시작 버튼은 사용자 동작이므로 여기서 소리 잠금을 푼다(iOS 무음 스위치 포함).
    ensureAudioReady().catch(() => {});
    if (isReady) startProgram();
    else pendingStartRef.current = true;
  };

  const stop = () => {
    pendingStartRef.current = false;
    stopExecution();
    stopAllSounds();
    stopBgm();
  };

  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const playing = isRunning || audio.playing;
  const loadingText = isLoading
    ? `Python 엔진 로딩 중... ${progress ? `${progress}%` : ''} ${progressMessage || ''}`.trim()
    : '';

  return (
    <div className="vpylab-standalone" data-vpylab-standalone="">
      <div className="vpylab-standalone-stage">
        <Viewport3D sceneRef={sceneRef} onSceneReady={() => {}} controls={{ onRun: startProgram, onStop: stop, isRunning: playing, isReady }} />
      </div>

      {!started && (
        <div className="vpylab-standalone-start">
          <button type="button" id="vpylab-start" onClick={start} aria-label="클릭하여 시작 / Start">
            <span className="vpylab-standalone-start-icon" aria-hidden="true">▶</span>
            <span>클릭하여 시작 / Start</span>
          </button>
          {loadingText && <div className="vpylab-standalone-loading-text">{loadingText}</div>}
        </div>
      )}

      <div id="loading" className={started && !isReady && !hasRun ? '' : 'done'} aria-hidden={!started || isReady}>
        <div>{loadingText || 'Python 엔진 로딩 중...'}</div>
        <div className="bar"><div className="fill" id="progress" style={{ width: `${progress || 0}%` }} /></div>
      </div>

      {started && (
        playing ? (
          <button id="stop-playback" type="button" className="vpylab-standalone-action" onClick={stop}>정지 / Stop</button>
        ) : (
          <button id="run-again" type="button" className="vpylab-standalone-action" onClick={startProgram} disabled={!isReady}>
            {hasRun ? '다시 실행 / Run again' : '실행 / Run'}
          </button>
        )
      )}

      <div id="console" ref={consoleRef} className={lines.length ? 'visible' : ''} role="log" aria-live="polite">
        {lines.map(line => <div key={line.id} className={`line --${line.kind}`}>{line.text}</div>)}
      </div>
    </div>
  );
}
