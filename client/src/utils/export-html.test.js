/**
 * 내려받는 HTML — 편집기와 같은 엔진을 싣는지, 작품이 쓰는 그림·녹음만 싣는지 확인한다.
 * 실행 동작(도형·소리·이벤트) 자체는 편집기 엔진 테스트(vpython-*.test.js 등)가 검사한다. 내려받은 HTML은 그
 * 엔진을 그대로 묶은 실행기(server/shared/standalone-runtime.generated.js)로 돌기 때문이다.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { generateProjectHTML, generateStandaloneHTML } from './export-html';
import { extractCodeFromText } from './code-file';
import { standaloneRuntime } from '../../../server/shared/standalone-runtime.generated.js';
import { STANDALONE_REWRITES } from '../../scripts/standalone-runtime-plugin.mjs';
import vpythonApi from '../engine/vpython-api.py?raw';
import transform from '../engine/student-code-transform.py?raw';
import physicalKit from '../engine/physical-kit.py?raw';
import worker from '../engine/pyodide-worker.js?raw';

const sha = text => createHash('sha256').update(text).digest('hex');

describe('내려받는 HTML의 실행기', () => {
  it('편집기와 같은 vpython-api.py·변환기·physical-kit·Worker로 만들었다 (다르면 npm run build:standalone)', () => {
    expect(standaloneRuntime.sources).toEqual({
      'vpython-api.py': sha(vpythonApi),
      'student-code-transform.py': sha(transform),
      'physical-kit.py': sha(physicalKit),
      'pyodide-worker.js': sha(worker),
    });
  });

  it('빌드할 때 바꾸는 엔진 소스의 글자가 모두 그대로 있다', () => {
    for (const [suffix, pattern, , minimum = 1] of STANDALONE_REWRITES) {
      const source = readFileSync(new URL('../..' + suffix, import.meta.url), 'utf8');
      const count = typeof pattern === 'string' ? source.split(pattern).length - 1 : (source.match(pattern) || []).length;
      expect(count, `${suffix}: ${pattern}`).toBeGreaterThanOrEqual(minimum);
    }
  });

  it('편집기에서 다시 열 수 있게 학생 코드를 그대로 싣는다', () => {
    const code = 'Web VPython 3.2\nprint("</script>") # 한글 ` ${x}\n';
    const html = generateStandaloneHTML(code, '<b>제목</b>');
    expect(extractCodeFromText(html, 'work.html').code).toBe(code);
    expect(html).toContain('<title>&lt;b&gt;제목&lt;/b&gt; — VPyLab</title>');
    expect(html).toContain(standaloneRuntime.script);
  });
});

it('내려받는 작품이 쓰는 천체만 JPEG로 넣고 지구 관측 자료의 출처를 보인다', async () => {
  const empty = await generateProjectHTML('sphere()');
  const earth = await generateProjectHTML('sphere(texture=textures.earth)');
  expect(empty).not.toContain('data:image/jpeg;base64,');
  expect(earth.match(/data:image\/jpeg;base64,/g)).toHaveLength(1);
  expect(earth).toContain('Earth day map · three-globe');
  const dark = await generateProjectHTML('sphere(texture=textures.earth_dark)');
  expect(dark.match(/data:image\/jpeg;base64,/g)).toHaveLength(1);
  expect(dark).toContain('Reto Stöckli, NASA Earth Observatory');
  expect(dark).not.toContain('Earth day map · three-globe');
});

it('펠트 피아노 녹음은 felt를 쓰는 작품에만 싣는다', () => {
  const assets = html => JSON.parse(html.match(/window\.__VPYLAB_ASSETS__ = (\{.*\});/)[1]);
  expect(assets(generateStandaloneHTML('play_note("C4")')).felt).toEqual([]);
  expect(assets(generateStandaloneHTML('play_note("C4", type="felt")')).felt).toHaveLength(2);
});
