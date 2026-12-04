/**
 * VPyLab — 2D 그래프 시스템
 * Python에서 생성한 graph/gcurve/gdots/gvbars/ghbars를
 * 메인 스레드의 Canvas2D로 렌더링.
 *
 * 아키텍처:
 * - graph가 캔버스 1개를 만들고 패널에 부착
 * - 시리즈(gcurve 등)는 graph에 등록되어 같은 캔버스에 그려짐
 * - 각 plot 호출마다 누적된 점들을 자동 스케일링하여 다시 그림
 */

const graphRegistry = new Map();   // graphId → { canvas, ctx, opts, series:Map<seriesId, seriesObj> }
const seriesGraphMap = new Map();  // seriesId → graphId
let panelEl = null;
const panels = new Map();

function ensurePanel(canvasId = 'scene') {
  panelEl = panels.get(canvasId) || null;
  if (panelEl?.isConnected) return panelEl;
  panelEl = document.querySelector(`[data-vpylab-graphs][data-canvas-id="${canvasId}"]`);
  if (panelEl) return panelEl;
  panelEl = document.createElement('div');
  panelEl.setAttribute('data-vpylab-graphs', '');
  panelEl.dataset.canvasId = canvasId;
  panels.set(canvasId, panelEl);
  panelEl.style.cssText = [
    'position:absolute', 'left:8px', 'bottom:8px',
    'z-index:10',
    'display:flex', 'flex-direction:column', 'gap:8px',
    'pointer-events:none',
  ].join(';');
  const host = document.querySelector(`[data-vpylab-canvas-id="${canvasId}"]`) || document.querySelector('[data-vpylab-viewport]') || document.body;
  const cs = host.nodeType === 1 ? getComputedStyle(host) : null;
  if (cs && cs.position === 'static' && host !== document.body) {
    host.style.position = 'relative';
  }
  host.appendChild(panelEl);
  return panelEl;
}

function removePanelIfEmpty() {
  for (const [id, el] of panels) {
    if (el.childElementCount === 0) { el.remove(); panels.delete(id); }
  }
  panelEl = null;
}

export function createGraph(cmd) {
  const panel = ensurePanel(cmd.canvas_id);
  const wrap = document.createElement('div');
  wrap.style.cssText = [
    'background:rgba(255,255,255,0.95)',
    'border-radius:8px',
    'padding:8px 10px',
    'box-shadow:0 2px 8px rgba(0,0,0,0.15)',
    'pointer-events:auto',
    'font:12px/1.3 "DM Sans", "Noto Sans KR", sans-serif',
    'color:#222',
  ].join(';');

  const titleEl = document.createElement('div');
  titleEl.textContent = String(cmd.title || '');
  titleEl.style.cssText = 'font-weight:600;margin-bottom:4px;';
  titleEl.hidden = !cmd.title;
  wrap.appendChild(titleEl);

  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = cmd.width ?? 480;
  const h = cmd.height ?? 320;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  wrap.appendChild(canvas);

  const axisEl = document.createElement('div');
  axisEl.style.cssText = 'display:flex;justify-content:space-between;color:#666;margin-top:2px;';
  const xEl = document.createElement('span');
  const yEl = document.createElement('span');
  axisEl.appendChild(xEl); axisEl.appendChild(yEl);
  wrap.appendChild(axisEl);
  if (cmd.align === 'left' || cmd.align === 'right') wrap.style.alignSelf = cmd.align === 'left' ? 'flex-start' : 'flex-end';

  panel.appendChild(wrap);
  const g = {
    canvasId: cmd.canvas_id || 'scene',
    wrap, canvas, ctx, titleEl, xEl, yEl, axisEl,
    opts: { width: w, height: h, ...cmd },
    series: new Map(),
  };
  graphRegistry.set(cmd.id, g);
  applyGraphText(g);
}

function applyGraphText(g) {
  const { opts } = g;
  g.titleEl.textContent = String(opts.title || '');
  g.titleEl.hidden = !opts.title;
  g.xEl.textContent = opts.xtitle ? `x: ${opts.xtitle}` : '';
  g.yEl.textContent = opts.ytitle ? `y: ${opts.ytitle}` : '';
  g.axisEl.hidden = !opts.xtitle && !opts.ytitle;
  const fg = opts.foreground;
  if (Array.isArray(fg)) g.wrap.style.color = rgbCss(fg);
}

