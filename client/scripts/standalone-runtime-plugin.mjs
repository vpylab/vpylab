/**
 * 내려받는 HTML의 실행기(vite.standalone.config.js)를 빌드할 때만 쓰는 변환.
 *
 * 내려받은 HTML은 편집기와 같은 엔진(pyodide-worker.js · vpython-api.py · vpython-bridge.js …)을 그대로 싣는다.
 * 엔진 소스는 고치지 않고, 사이트 안의 파일 주소처럼 내려받은 파일에서는 쓸 수 없는 몇 곳만 빌드할 때 바꾼다.
 *   - Worker: 사이트의 worker 파일 대신 페이지에 실은 소스로 만든 blob Worker
 *   - 행성 지도·펠트 녹음·서울 달 지도: 작품이 쓰는 것만 생성기가 data: 주소로 넣어 둔 값(window.__VPYLAB_ASSETS__)
 *   - 무음 파일(iOS 소리 잠금 해제): data: 주소
 *   - 쓰지 않는 무거운 경로(압축 지구 지도·Supabase·영어 UI 문구표)는 빼서 파일 크기를 줄인다
 * 바꿀 글자를 찾지 못하면 빌드를 멈춘다. 엔진 소스가 바뀌었는데 내려받은 HTML이 조용히 달라지는 일을 막는다.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 테스트(vitest)는 바꿀 글자만 읽으므로 파일은 빌드할 때 읽는다.
const silentWav = () => 'data:audio/wav;base64,' + readFileSync(fileURLToPath(new URL('../public/silent.wav', import.meta.url))).toString('base64');
const assets = 'globalThis.__VPYLAB_ASSETS__';

/** [파일 끝 경로, 찾을 글자 또는 정규식, 바꿀 글자(또는 만드는 함수), 최소 횟수] */
export const STANDALONE_REWRITES = [
  ['/src/engine/pyodide-singleton.js',
    "new Worker(new URL('./pyodide-worker.js', import.meta.url), { type: 'classic' })",
    'globalThis.__VPYLAB_CREATE_WORKER__()'],
  ['/src/engine/texture-system.js',
    /new URL\('\.\.\/assets\/planets\/(\w+)\.jpg', import\.meta\.url\)\.href/g,
    (_, name) => `(${assets}?.planets?.[${JSON.stringify(name)}] || '')`, 6],
  ['/src/engine/texture-system.js',
    'if (Object.hasOwn(surfaceImages, name)) {',
    'if (surfaceImages[name]) {'],
  ['/src/engine/texture-system.js',
    'texture = URL_LOADER.load(spec, ',
    `texture = URL_LOADER.load(${assets}?.images?.[spec] || spec, `],
  ['/src/engine/texture-system.js',
    'console.warn(`[texture] 로드 실패: ${spec}`, err?.message || err);',
    'console.warn(`[texture] 로드 실패: ${spec}`, err?.message || err); globalThis.__VPYLAB_TEXTURE_FAILED__?.(spec);'],
  ['/src/engine/texture-system.js',
    "import('./compressed-earth.js')",
    "Promise.reject(new Error('내려받은 HTML에는 압축 지구 지도가 없습니다.'))"],
  ['/src/engine/felt-sample.js',
    /new URL\('\.\.\/\.\.\/\.\.\/server\/shared\/instruments\/felt-(quiet|loud)\.mp3', import\.meta\.url\)\.href/g,
    (_, kind) => `(${assets}?.felt?.[${kind === 'quiet' ? 0 : 1}] || '')`, 2],
  ['/src/engine/felt-sample.js',
    "if (!ctx?.decodeAudioData || !ctx.createBufferSource || typeof fetch !== 'function') return null;",
    "if (!layers[0] || !layers[1] || !ctx?.decodeAudioData || !ctx.createBufferSource || typeof fetch !== 'function') return null;"],
  ['/src/engine/sound-system.js',
    "`${import.meta.env?.BASE_URL || '/'}silent.wav`",
    () => JSON.stringify(silentWav())],
  ['/src/stores/appStore.js',
    "await import('../lib/supabase')",
    '({ supabase: null })'],
  ['/src/i18n/ui-text.js',
    "import english from './catalogs/en-ui-text.json';",
    'const english = {};'],
];

export function standaloneRuntimeRewrites() {
  return {
    name: 'vpylab-standalone-runtime-rewrites',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      let changed = code;
      for (const [suffix, pattern, replacement, minimum = 1] of STANDALONE_REWRITES) {
        if (!file.endsWith(suffix)) continue;
        let count = 0;
        if (typeof pattern === 'string') {
          const parts = changed.split(pattern);
          count = parts.length - 1;
          if (count) changed = parts.join(typeof replacement === 'function' ? replacement() : replacement);
        } else {
          changed = changed.replace(pattern, (...match) => { count += 1; return replacement(...match); });
        }
        if (count < minimum) {
          throw new Error(`내려받는 HTML 빌드: ${suffix}에서 바꿀 글자를 찾지 못했습니다 (${String(pattern).slice(0, 80)}). `
            + 'client/scripts/standalone-runtime-plugin.mjs를 엔진 소스에 맞게 고치세요.');
        }
      }
      return changed === code ? null : { code: changed, map: null };
    },
  };
}

/** index.css를 그대로 쓰되 Tailwind는 내려받은 화면이 쓰는 파일만 훑고, 바깥 글꼴은 받지 않는다. */
export function standaloneStyles() {
  return {
    name: 'vpylab-standalone-styles',
    enforce: 'pre',
    transform(code, id) {
      if (!id.split('?')[0].endsWith('/src/index.css')) return null;
      if (!code.includes('@import "tailwindcss";')) throw new Error('내려받는 HTML 빌드: index.css의 tailwindcss 가져오기를 찾지 못했습니다.');
      const sources = ['../src/standalone', '../src/components/viewport', '../../server/shared/widget-panel.js']
        .map(path => `@source "${fileURLToPath(new URL(path, new URL('../src/', import.meta.url)))}";`).join('\n');
      return {
        code: code
          .replace(/@import url\('https:\/\/[^']+'\);\n?/g, '')
          .replace('@import "tailwindcss";', `@import "tailwindcss" source(none);\n${sources}`),
        map: null,
      };
    },
  };
}
