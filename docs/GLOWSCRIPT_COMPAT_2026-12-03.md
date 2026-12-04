# GlowScript(Web VPython 3.2) 코드 호환 — 2026-12-03

glowscript.org에서 만든 학생 코드를 VPyLab 편집기와 내려받은 HTML에 그대로 붙여 넣어도 같은 결과가 나오도록 고쳤습니다. 이전 기록은 [호환성 분석과 개선(2026-11-06)](COMPATIBILITY_AUDIT_2026-11-06.md)과 [GlowScript 호환성 점검 보고서(2026-10-29)](GLOWSCRIPT_COMPAT_REPORT.md)에 있습니다.

## 근거와 측정

- **기준**: GlowScript 소스(github.com/vpython/glowscript, `lib/glow/primitives.js` · `canvas.js` · `graph.js` · `extrude.js` · `shapespaths.js`, `lib/compiling/GScompiler.js`, 함께 묶인 RapydScript-NG 0.7.22 컴파일러)와 공식 문서(glowscript.org/docs/VPythonDocs)를 읽어 정했습니다. GlowScript 코드를 이 저장소에서 실행하지는 않았습니다.
- **실제 작품**: 한 학교 1학년의 1·2학기 GlowScript·VPython 작품 288개(학생 자료라 저장소에 넣지 않음)를 편집기 경로(CPython 3.12 + `vpython-api.py`)와 내려받은 HTML(크롬)로 돌리고, 같은 작품을 glowscript.org에서 열어 비교했습니다.

| | 고치기 전 | 고친 뒤 |
|---|---|---|
| 편집기 경로에서 끝까지 실행 (빈 초안 25개 제외) | 6개 | 223개 |
| glowscript.org에서는 도는데 VPyLab에서 멈춤 | 257개 (대부분 첫 줄 `Web VPython 3.2`) | 0개 |
| 남은 실패 35개 | — | 모두 glowscript.org에서도 오류(닫히지 않은 따옴표·괄호, `Ture`, 없는 이름 등) |
| 내려받은 HTML에서만 멈춤 (`canvas`, `clock`, `input`, `wtext`, `shapes`, `title_anchor`) | 14개 | 0개 (편집기와 같은 엔진) |
| 내려받은 HTML과 편집기의 결과가 다른 작품 (263개 비교) | — | 0개 (둘 다 223개 끝까지 실행) |
| 인터넷 그림 텍스처가 막힌 작품 (내려받은 HTML) | 88개 | 0개 (그림 주인이 다른 사이트 사용을 허락하지 않은 16개는 콘솔에 알림) |

## 바꾼 것

### 학생 코드 읽기 (`student-code-transform.py`, 편집기·내려받은 HTML 공통)

GlowScript의 컴파일러가 받아들이는데 파이썬이 문법 오류로 막는 쓰기만 같은 뜻의 파이썬으로 고칩니다. 줄 수를 바꾸지 않으므로 오류의 줄 번호는 학생이 쓴 그대로이고, 고친 곳은 콘솔 경고로 알립니다.

| 쓰기 | GlowScript에서 일어나는 일 | VPyLab |
|---|---|---|
| 첫 내용 줄 `Web VPython 3.2`, `GlowScript 3.2 VPython` (윈도 줄 끝 포함) | 버전 표식이라 실행하지 않음 | 지움 |
| `sphere(radius=1, radius=2)` | 마지막 값이 남음 | 마지막 값 |
| `compound(make_trail=True, [a, b])` | 값 인자를 앞으로 옮김 | 같음 |
| `if b.color = vec(1,1,1):` · `elif` | 대입한 뒤 그 값이 참인지 봄(벡터는 늘 참) | 같음. `while`의 `=`는 GlowScript도 오류 |
| `f(color=color = vec(...))` | `color`에 값을 넣고 그 값을 인자로 넘김 | 같음 |
| `f(..., (color=color.yellow))` | 보통 이름 인자 | 같음 |
| 이름 없는 `global` | 아무 일 없음 | 건너뜀 |
| 줄 맨 앞 `\|+sphere(...)` | 앞 줄 표식과 이어져 `sphere(...)`가 실행됨 | 같음 |
| `box(1=vector(...))` | 쓸모없는 속성 `"1"` | 그 인자를 뺌 |

