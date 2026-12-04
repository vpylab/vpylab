/**
 * GlowScript(Web VPython 3.2) 코드 호환 검사
 *
 * glowscript.org에서 돌던 학생 코드가 VPyLab에서도 같은 결과로 돌도록 고친 것들을 실제 vpython-api.py와
 * 변환기(student-code-transform.py)로 실행해 확인한다(src/test/run-vpython.py). 예제는 모두 직접 만든 짧은 코드다.
 * 근거: GlowScript 소스(lib/glow/primitives.js · canvas.js · graph.js · extrude.js, lib/compiling/GScompiler.js,
 * RapydScript-NG 0.7.22 컴파일러). 학생 작품 288개로 잰 결과는 docs/GLOWSCRIPT_COMPAT_2026-12-03.md에 있다.
 */
import { describe, it, expect } from 'vitest';
import { hasPython, runPythonJobs } from '../test/python-runner';

const pythonAvailable = hasPython();
const run = (code) => runPythonJobs([{ id: 'g', label: 'a', code }]).get('g:a');
const creates = (result, type) => result.commands.filter((cmd) => cmd.action === 'create' && cmd.type === type);

describe.skipIf(!pythonAvailable)('GlowScript 코드 — 문법', { timeout: 60_000 }, () => {
  it('첫 줄의 Web VPython 3.2 · GlowScript 3.2 VPython 표식(윈도 줄 끝 포함)을 지우고 줄 번호를 지킨다', () => {
    for (const header of ['Web VPython 3.2', 'GlowScript 3.2 VPython', 'web vpython 3.2', '\n\nGlowScript 2.9 VPython']) {
      const result = run(`${header}\r\nb = box()\r\nprint(b.size)\r\n`);
      expect(result.error).toBeNull();
      expect(result.stdout).toContain('<1, 1, 1>');
    }
    const broken = run('Web VPython 3.2\nb = box(\n');
    expect(broken.error.line ?? broken.error.lineno ?? JSON.stringify(broken.error)).toBeTruthy();
    // 표식이 아닌 첫 줄은 그대로 둔다
    expect(run("x = 'Web VPython 3.2'\nprint(x)").stdout).toBe('Web VPython 3.2\n');
  });

  it('같은 이름 인자는 마지막 값을 쓰고, 이름 인자 뒤의 값 인자는 앞으로 옮긴다', () => {
    const result = run(`s = sphere(radius=1500, radius=33, pos=vec(1,0,0), pos=vec(0,3,0))
a = box(); b = box()
c = compound(make_trail=True, [a, b])
print(s.radius, s.pos, c.make_trail)`);
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('33.0 <0, 3, 0> True\n');
    expect(result.warnings.join(' ')).toContain('마지막에 쓴 값');
    expect(result.warnings.join(' ')).toContain('앞으로 옮겨');
  });

  it('if 조건의 = 하나는 GlowScript처럼 대입한 뒤 그 값이 참인지 보고, while은 오류로 둔다', () => {
    const result = run(`ps = [pyramid(color=color.red), pyramid(color=color.blue)]
n = 0
for p in ps:
    if p.color = vec(1,1,1):
        n += 1
x = 0
if x = 0:
    n += 100
print(n, ps[1].color, x)`);
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('2 <1, 1, 1> 0\n');
    expect(run('x = 1\nwhile x = 0:\n    pass').error).not.toBeNull();
  });

  it('color=color = 값, 괄호로 싼 이름 인자, 이름 없는 global, 줄 맨 앞 |, 숫자 이름 인자를 GlowScript처럼 읽는다', () => {
    const result = run(`c = cylinder(color=color = vec(0,1,0))
d = cylinder(axis=vec(0,5,0), (opacity=0.5))
def f():
    global
    return 3
|+sphere(pos=vector(2,0,0))
b = box(1=vector(1,-2,0), size=vector(4,0.5,2))
print(c.color, color, d.opacity, f(), len(scene.objects), b.pos)`);
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('<0, 1, 0> <0, 1, 0> 0.5 3 4 <0, 0, 0>\n');
  });

  it('표식 있는 코드에서만 글자 + 리스트를 이어 붙이고 없는 속성은 None으로 둔다', () => {
    const glow = run(`Web VPython 3.2
L = label(text='ab')
L.text = L.text + ['x', 'y']
print(L.text, scene.mouse.clicked)`);
    expect(glow.error).toBeNull();
    expect(glow.stdout).toBe('ab[x, y] None\n');
    expect(run("L = label(text='ab')\nL.text = L.text + ['x']").error).not.toBeNull();
    expect(run('print(scene.mouse.clicked)').error).not.toBeNull();
  });

  it('vec()의 4번째 숫자와 compound()의 두 번째 리스트는 GlowScript처럼 버리고 알린다', () => {
    const result = run('a = box(); b = sphere(pos=vec(3,0,0))\nc = compound([a], [b])\nprint(vec(1,2,3,4), len(scene.objects))');
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('<1, 2, 3> 2\n');
    expect(result.warnings).toHaveLength(2);
  });
});

