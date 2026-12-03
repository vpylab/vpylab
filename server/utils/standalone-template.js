/**
 * VPyLab — 독립 HTML 내보내기 (v4: 편집기와 같은 엔진)
 *
 * 학생 코드를 HTML 파일 하나로 만든다. 파일 안의 실행기는 편집기와 같은 엔진을 그대로 묶은 것이다
 * (server/shared/standalone-runtime.generated.js ← client/vite.standalone.config.js).
 *   - 파이썬: 편집기와 같은 Worker(pyodide-worker.js)에 같은 vpython-api.py · 학생 코드 변환기 · physical-kit.py
 *   - 화면: 편집기와 같은 렌더러(vpython-bridge.js와 각 시스템)와 3D 화면(Viewport3D) — 위젯·그래프·여러 캔버스·
 *     3D 글자·소리까지 편집기와 같은 명령으로 그린다. 그래서 편집기에서 되는 GlowScript 코드는 내려받은 파일에서도 같다.
 *   - 받는 것: Pyodide·three.js는 고정 버전 CDN(jsDelivr, 실패하면 unpkg), import한 패키지는 PyPI,
 *     그림 주소(https)는 그 사이트가 다른 페이지에서 쓰는 것을 허용하면(CORS) 그대로 보인다.
 *   - 파일에 싣는 것: 작품이 쓰는 행성 지도와 펠트 피아노 녹음만 data: 주소로.
 *
 * 엔진을 고치면 `npm --prefix client run build:standalone`으로 실행기를 다시 만들고 결과 파일을 커밋한다.
 * CI가 커밋된 실행기가 지금 소스와 같은지 확인한다.
 */

import { earthDayLicense } from '../shared/earth-day-license.js';
import { standaloneRuntime } from '../shared/standalone-runtime.generated.js';

/**
 * HTML 엔티티 이스케이프 (XSS 방지)
 */
function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** <script> 안에 넣는 JSON — 태그를 닫는 글자와 줄 구분 문자를 이스케이프한다 */
function scriptJSON(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// 페이지 보안 정책. 그림(img-src)은 https 주소를 허용한다(작품이 인터넷 그림을 texture로 쓰는 일이 많다 —
// docs/SCOPE.md 2026-12-03 결정). 그 밖의 연결은 CDN·PyPI뿐이고, 파이썬 Worker는 편집기와 같이 네트워크 함수를 지운다.
// data:는 페이지에 실은 녹음을 fetch로 읽기 위해 connect-src에 둔다.
export const STANDALONE_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://unpkg.com blob:",
  "style-src 'unsafe-inline'",
  'connect-src https://cdn.jsdelivr.net https://unpkg.com https://pypi.org https://files.pythonhosted.org blob: data:',
  'img-src blob: data: https:',
  'media-src data: blob: https://raw.githubusercontent.com/greatsong/dugun-assets/',
  'font-src https://cdn.jsdelivr.net data:',
  'worker-src blob:',
].join('; ') + ';';

/**
 * 학생 코드를 독립 실행 가능한 HTML 문자열로 변환
 * @param {string} code - 학생 Python 코드
 * @param {string} title - 작품 제목
 * @param {{openInVpylabUrl?: string, repoUrl?: string}} [options]
 * @param {string} [_transformSource] - 예전 인자(쓰지 않음). 변환기는 실행기에 들어 있다.
 * @param {string[]} [feltLayers] - 펠트 피아노 두 녹음의 data: 주소(작품이 'felt'를 쓸 때만 싣는다)
 * @param {Record<string,string>} [planetMaps] - 작품이 쓰는 행성 지도의 data: 주소
 * @returns {string} HTML 문자열
 */