표식 줄이 있는 코드(`Web VPython …`)에서만 다음도 GlowScript처럼 합니다. 표식이 없는 VPyLab 코드는 지금까지의 VPyLab 모양·규칙 그대로입니다(2026-12-04 관리자 결정: VPyLab 기본 모양이 더 보기 좋으면 GlowScript 코드에만 적용).

- 글자와 다른 값을 더하면 이어 붙임: `'ab' + ['x', 'y']` → `'ab[x, y]'` (글자가 들어갈 수 있는 `+`만 바꿈)
- 없는 속성을 읽으면 오류 대신 `None` (예: `scene.mouse.clicked`) — 콘솔에 알림
- 검은 배경에서 시작 (`canvas()`도). 조명은 VPyLab 기본값을 씁니다(three.js 재질에 맞춘 값).
- 기본 모양: label은 상자·반투명 배경(GlowScript), arrow는 굵기 자동·네모 화살대·사각뿔 머리, ring(radius=r)의 두께 0.1×r.
  VPyLab 코드는 글자만 있는 label, 둥근 화살대·원뿔 머리(굵기 0.1), 두께 0.1. label 글자색을 정하지 않으면 두 모양 모두
  뒤(label 배경, 없으면 화면 배경)가 밝을 때 검정, 어두울 때 흰색입니다(2026-12-04: 밝은 테마에서 흰 글자가 안 보이던 문제). GlowScript 옵션(label의 `xoffset`·`box` 등,
  arrow의 `headwidth`·`headlength`·`round`)을 쓰면 VPyLab 코드에서도 그 물체만 GlowScript 모양이 됩니다.
- `scene.mouse.pos`: scene.center를 지나고 화면과 나란한 평면 위의 점. VPyLab 코드는 도형 표면, 없으면 z=0 평면(기존 규칙).

### 엔진 (`vpython-api.py`, `vpython-bridge.js`)

- **도형 크기**: sphere `size`(지름이 다르면 타원 모양, `radius` = size.y/2), cylinder·cone `size` = (길이, 지름, 지름)과 타원 단면(up 기준), ring `size`, arrow `size`·`headwidth`·`headlength`·`round`(GlowScript 치수 규칙). 인자 적용 순서도 GlowScript와 같습니다(radius → axis → size → length).
- **label**: GlowScript와 같은 상자·테두리(5px)·배경(캔버스 배경, 불투명도 0.66)·xoffset/yoffset 선·글꼴·정렬·`pixel_pos`. 글자색을 정하지 않으면 배경에 따라 검정/흰색. (기본 모양은 위의 표식 규칙을 따름)
- **궤적**: `make_trail`·`trail_color`·`trail_type`·`trail_radius`·`retain`·`interval`·`pps`를 만든 뒤에도 바꿈(compound 포함). `trail_radius`와 `curve(radius=r)`는 관으로 그림.
- **마우스·이벤트**: `scene.mouse.pos`의 GlowScript 규칙(표식 코드), `shift`·`ctrl`·`alt`, `mouseenter`·`mouseleave`·`resize`·`redraw`·`draw_complete`, 이벤트의 `press`·`release`·`pageX`·`pageY`.
- **이름**: `display`, `gdisplay`·`vp_graph`, `series()`, `ghistogram`(GlowScript와 같은 오류), `set_crosshairs_disabled`, `update()`, `version`, `glowVersion()`, `download()`, `read_local_file()`, `console.log`, `alert`, `print_anchor`, `from visual import *`, `color.to_html`·`to_html_rgba`·`blend`, `canvas.selected`·`canvas.all`, `paths.octagon`, 벡터 `add`·`sub`·`multiply`·`divide`·`equals`, `v.mag`·`v.mag2`·`v.hat` 대입, `scene.axis`·`capture()`·`trigger()`, `obj.bounding_box()`·`light_in_world()`, 만들 때 준 다른 이름(`sphere(v=vec(2,0,0))`)은 속성.
- **위젯**: slider `min`·`max`·`step`·`length`·`text`, 위젯 `visible`·`text`, radio `checked`(같은 이름끼리 하나), button `color`·`background`, bind 없는 `winput()`은 입력을 기다려 값을 돌려줌.
- **그래프**: `logx`·`logy`, `scroll`, `foreground`·`background`, 눈금·격자·범례, 만든 뒤 제목·범위 바꾸기, gcurve `markers`·`dot`, `interval`, 막대 `delta`.
- **텍스처**: 사전 `{'file', 'bumpmap', 'place', 'flipx', 'flipy', 'turn'}`, `bumpmaps.*` 요철.
- **extrusion**: `twist`(점마다 누적), `xscale`·`yscale`, `shininess`.
- **vec·compound**: `vec(1,2,3,4)`의 넷째 값, `compound([a], [b])`의 둘째 리스트는 GlowScript처럼 버리고 알림.