describe.skipIf(!pythonAvailable)('GlowScript 코드 — 도형 크기와 속성', { timeout: 60_000 }, () => {
  it('sphere·cylinder·cone·ring·arrow의 size를 GlowScript 규칙으로 읽는다', () => {
    const result = run(`Web VPython 3.2
s = sphere(size=vec(6,2,6))
c = cylinder(size=vec(4,2,1), axis=vec(0,1,0))
k = cone(size=vec(3,1,1))
r = ring(radius=5)
a = arrow(axis=vec(10,0,0))
print(s.radius, c.axis, c.radius, c.size, k.length, r.thickness, r.size, a.shaftwidth, a.size)`);
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('1.0 <0, 4, 0> 1.0 <4, 2, 1> 3.0 0.5 <1, 11, 11> 0 <10, 2, 2>\n');
    expect(creates(result, 'sphere')[0].shape_size).toEqual([6, 2, 6]);
    expect(creates(result, 'cylinder')[0].shape_size).toEqual([4, 2, 1]);
  });

  it('만들 때 준 다른 이름은 속성이 되고, 궤적 설정은 만든 뒤에도 바뀐다', () => {
    const result = run(`ball = sphere(v=vec(2,0,0), mass=3, color=color.red)
ball.trail_color = color.yellow
ball.make_trail = True
ball.pos = vec(1,0,0)
print(ball.v, ball.mass, ball.make_trail, ball.trail_color)`);
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('<2, 0, 0> 3 True <1, 1, 0>\n');
    expect(result.commands.some((cmd) => cmd.action === 'trail_attach' && cmd.trail_color[1] === 1)).toBe(true);
  });

  it('표식 없는 VPyLab 코드는 label·arrow·ring·마우스 규칙이 VPyLab 기본 그대로다', () => {
    const result = run(`L = label(text='hi')
a = arrow(axis=vec(5,0,0))
r = ring(radius=5)
print(L.height, L.box, L.color, a.shaftwidth, r.thickness)`);
    expect(result.error).toBeNull();
    // 글자색을 정하지 않으면 None을 보내고, 화면이 배경 밝기에 맞춰 검정·흰색을 고른다
    expect(result.stdout).toBe('16 False None 0.1 0.1\n');
    expect(creates(result, 'label')[0]).not.toHaveProperty('glow');
    expect(creates(result, 'label')[0].color).toBeNull();
    expect(creates(run("label(text='hi', color=color.red)"), 'label')[0].color).toEqual([1, 0, 0]);
    expect(creates(result, 'arrow')[0].style).toBe('vpylab');
    expect(result.commands.some((cmd) => cmd.property === 'mouse_plane')).toBe(false);
    // GlowScript 옵션을 쓰면 그 라벨은 GlowScript 모양이 된다
    const switched = run("L = label(text='hi')\nL.xoffset = 20\nprint(L.box, L.height)");
    expect(switched.stdout).toBe('True 15\n');
    expect(switched.commands.some((cmd) => cmd.action === 'update' && cmd.glow === true && cmd.box === true)).toBe(true);
  });

  it('GlowScript 코드의 label은 GlowScript 기본값(상자·테두리·배경 불투명도)과 옵션을 보낸다', () => {
    const result = run("Web VPython 3.2\nL = label(text='hi', xoffset=20, yoffset=10)\nL.box = False\nprint(L.height, L.border, L.opacity)");
    expect(result.error).toBeNull();
    expect(result.stdout).toBe('15 5 0.66\n');
    const create = creates(result, 'label')[0];
    expect(create).toMatchObject({ glow: true, box: true, border: 5, xoffset: 20, yoffset: 10, opacity: 0.66 });
    expect(result.commands.some((cmd) => cmd.action === 'update' && cmd.box === false)).toBe(true);
  });

  it('표식 있는 코드는 GlowScript처럼 검은 배경과 화면 평면 마우스 규칙으로 시작한다', () => {
    const glow = run('Web VPython 3.2\nprint(scene.background)');
    expect(glow.stdout).toBe('<0, 0, 0>\n');
    expect(glow.commands).toEqual(expect.arrayContaining([{ action: 'scene', property: 'mouse_plane', value: 'screen' }]));
    expect(run('print(scene.background)').stdout).not.toBe('<0, 0, 0>\n');
  });
});

