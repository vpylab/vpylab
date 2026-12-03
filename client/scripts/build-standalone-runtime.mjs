#!/usr/bin/env node
/**
 * 내려받는 HTML의 실행기를 빌드해 server/shared/standalone-runtime.generated.js로 쓴다.
 *
 *   npm --prefix client run build:standalone          # 다시 만들기
 *   npm --prefix client run build:standalone -- --check   # 소스와 맞는지 확인만 (CI)
 *
 * 서버(Railway)는 server/ 폴더만 배포하고 client를 빌드하지 않으므로, 결과를 저장소에 함께 둔다.
 * 엔진(client/src/engine/·화면 구성 요소)을 고치면 이 명령을 다시 돌려 결과 파일도 커밋한다.
 * CI가 --check로 커밋된 파일이 지금 소스로 만든 결과와 같은지 확인한다.
 */
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const clientDir = fileURLToPath(new URL('..', import.meta.url));
const outFile = fileURLToPath(new URL('../../server/shared/standalone-runtime.generated.js', import.meta.url));
const outDir = path.join(clientDir, 'dist-standalone');
const check = process.argv.includes('--check');

const sha = (text) => createHash('sha256').update(text).digest('hex');
const engineFile = (name) => readFileSync(path.join(clientDir, 'src/engine', name), 'utf8');

await build({ configFile: path.join(clientDir, 'vite.standalone.config.js'), root: clientDir, logLevel: 'warn' });

const files = readdirSync(outDir);
const script = readFileSync(path.join(outDir, 'runtime.js'), 'utf8');
const cssName = files.find(name => name.endsWith('.css'));
const style = cssName ? readFileSync(path.join(outDir, cssName), 'utf8') : '';
rmSync(outDir, { recursive: true, force: true });

// <script>·<style> 안에 그대로 넣으므로 태그를 닫는 글자가 없어야 한다.
const safeScript = script.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
if (/<\/style/i.test(style)) throw new Error('실행기 CSS에 </style가 들어 있습니다.');

const threeVersion = JSON.parse(readFileSync(path.join(clientDir, 'node_modules/three/package.json'), 'utf8')).version;
const runtime = {
  threeVersion,
  // 내려받은 HTML이 편집기와 같은 파이썬 엔진을 싣는지 테스트가 확인하는 값
  sources: {
    'vpython-api.py': sha(engineFile('vpython-api.py')),
    'student-code-transform.py': sha(engineFile('student-code-transform.py')),
    'physical-kit.py': sha(engineFile('physical-kit.py')),
    'pyodide-worker.js': sha(engineFile('pyodide-worker.js')),
  },
  script: safeScript,
  style,
};

const text = `// 자동 생성 파일 — 직접 고치지 마세요. npm --prefix client run build:standalone 이 만듭니다.
// 내려받는 HTML(server/utils/standalone-template.js)에 싣는 편집기 엔진 묶음입니다 (client/vite.standalone.config.js).
export const standaloneRuntime = ${JSON.stringify(runtime)};
`;

if (check) {
  let current = '';
  try { current = readFileSync(outFile, 'utf8'); } catch { /* 없음 */ }
  if (current !== text) {
    console.error('server/shared/standalone-runtime.generated.js가 지금 소스와 다릅니다. npm --prefix client run build:standalone 을 실행하고 결과를 커밋하세요.');
    process.exit(1);
  }
  console.log('내려받는 HTML 실행기가 소스와 같습니다.');
} else {
  writeFileSync(outFile, text);
  console.log(`server/shared/standalone-runtime.generated.js — 스크립트 ${(safeScript.length / 1024).toFixed(0)}KB, 스타일 ${(style.length / 1024).toFixed(0)}KB, three ${threeVersion}`);
}
