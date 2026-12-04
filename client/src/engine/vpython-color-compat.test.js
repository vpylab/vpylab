import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import vpythonApi from './vpython-api.py?raw';
import { standaloneRuntime } from '../../../server/shared/standalone-runtime.generated.js';
import { hasPython, runPythonJobs } from '../test/python-runner';

const code = `from vpython import *
assert color.green == vector(0, 1, 0)
assert color.purple == vector(0.4, 0.2, 0.6)
assert 색상['초록'] == color.green
assert 색상['보라'] == color.purple
sphere(color=color.green)
sphere(color=color.purple)
`;

describe.skipIf(!hasPython())('공식 VPython 색상 상수와 공유 HTML 일치', () => {
  it('편집기와 실제 내려받는 HTML이 같은 공식 RGB 값을 사용한다', () => {
    const editor = runPythonJobs([{ id: 'colors', label: 'editor', code }]).get('colors:editor');
    expect(editor.error).toBeNull();
    const colors = commands => commands.filter(c => c.action === 'create').map(c => c.color);
    expect(colors(editor.commands)).toEqual([[0, 1, 0], [0.4, 0.2, 0.6]]);
    // 내려받는 HTML은 편집기의 vpython-api.py를 그대로 싣는다(같은 색 상수).
    expect(standaloneRuntime.sources['vpython-api.py']).toBe(createHash('sha256').update(vpythonApi).digest('hex'));
  });
});