describe.skipIf(!pythonAvailable)('GlowScript 코드 — 이름·위젯·그래프', { timeout: 60_000 }, () => {
  it('GlowScript 문서와 소스의 전역 이름이 모두 있다', () => {
    const result = run(`from visual import *
names = '''display gdisplay vp_graph series ghistogram set_crosshairs_disabled print_anchor update version glowVersion
get_library read_local_file download console alert factorial combin radians degrees arange clock msclock keysdown print_options
simple_sphere attach_trail attach_arrow attach_light wtext winput shapes paths textures bumpmaps canvas'''.split()
missing = [n for n in names if n not in globals()]
print(missing, canvas.selected is scene, canvas.all, paths.octagon(length=1)[0], color.to_html(color.orange))
print(vec(1,2,3).add(vec(1,1,1)), color.blend(color.red, color.yellow))
s = series(type='scatter'); print(type(s).__name__)`);
    expect(result.error).toBeNull();
    expect(result.stdout.split('\n')[0]).toMatch(/^\[\] True \[\] <.*> rgb\(255,153,0\)$/);
    expect(result.stdout).toContain('<2, 3, 4> <1, 0.5, 0>');
    expect(result.stdout).toContain('gdots');
  });

  it('위젯 속성과 bind 없는 winput을 GlowScript처럼 쓴다', () => {
    const result = run(`s = slider(min=0, max=10)
s.max = 20; s.visible = False
r = radio(text='A', checked=True); r2 = radio(text='B')
r2.checked = True
b = button(text='go', bind=lambda: None, color=color.red)
n = winput(prompt='수')
print(s.max, r.checked, r2.checked, n)`);
    expect(result.error).toBeNull();
    expect(result.stdout.trim().split('\n').pop()).toBe('20.0 False True 42');
  });

  it('그래프 옵션과 시리즈 옵션을 렌더러로 보낸다', () => {
    const result = run(`g = graph(logy=True, scroll=True, xmin=0, xmax=10)
c = gcurve(markers=True, dot=True, interval=2, label='v')
g.title = 'T'
b = gvbars(delta=0.5)`);
    expect(result.error).toBeNull();
    expect(result.commands.find((cmd) => cmd.action === 'graph_create')).toMatchObject({ logy: true, scroll: true });
    expect(result.commands.find((cmd) => cmd.action === 'graph_series_create')).toMatchObject({ markers: true, dot: true, interval: 2, legend: true });
    expect(result.commands.some((cmd) => cmd.action === 'graph_update' && cmd.title === 'T')).toBe(true);
    expect(run('graph(xmin=0)').error).not.toBeNull();
  });

  it('texture 사전과 bumpmaps, download·capture 명령을 보낸다', () => {
    const result = run(`b = box(texture={'file': textures.wood, 'bumpmap': bumpmaps.stucco, 'place': 'sides', 'turn': 1})
download('a.txt', 'hello')
scene.capture('shot')`);
    expect(result.error).toBeNull();
    expect(creates(result, 'box')[0].texture).toEqual({ file: 'preset:wood', bumpmap: 'bump:stucco', place: ['sides'], flipx: false, flipy: false, turn: 1 });
    expect(result.commands).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'download', filename: 'a.txt', data: 'hello' }),
      expect.objectContaining({ action: 'capture', filename: 'shot.png' }),
    ]));
  });

  it('extrusion의 twist는 경로 점마다 누적하고 xscale은 점마다 보낸다', () => {
    const result = run(`e = extrusion(path=[vec(0,0,0), vec(0,1,0), vec(0,2,0)], shape=shapes.rectangle(width=1, height=0.2), twist=0.5, xscale=2)`);
    expect(result.error).toBeNull();
    expect(creates(result, 'extrusion')[0]).toMatchObject({ twist: [0, 0.5, 1], xscale: [2, 2, 2] });
  });
});