/** GlowScript graph 속성 바꾸기 — title·xtitle·ytitle·xmin·xmax·ymin·ymax·logx·logy·scroll·foreground·background */
export function updateGraph(cmd) {
  const g = graphRegistry.get(cmd.id);
  if (!g) return;
  for (const key of ['title', 'xtitle', 'ytitle', 'xmin', 'xmax', 'ymin', 'ymax', 'logx', 'logy', 'scroll', 'foreground', 'background']) {
    if (key in cmd) g.opts[key] = cmd[key];
  }
  applyGraphText(g);
  redraw(g);
}

function rgbCss(rgb, alpha = 1) {
  const [r, gg, b] = rgb.map((v) => Math.round(v * 255));
  return alpha === 1 ? `rgb(${r}, ${gg}, ${b})` : `rgba(${r}, ${gg}, ${b}, ${alpha})`;
}

export function deleteGraph(cmd) {
  const g = graphRegistry.get(cmd.id);
  if (!g) return;
  // 시리즈 매핑 정리
  for (const sid of g.series.keys()) seriesGraphMap.delete(sid);
  g.wrap.remove();
  graphRegistry.delete(cmd.id);
  removePanelIfEmpty();
}

export function createSeries(cmd) {
  const g = graphRegistry.get(cmd.graph_id);
  if (!g) return;
  g.series.set(cmd.id, {
    id: cmd.id,
    kind: cmd.kind,
    color: cmd.color || [0.2, 0.5, 0.9],
    width: cmd.width ?? 1.5,
    size: cmd.size ?? 4,
    label: cmd.label || '',
    legend: cmd.legend ?? !!cmd.label,
    visible: cmd.visible !== false,
    // GlowScript 시리즈 옵션 (lib/glow/graph.js)
    markers: !!cmd.markers, marker_color: cmd.marker_color || null,
    dot: !!cmd.dot, dot_color: cmd.dot_color || null, dot_radius: cmd.dot_radius ?? null,
    interval: cmd.interval ?? -1, delta: cmd.delta ?? 1,
    counter: 0,
    points: [],
  });
  seriesGraphMap.set(cmd.id, cmd.graph_id);
}

export function deleteSeries(cmd) {
  const gid = seriesGraphMap.get(cmd.id);
  if (!gid) return;
  const g = graphRegistry.get(gid);
  if (g) {
    g.series.delete(cmd.id);
    redraw(g);
  }
  seriesGraphMap.delete(cmd.id);
}

export function clearSeries(cmd) {
  const gid = seriesGraphMap.get(cmd.id);
  if (!gid) return;
  const g = graphRegistry.get(gid);
  if (!g) return;
  const s = g.series.get(cmd.id);
  if (!s) return;
  s.points = [];
  redraw(g);
}

export function updateSeries(cmd) {
  const g = graphRegistry.get(seriesGraphMap.get(cmd.id));
  const series = g?.series.get(cmd.id);
  if (!series) return;
  for (const property of ['color', 'width', 'size', 'visible', 'label', 'legend', 'markers', 'marker_color', 'dot', 'dot_color',
    'dot_radius', 'interval', 'delta']) {
    if (cmd[property] !== undefined) series[property] = cmd[property];
  }
  redraw(g);
}

export function plotSeries(cmd) {
  const gid = seriesGraphMap.get(cmd.id);
  if (!gid) return;
  const g = graphRegistry.get(gid);
  if (!g) return;
  const s = g.series.get(cmd.id);
  if (!s) return;
  for (const pt of (cmd.points || [])) {
    // GlowScript interval: n이면 n번째 점마다 하나, 0이면 그리지 않음, -1(기본)이면 모두
    s.counter += 1;
    if (s.interval === 0 || (s.interval > 0 && s.counter % s.interval !== 0)) continue;
    s.points.push([pt[0], pt[1]]);
  }
  redraw(g);
}

/** 눈금: 1·2·5 단위의 보기 좋은 간격 */
function niceTicks(lo, hi, count = 5) {
  const span = hi - lo;
  if (!(span > 0) || !Number.isFinite(span)) return [lo];
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((v) => v >= raw) || power * 10;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return ticks;
}