export function generateStandaloneHTML(code, title = 'VPyLab', options = {}, _transformSource, feltLayers = [], planetMaps = {}) {
  code = String(code ?? '');
  // Base64로 안전하게 코드 임베딩. code-file.js가 같은 줄에서 코드를 다시 꺼낸다(내려받은 HTML을 편집기에서 열기).
  const base64Code = btoa(unescape(encodeURIComponent(code)));

  // 명시한 펠트 작품만 두 녹음을 함께 싣습니다. 나머지 음색은 합성합니다.
  const samples = code.includes('felt') ? feltLayers : [];
  const sampleCredit = samples.length ? ' · <a href="https://github.com/sfzinstruments/SalamanderGrandPiano">Piano samples by Alexander Holm</a> (<a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>, excerpts converted to mono and filtered)' : '';
  const planetCredit = [
    planetMaps.earth && '<a href="https://github.com/vasturiano/three-globe/blob/46eb4aaa1837311ab0df3f02b35129e041c11e2f/example/img/earth-day.jpg">Earth day map · three-globe</a>',
    planetMaps.earth_dark && '<a href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/">Earth · Reto Stöckli, NASA Earth Observatory</a>',
    planetMaps['lroc-color'] && '<a href="https://svs.gsfc.nasa.gov/4720/">Moon · NASA/Goddard Space Flight Center Scientific Visualization Studio, LROC, Arizona State University</a>',
    Object.keys(planetMaps).some(name => !['earth', 'earth_dark', 'lroc-color'].includes(name)) && '<a href="https://github.com/vpylab/vpylab">Model surfaces · VPyLab (AGPL-3.0-or-later)</a>',
  ].filter(Boolean).map(credit => ' · ' + credit).join('');
  // 보안: 제목을 HTML 엔티티로 이스케이프 (저장형 XSS 방지)
  const safeTitle = escapeHTML(title);
  const safeOpenInVpylabUrl = options.openInVpylabUrl ? escapeHTML(options.openInVpylabUrl) : '';
  const safeRepoUrl = options.repoUrl ? escapeHTML(options.repoUrl) : 'https://github.com/vpylab/vpylab';
  const openInVpylabLink = safeOpenInVpylabUrl
    ? ` · <a href="${safeOpenInVpylabUrl}" target="_blank">VPyLab에서 열기</a>`
    : '';

  // 실행기가 읽는 그림·녹음. 행성 지도는 기본 재질 이름으로, 서울 관측소 달 지도는 작품이 쓴 주소로 찾는다.
  const { 'lroc-color': lroc, ...planets } = planetMaps;
  const assets = {
    planets,
    images: lroc ? { '/projects/seoul-moon/lroc-color.jpg': lroc } : {},
    felt: samples.length === 2 ? samples : [],
  };
  const { threeVersion, script, style } = standaloneRuntime;

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${STANDALONE_CSP}">
  <meta name="generator" content="VPyLab">
  <title>${safeTitle} — VPyLab</title>
  <style>${style}</style>
</head>
<body>
  <div id="info">${safeTitle} · <a href="${safeRepoUrl}" target="_blank">GitHub</a>${openInVpylabLink}${sampleCredit}${planetCredit}</div>
  ${planetMaps.earth ? '<!--\n' + earthDayLicense + '\n-->' : ''}
  <div id="vpylab-root"></div>
  <noscript>이 작품을 보려면 자바스크립트를 켜 주세요. / Please enable JavaScript.</noscript>

  <script>
    const code = decodeURIComponent(escape(atob('${base64Code}')));
    window.__VPYLAB_STANDALONE__ = { code: code, title: ${scriptJSON(String(title))} };
    window.__VPYLAB_ASSETS__ = ${scriptJSON(assets)};
  </script>
  <script type="importmap">
  { "imports": { "three": "https://cdn.jsdelivr.net/npm/three@${threeVersion}/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@${threeVersion}/examples/jsm/" } }
  </script>
  <script type="module">${script}</script>
</body>
</html>`;
}

/**
 * HTML 문자열을 파일로 다운로드
 */
export function downloadHTML(html, filename = 'vpylab-project.html') {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
