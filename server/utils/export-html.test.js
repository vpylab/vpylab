import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { generateStandaloneHTML } from './export-html.js';
import { generateStandaloneHTML as generateShared, STANDALONE_CSP } from './standalone-template.js';
import { standaloneRuntime } from '../shared/standalone-runtime.generated.js';
import course from '../../client/src/data/light-sound-course.js';

const engineFile = name => readFileSync(new URL('../../client/src/engine/' + name, import.meta.url), 'utf8');
const sha = text => createHash('sha256').update(text).digest('hex');
const editorTransform = engineFile('student-code-transform.py');

/** HTML 안의 일반 스크립트(코드·설정)를 실행해 작품 코드와 그림 목록을 꺼낸다 */
function pageConfig(html) {
  const script = html.match(/<script>\s*(const code = [\s\S]*?)<\/script>/);
  assert(script, '코드를 담은 스크립트가 없습니다');
  const window = {};
  runInNewContext(script[1], { window, atob, escape, decodeURIComponent });
  return window;
}

test('서버에 패키징한 학생 코드 변환기는 편집기와 같은 원본이다', () => {
  assert.equal(readFileSync(new URL('./student-code-transform.py', import.meta.url), 'utf8'), editorTransform);
});

test('내려받는 HTML의 실행기는 편집기와 같은 파이썬 엔진·Worker로 만든 것이다 (다르면 npm --prefix client run build:standalone)', () => {
  for (const name of ['vpython-api.py', 'student-code-transform.py', 'physical-kit.py', 'pyodide-worker.js']) {
    assert.equal(standaloneRuntime.sources[name], sha(engineFile(name)), `${name}이 바뀌었습니다. 실행기를 다시 빌드하세요.`);
  }
  const three = JSON.parse(readFileSync(new URL('../../client/node_modules/three/package.json', import.meta.url), 'utf8'));
  assert.equal(standaloneRuntime.threeVersion, three.version);
  // 사이트 안의 파일 주소를 쓰지 않는다(내려받은 파일은 file:// 이나 다른 사이트에서 열린다).
  assert(standaloneRuntime.script.includes('globalThis.__VPYLAB_CREATE_WORKER__()'));
  for (const sitePath of ['pyodide-worker.js?', '/silent.wav', 'assets/planets/', 'felt-quiet.mp3']) {
    assert(!standaloneRuntime.script.includes(sitePath), sitePath);
  }
});

test('서버와 브라우저의 공유 HTML은 같은 템플릿과 실행기를 사용한다', () => {
  const code = course.lessons[0].code;
  const options = { repoUrl: 'https://github.com/example/test', openInVpylabUrl: 'https://vpylab.vercel.app/sandbox' };
  assert.equal(generateStandaloneHTML(code, '소리 검증', options), generateShared(code, '소리 검증', options));
  assert(generateStandaloneHTML(code).includes(standaloneRuntime.script));
});

test('학생 코드는 어떤 글자든 그대로 다시 꺼낼 수 있다 (편집기에서 다시 열기)', () => {
  const code = 'print("</script><script>alert(1)</script>")\n# \\ ` ${value} 한글   끝\n';
  const page = generateStandaloneHTML(code, '검증');
  assert.equal(pageConfig(page).__VPYLAB_STANDALONE__.code, code);
  assert.equal((page.match(/<\/script>/g) || []).length, 3);
});

test('제목과 링크는 HTML로 해석되지 않는다', () => {
  const page = generateStandaloneHTML('', '<img src=x onerror=alert(1)>', { openInVpylabUrl: '"><script>alert(1)</script>', repoUrl: 'javascript:"x"' });
  assert(!page.includes('<img src=x'));
  assert(page.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert(!page.includes('"><script>alert(1)'));
  assert.equal(pageConfig(page).__VPYLAB_STANDALONE__.title, '<img src=x onerror=alert(1)>');
});

test('서버만 배포해도 사용한 사진과 출처가 HTML에 포함된다', () => {
  const earth = generateStandaloneHTML('sphere(texture=textures.earth)');
  const alias = generateStandaloneHTML('p = textures\nsphere(texture=getattr(p, name))');
  assert.equal((earth.match(/data:image\/jpeg;base64,/g) || []).length, 1);
  assert.match(earth, /Earth day map · three-globe/);
  const dark = generateStandaloneHTML('sphere(texture=textures.earth_dark)');
  for (const [html, name] of [[earth, 'earth'], [dark, 'earth_dark']]) {
    const bytes = readFileSync(new URL('../../client/src/assets/planets/' + name + '.jpg', import.meta.url), 'base64');
    const { planets } = pageConfig(html).__VPYLAB_ASSETS__;
    assert.deepEqual([...Object.keys(planets)], [name]);
    assert.equal(planets[name] === 'data:image/jpeg;base64,' + bytes, true);
  }
  assert.match(dark, /Reto Stöckli, NASA Earth Observatory/);
  assert.equal((alias.match(/data:image\/jpeg;base64,/g) || []).length, 6);
  assert.equal(generateStandaloneHTML('sphere()').includes('data:image/jpeg;base64,'), false);
});

test('펠트 피아노 녹음은 작품이 felt를 쓸 때만 싣는다', () => {
  assert.equal(pageConfig(generateStandaloneHTML('play_note("C4")')).__VPYLAB_ASSETS__.felt.length, 0);
  const felt = pageConfig(generateStandaloneHTML('play_note("C4", type="felt")')).__VPYLAB_ASSETS__.felt;
  assert.equal(felt.length, 2);
  assert(felt.every(uri => uri.startsWith('data:audio/mpeg;base64,')));
});

test('보안 정책: 그림은 https만 더 받고, 연결은 CDN·PyPI로 제한한다', () => {
  const page = generateStandaloneHTML('import segno\nbox(texture="https://example.com/a.png")');
  const csp = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(csp, STANDALONE_CSP);
  const directive = name => csp.split(';').map(part => part.trim()).find(part => part.startsWith(name + ' ')).split(/\s+/).slice(1);
  assert.deepEqual(directive('img-src'), ['blob:', 'data:', 'https:']);
  assert.deepEqual(directive('default-src'), ["'none'"]);
  // micropip이 pypi.org에서 정보를, files.pythonhosted.org에서 파일을 받는다. Pyodide·three.js는 CDN.
  assert.deepEqual(directive('connect-src').filter(origin => origin.startsWith('https:')),
    ['https://cdn.jsdelivr.net', 'https://unpkg.com', 'https://pypi.org', 'https://files.pythonhosted.org']);
  assert.deepEqual(directive('worker-src'), ['blob:']);
});

test('내려받은 HTML의 모듈 스크립트는 문법 검사(node --check)를 통과하고 고정 버전 three.js를 쓴다', () => {
  const page = generateStandaloneHTML('import segno\nimport numpi');
  const scripts = [...page.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const map = JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  assert.equal(map.imports.three, `https://cdn.jsdelivr.net/npm/three@${standaloneRuntime.threeVersion}/build/three.module.js`);
  const dir = mkdtempSync(join(tmpdir(), 'vpylab-export-'));
  try {
    const file = join(dir, 'page.mjs');
    writeFileSync(file, scripts[0][1]);
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