function tickText(v) {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e4 || a < 1e-3)) return v.toExponential(1);
  return String(Number(v.toPrecision(6)));
}

function redraw(g) {
  const { ctx, opts, series } = g;
  const W = opts.width;
  const H = opts.height;
  const fg = Array.isArray(opts.foreground) ? rgbCss(opts.foreground) : '#666';
  const axisColor = Array.isArray(opts.foreground) ? rgbCss(opts.foreground) : '#888';

  // 배경 + 테두리 (GlowScript background·foreground)
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = Array.isArray(opts.background) ? rgbCss(opts.background) : '#fafafa';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#ccc';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

  // 로그 축이면 0 이하의 값은 그릴 수 없다
  const usable = (p) => (!opts.logx || p[0] > 0) && (!opts.logy || p[1] > 0);
  let allPoints = [];
  for (const s of series.values()) {
    if (s.visible) allPoints = allPoints.concat(s.points.filter(usable));
  }
  if (allPoints.length === 0) return;

  // 자동 스케일 (사용자 지정 범위가 있으면 우선)
  let xmin = opts.xmin, xmax = opts.xmax, ymin = opts.ymin, ymax = opts.ymax;
  const dataXmax = Math.max(...allPoints.map(p => p[0]));
  if (opts.scroll && Number.isFinite(xmin) && Number.isFinite(xmax) && xmax > xmin && dataXmax > xmax) {
    // GlowScript scroll=True: 차트 기록계처럼 가장 최근 x가 오른쪽 끝에 오도록 창을 민다
    const width = xmax - xmin;
    xmax = dataXmax;
    xmin = dataXmax - width;
  }
  if (xmin === null || xmin === undefined) xmin = Math.min(...allPoints.map(p => p[0]));
  if (xmax === null || xmax === undefined) xmax = dataXmax;
  if (ymin === null || ymin === undefined) ymin = Math.min(...allPoints.map(p => p[1]));
  if (ymax === null || ymax === undefined) ymax = Math.max(...allPoints.map(p => p[1]));
  for (const s of series.values()) {
    // 막대는 0에서 시작하므로 0을 범위에 넣는다
    if (!s.visible || !s.points.length) continue;
    if (s.kind === 'vbars' && opts.ymin == null && !opts.logy) { ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0); }
    if (s.kind === 'hbars' && opts.xmin == null && !opts.logx) { xmin = Math.min(xmin, 0); xmax = Math.max(xmax, 0); }
  }

  const fx = opts.logx ? Math.log10 : (v) => v;
  const fy = opts.logy ? Math.log10 : (v) => v;
  let [x0, x1, y0, y1] = [fx(xmin), fx(xmax), fy(ymin), fy(ymax)];
  // 0폭 방지
  if (x0 === x1) { x0 -= 1; x1 += 1; }
  if (y0 === y1) { y0 -= 1; y1 += 1; }

  const pad = 34;
  const plotW = W - pad * 1.25;
  const plotH = H - pad * 1.1;
  const ox = pad;
  const oy = pad / 3;
  const tx = (x) => ox + ((fx(x) - x0) / (x1 - x0)) * plotW;
  const ty = (y) => oy + plotH - ((fy(y) - y0) / (y1 - y0)) * plotH;

  // 눈금과 격자
  ctx.font = '10px "DM Sans", sans-serif';
  ctx.fillStyle = fg;
  const xTicks = opts.logx ? niceTicks(x0, x1).map((v) => 10 ** v) : niceTicks(x0, x1);
  const yTicks = opts.logy ? niceTicks(y0, y1).map((v) => 10 ** v) : niceTicks(y0, y1);
  ctx.strokeStyle = 'rgba(128,128,128,0.18)';
  ctx.beginPath();
  for (const v of xTicks) { const px = tx(v); ctx.moveTo(px, oy); ctx.lineTo(px, oy + plotH); }
  for (const v of yTicks) { const py = ty(v); ctx.moveTo(ox, py); ctx.lineTo(ox + plotW, py); }
  ctx.stroke();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of yTicks) ctx.fillText(tickText(v), ox - 4, ty(v));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const v of xTicks) ctx.fillText(tickText(v), tx(v), oy + plotH + 3);

  // 축
  ctx.strokeStyle = axisColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ox, oy); ctx.lineTo(ox, oy + plotH);
  ctx.lineTo(ox + plotW, oy + plotH);
  ctx.stroke();

  // 그림 영역 밖(스크롤로 밀려난 점 등)은 자른다
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, plotW, plotH);
  ctx.clip();
  const scaleX = plotW / (x1 - x0);
  const scaleY = plotH / (y1 - y0);
  for (const s of series.values()) {
    const points = s.points.filter(usable);
    if (!s.visible || points.length === 0) continue;
    const stroke = rgbCss(s.color);
    ctx.strokeStyle = stroke;
    ctx.fillStyle = stroke;

    if (s.kind === 'curve') {
      ctx.lineWidth = s.width;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(tx(x), ty(y)) : ctx.moveTo(tx(x), ty(y))));
      ctx.stroke();
      if (s.markers) {
        // GlowScript gcurve(markers=True): 점마다 동그라미 (marker_color, 반지름 = size/2)
        ctx.fillStyle = Array.isArray(s.marker_color) ? rgbCss(s.marker_color) : stroke;
        for (const [x, y] of points) { ctx.beginPath(); ctx.arc(tx(x), ty(y), Math.max(1, s.size / 2), 0, Math.PI * 2); ctx.fill(); }
      }
      if (s.dot) {
        // GlowScript gcurve(dot=True): 가장 최근 점에 동그라미
        const [x, y] = points[points.length - 1];
        ctx.fillStyle = Array.isArray(s.dot_color) ? rgbCss(s.dot_color) : stroke;
        ctx.beginPath(); ctx.arc(tx(x), ty(y), s.dot_radius ?? Math.max(3, s.width * 2), 0, Math.PI * 2); ctx.fill();
      }
    } else if (s.kind === 'dots') {
      const r2 = s.size / 2;
      for (const [x, y] of points) {
        ctx.beginPath();
        ctx.arc(tx(x), ty(y), r2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.kind === 'vbars') {
      // GlowScript delta: 막대 너비(x 단위, 기본 1)
      const baseline = ty(opts.logy ? 10 ** y0 : Math.max(0, ymin));
      const barW = Math.max(1, (opts.logx ? plotW / Math.max(points.length, 1) * 0.7 : s.delta * scaleX));
      for (const [x, y] of points) {
        const px = tx(x), py = ty(y);
        ctx.fillRect(px - barW / 2, Math.min(py, baseline), barW, Math.abs(py - baseline));
      }
    } else if (s.kind === 'hbars') {
      const baseline = tx(opts.logx ? 10 ** x0 : Math.max(0, xmin));
      const barH = Math.max(1, (opts.logy ? plotH / Math.max(points.length, 1) * 0.7 : s.delta * scaleY));
      for (const [x, y] of points) {
        const px = tx(x), py = ty(y);
        ctx.fillRect(Math.min(px, baseline), py - barH / 2, Math.abs(px - baseline), barH);
      }
    }
  }
  ctx.restore();

  // 범례: label이 있는 시리즈 (GlowScript: label을 주면 legend가 켜진다)
  const legend = [...series.values()].filter((s) => s.visible && s.legend && s.label);
  if (legend.length) {
    ctx.font = '11px "DM Sans", "Noto Sans KR", sans-serif';
    const widest = Math.max(...legend.map((s) => ctx.measureText(String(s.label)).width));
    const boxW = widest + 26;
    const boxH = legend.length * 15 + 6;
    const bx = ox + plotW - boxW - 4;
    const by = oy + 4;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = '#bbb';
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW, boxH);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    legend.forEach((s, i) => {
      const y = by + 10 + i * 15;
      ctx.fillStyle = rgbCss(s.color);
      ctx.fillRect(bx + 6, y - 4, 12, 8);
      ctx.fillStyle = '#333';
      ctx.fillText(String(s.label), bx + 22, y);
    });
  }
}

export function clearGraphs2D(canvasId) {
  for (const [id, g] of graphRegistry) {
    if (canvasId && g.canvasId !== canvasId) continue;
    deleteGraph({ id });
  }
  removePanelIfEmpty();
}
