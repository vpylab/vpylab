import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { standaloneRuntimeRewrites, standaloneStyles } from './scripts/standalone-runtime-plugin.mjs';

/**
 * 내려받는 HTML(server/utils/standalone-template.js)에 싣는 실행기.
 * 편집기와 같은 엔진(Worker · vpython-api.py · 변환기 · 렌더러 · 화면)을 ES 모듈 하나로 묶는다.
 * three.js는 지금처럼 고정 버전 CDN에서 받는다(import map). 묶으면 파일마다 약 0.7MB가 늘어난다.
 * 직접 부르지 말고 `npm --prefix client run build:standalone`을 쓴다. 결과는 server/shared/standalone-runtime.generated.js.
 */
export default defineConfig({
  plugins: [standaloneStyles(), standaloneRuntimeRewrites(), react(), tailwindcss()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    minify: true,
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: 1024 * 1024,
    lib: {
      entry: 'src/standalone/main.jsx',
      formats: ['es'],
      fileName: () => 'runtime.js',
      cssFileName: 'runtime',
    },
    rollupOptions: {
      external: (id) => id === 'three' || id.startsWith('three/addons/') || id.startsWith('three/examples/jsm/'),
      output: { codeSplitting: false, minify: true },
    },
  },
});