### 내려받은 HTML

편집기와 같은 엔진(Worker·`vpython-api.py`·변환기·`vpython-bridge.js`)을 묶어 씁니다(`client/src/standalone/`, `server/shared/standalone-runtime.generated.js`). 따라서 위의 모든 것이 내려받은 파일에서도 같습니다. 엔진을 고치면 `npm --prefix client run build:standalone`으로 다시 만들어 커밋합니다(CI가 확인). `https:` 그림 텍스처를 허용한 결정은 [SCOPE.md](SCOPE.md)에 적었습니다.

## 따르지 않은 것과 이유

| 항목 | GlowScript | VPyLab | 이유 |
|---|---|---|---|
| 언어 규칙 (0으로 나누면 Infinity, 실수 `range()`, 빈 리스트·`vec(0,0,0)`을 참으로, `%`의 부호, `int()` 32비트, `not`의 우선순위, 숫자 출력 6자리, `str(vec)` = `< 1, 2, 3 >`, 람다 없음 등) | JavaScript 규칙 | 파이썬 규칙 | AGENTS.md(2026-11-06): GlowScript의 JavaScript 확장 때문에 파이썬 내장 규칙을 느슨하게 바꾸지 않는다. 이런 차이에 기대는 코드는 콘솔의 파이썬 오류 설명으로 고친다. |
| `get_library(url)` | JavaScript 파일을 받아 실행 | 쓸 수 없다고 알림 | 파이썬 실행기이고, Worker의 네트워크 접근을 막아 둔다(보안 규칙). |
| `textures.*` 그림 | 아마존 S3의 GlowScript 사진 | VPyLab이 그린 같은 이름의 무늬 | 인터넷 없이도 보이도록 한 기존 설계. 이름은 모두 있다. |
| 메인 캔버스 `scene.width`·`height` | 캔버스 픽셀 크기 | 값만 기억, 화면은 편집기 칸에 맞춤 | 편집기·휴대폰 화면 배치. 추가 `canvas()`는 크기를 바꾼다. |
| 기본 조명 | 먼 빛 2개 + 주변광 0.2 | 주변광 0.6 + 방향광 0.8 | three.js 재질에 맞춘 밝기. 숫자를 그대로 옮기면 어둡게 보인다. |
| extrusion `smooth`·`smooth_joints`·`sharp_joints`·`start_normal`·`end_normal` | 그림자 부드럽기·끝면 방향 | 받으면 콘솔에 알림 | 모양은 같고 음영만 다르다. 다음 작업. |
| `draw()` | 문서에 없는 내부 함수(일시정지 삼각형) | 없음 | 학생 코드용이 아니다. |

## 다시 재기

- `npm --prefix client run test:run` — `src/engine/glowscript-compat.test.js`가 위 항목을 직접 만든 짧은 예제로 검사합니다.
- 학생 작품 비교는 학생 자료라 저장소 밖에서 돌렸습니다. 같은 방법: 작품마다 편집기 경로(`client/src/test/run-vpython.py`)와 내려받은 HTML(크롬에서 열고 출력 창 확인)로 돌리고, 공개 프로그램은 glowscript.org 실행 주소에서 오류 문구를 확인합니다.
