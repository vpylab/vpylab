function cssRgb(rgb) {
  return `rgb(${rgb.map((v) => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 255)).join(', ')})`;
}

export function createWidgetPanel(postEvent, postWidgetValue, postInputValue) {
  // 위젯 패널 DOM 컨테이너
  let panelEl = null;
  const panels = new Map();
  const widgetRegistry = new Map(); // id → { el, kind, value }

  function ensurePanel(canvasId = 'scene') {
    panelEl = panels.get(canvasId) || null;
    if (panelEl?.isConnected) return panelEl;
    panelEl = document.querySelector(`[data-vpylab-widgets][data-canvas-id="${canvasId}"]`);
    if (panelEl) return panelEl;

    panelEl = document.createElement('div');
    panelEl.setAttribute('data-vpylab-widgets', '');
    panelEl.dataset.canvasId = canvasId;
    panels.set(canvasId, panelEl);
    panelEl.className = 'vp-widget-panel';

    // 3D 뷰포트 컨테이너 안에 부착 (없으면 body)
    const host = document.querySelector(`[data-vpylab-canvas-id="${canvasId}"]`) || document.querySelector('[data-vpylab-viewport]') || document.body;
    // 호스트가 static positioning이면 위젯이 화면 우상단에 잘못 붙으므로 보정
    const cs = host && host.nodeType === 1 ? getComputedStyle(host) : null;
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

  /**
   * 위젯 생성
   */
  function createWidget(cmd) {
    const panel = ensurePanel(cmd.canvas_id);
    const wrap = document.createElement('div');
    wrap.dataset.widgetId = cmd.id;
    wrap.dataset.widgetKind = cmd.kind;
    wrap.style.cssText = 'display:flex;align-items:center;gap:8px;';

    let inputEl = null;

    switch (cmd.kind) {
      case 'slider': {
        if (cmd.text) {
          const name = document.createElement('label');
          name.htmlFor = 'vp_slider_' + cmd.id;
          name.textContent = String(cmd.text);
          name.className = 'vp-slider-label';
          wrap.appendChild(name);
        }
        const label = document.createElement('span');
        label.dataset.widgetValue = 'true';
        label.textContent = String(cmd.value ?? cmd.min ?? 0);
        inputEl = document.createElement('input');
        inputEl.type = 'range';
        inputEl.id = 'vp_slider_' + cmd.id;
        inputEl.min = String(cmd.min ?? 0);
        inputEl.max = String(cmd.max ?? 1);
        inputEl.step = String(cmd.step ?? 0.01);
        inputEl.value = String(cmd.value ?? cmd.min ?? 0);
        inputEl.style.flex = '1';
        if (cmd.length) inputEl.style.width = `${cmd.length}px`;
        inputEl.addEventListener('input', () => {
          const v = parseFloat(inputEl.value);
          label.textContent = inputEl.value;
          widgetRegistry.get(cmd.id).value = v;
          postWidgetValue(cmd.id, v);
          postEvent({ name: 'widget', widget: cmd.id, value: v });
        });
        wrap.appendChild(inputEl);
        wrap.appendChild(label);
        break;
      }

      case 'button': {
        inputEl = document.createElement('button');
        inputEl.type = 'button';
        inputEl.textContent = String(cmd.text ?? 'Button');
        // GlowScript button(color=글자색, background=바탕색)
        if (Array.isArray(cmd.color)) inputEl.style.color = cssRgb(cmd.color);
        if (Array.isArray(cmd.background)) inputEl.style.background = cssRgb(cmd.background);
        inputEl.addEventListener('click', () => {
          postEvent({ name: 'widget', widget: cmd.id });
        });
        wrap.appendChild(inputEl);
        break;
      }

      case 'checkbox': {
        const id = `vp_cb_${cmd.id}`;
        inputEl = document.createElement('input');
        inputEl.type = 'checkbox';
        inputEl.id = id;
        inputEl.checked = Boolean(cmd.checked);
        const label = document.createElement('label');
        label.htmlFor = id;
        label.textContent = String(cmd.text ?? '');
        inputEl.addEventListener('change', () => {
          const v = inputEl.checked;
          widgetRegistry.get(cmd.id).value = v;
          postWidgetValue(cmd.id, v);
          postEvent({ name: 'widget', widget: cmd.id, value: v });
        });
        wrap.appendChild(inputEl);
        wrap.appendChild(label);
        break;
      }

      case 'radio': {
        const id = `vp_rd_${cmd.id}`;
        inputEl = document.createElement('input');
        inputEl.type = 'radio';
        inputEl.id = id;
        inputEl.name = String(cmd.name ?? 'radio_group');
        inputEl.checked = Boolean(cmd.checked);
        const label = document.createElement('label');
        label.htmlFor = id;
        label.textContent = String(cmd.text ?? '');
        inputEl.addEventListener('change', () => {
          if (inputEl.checked) {
            const v = cmd.radio_value ?? cmd.text;
            widgetRegistry.get(cmd.id).value = v;
            postWidgetValue(cmd.id, v);
            // 같은 이름의 다른 라디오는 꺼진다 — Python의 .checked가 화면과 같도록 값도 비운다
            for (const [otherId, other] of widgetRegistry) {
              if (otherId !== cmd.id && other.kind === 'radio' && other.input?.name === inputEl.name && other.value != null) {
                other.value = null;
                postWidgetValue(otherId, null);
              }
            }
            postEvent({ name: 'widget', widget: cmd.id, value: v });
          }
        });
        wrap.appendChild(inputEl);
        wrap.appendChild(label);
        break;
      }

      case 'menu': {
        inputEl = document.createElement('select');
        for (const choice of (cmd.choices || [])) {
          const opt = document.createElement('option');
          opt.value = String(choice);
          opt.textContent = String(choice);
          if (choice === cmd.selected) opt.selected = true;
          inputEl.appendChild(opt);
        }
        inputEl.addEventListener('change', () => {
          const v = inputEl.value;
          widgetRegistry.get(cmd.id).value = v;
          postWidgetValue(cmd.id, v);
          postEvent({ name: 'widget', widget: cmd.id, value: v });
        });
        wrap.appendChild(inputEl);
        break;
      }

      case 'winput': {
        const promptEl = document.createElement('label');
        promptEl.htmlFor = 'vp_input_' + cmd.id;
        promptEl.textContent = String(cmd.prompt ?? '');
        promptEl.className = 'vp-input-label';
        inputEl = document.createElement('input');
        inputEl.id = promptEl.htmlFor;
        const isDateTime = cmd.input_type === 'datetime-local';
        inputEl.type = isDateTime ? 'datetime-local' : cmd.input_type === 'string' ? 'text' : 'number';
        const submit = () => {
          let v = inputEl.value;
          if (inputEl.type === 'number') {
            const n = parseFloat(v);
            v = Number.isFinite(n) ? n : null;
          }
          widgetRegistry.get(cmd.id).value = v;
          postWidgetValue(cmd.id, v);
          postEvent({ name: 'widget', widget: cmd.id, value: v });
        };
        inputEl.addEventListener('change', submit);
        inputEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !isDateTime) submit();
        });
        wrap.appendChild(promptEl);
        wrap.appendChild(inputEl);
        break;
      }

      default:
        console.warn(`[Widgets] 알 수 없는 위젯 종류: ${cmd.kind}`);
        return;
    }

    if (inputEl && cmd.disabled) inputEl.disabled = true;
    if (cmd.visible === false) wrap.style.display = 'none';

    panel.appendChild(wrap);
    widgetRegistry.set(cmd.id, { canvasId: cmd.canvas_id || 'scene', el: wrap, input: inputEl, kind: cmd.kind, value: cmd.value });
  }

  /**
   * input() 입력 위젯 — Python의 input()이 기다리는 동안 3D 화면 위에 띄운다.
   * 한 번 답하면 입력창을 잠그고, Python 쪽이 widget_delete로 지운다.
   */
  function createInputPrompt(cmd) {
    if (cmd.kind === 'file') return createFilePrompt(cmd);
    const panel = ensurePanel(cmd.canvas_id);
    const wrap = document.createElement('div');
    wrap.dataset.widgetId = cmd.id;
    wrap.dataset.vpylabInput = '';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;';

    const promptEl = document.createElement('span');
    const submitLabel = document.documentElement.lang.startsWith('en') ? 'Submit' : '입력';
    promptEl.textContent = String(cmd.prompt ?? '') || submitLabel;
    promptEl.style.whiteSpace = 'pre-wrap';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.setAttribute('aria-label', String(cmd.prompt ?? '') || submitLabel);
    const submitEl = document.createElement('button');
    submitEl.type = 'button';
    submitEl.textContent = submitLabel;

    let answered = false;
    const submit = () => {
      if (answered) return;
      answered = true;
      inputEl.disabled = true;
      submitEl.disabled = true;
      postInputValue(cmd.id, inputEl.value);
    };
    submitEl.addEventListener('click', submit);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });

    row.appendChild(inputEl);
    row.appendChild(submitEl);
    wrap.appendChild(promptEl);
    wrap.appendChild(row);
    panel.appendChild(wrap);
    widgetRegistry.set(cmd.id, { canvasId: cmd.canvas_id || 'scene', el: wrap, input: inputEl, kind: 'input', value: null });
    inputEl.focus();
  }

  /**
   * GlowScript read_local_file() — 파일 고르기 칸. 고른 파일의 이름·글자·크기·종류·날짜를 Python에 돌려준다.
   */
  function createFilePrompt(cmd) {
    const panel = ensurePanel(cmd.canvas_id);
    const wrap = document.createElement('div');
    wrap.dataset.widgetId = cmd.id;
    wrap.dataset.vpylabInput = '';
    wrap.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const inputEl = document.createElement('input');
    inputEl.type = 'file';
    inputEl.setAttribute('aria-label', document.documentElement.lang.startsWith('en') ? 'Choose a file' : '파일 고르기');
    inputEl.addEventListener('change', () => {
      const file = inputEl.files?.[0];
      if (!file) return;
      inputEl.disabled = true;
      const reader = new FileReader();
      reader.onload = () => postInputValue(cmd.id, JSON.stringify({
        name: file.name, text: String(reader.result ?? ''), size: file.size, type: file.type,
        date: file.lastModified ? new Date(file.lastModified).toString() : '',
      }));
      reader.onerror = () => postInputValue(cmd.id, JSON.stringify({ name: file.name, text: '', size: file.size, type: file.type, date: '' }));
      reader.readAsText(file);
    });
    wrap.appendChild(inputEl);
    panel.appendChild(wrap);
    widgetRegistry.set(cmd.id, { canvasId: cmd.canvas_id || 'scene', el: wrap, input: inputEl, kind: 'input', value: null });
  }

  /**
   * scene.pause() 안내 — 클릭을 기다리는 동안 보여 주고, Python 쪽이 widget_delete로 지운다.
   */
  function createPauseNotice(cmd) {
    const panel = ensurePanel(cmd.canvas_id);
    const wrap = document.createElement('div');
    wrap.dataset.widgetId = cmd.id;
    wrap.dataset.vpylabPause = '';
    wrap.textContent = String(cmd.text ?? '') || (document.documentElement.lang.startsWith('en') ? 'Click the 3D view to continue' : '▶ 3D 화면을 클릭하면 계속합니다');
    wrap.style.cssText = 'font-weight:600;white-space:pre-wrap;cursor:pointer;';
    // 안내 배너를 눌러도 화면 클릭과 같이 click 이벤트를 보낸다 (scene.pause는 click을 기다린다)
    wrap.addEventListener('click', () => postEvent({ name: 'click', pos: [0, 0, 0], pick: null }));
    panel.appendChild(wrap);
    widgetRegistry.set(cmd.id, { canvasId: cmd.canvas_id || 'scene', el: wrap, input: null, kind: 'notice', value: null });
  }

  function updateWidget(cmd) {
    const w = widgetRegistry.get(cmd.id);
    if (!w) return;
    if (cmd.value !== undefined && w.input) {
      if (w.kind === 'slider') {
        w.input.value = String(cmd.value);
        // 라벨 업데이트
        const label = w.el.querySelector('[data-widget-value]');
        if (label) label.textContent = String(cmd.value);
      } else if (w.kind === 'checkbox') {
        w.input.checked = Boolean(cmd.value);
      } else if (w.kind === 'menu' || w.kind === 'winput') {
        w.input.value = String(cmd.value);
      }
      w.value = cmd.value;
    }
    if (cmd.text !== undefined && w.kind === 'button') {
      w.input.textContent = String(cmd.text);
    } else if (cmd.text !== undefined && ['checkbox', 'radio', 'slider'].includes(w.kind)) {
      // 체크박스·라디오·슬라이더 옆 글자 (GlowScript: .text를 바꿀 수 있다)
      let label = w.el.querySelector('label');
      if (!label && w.kind === 'slider') {
        label = document.createElement('label');
        label.htmlFor = 'vp_slider_' + cmd.id;
        label.className = 'vp-slider-label';
        w.el.insertBefore(label, w.el.firstChild);
      }
      if (label) label.textContent = String(cmd.text);
    }
    if (w.kind === 'slider' && w.input) {
      for (const key of ['min', 'max', 'step']) {
        if (cmd[key] !== undefined) w.input[key] = String(cmd[key]);
      }
      if (cmd.length !== undefined) w.input.style.width = `${cmd.length}px`;
    }
    if (cmd.checked !== undefined && w.kind === 'radio' && w.input) {
      w.input.checked = Boolean(cmd.checked);
    }
    if (w.kind === 'button' && w.input) {
      if ('color' in cmd) w.input.style.color = Array.isArray(cmd.color) ? cssRgb(cmd.color) : '';
      if ('background' in cmd) w.input.style.background = Array.isArray(cmd.background) ? cssRgb(cmd.background) : '';
    }
    if (cmd.disabled !== undefined && w.input) {
      w.input.disabled = Boolean(cmd.disabled);
    }
    if (cmd.visible !== undefined) {
      w.el.style.display = cmd.visible ? 'flex' : 'none';
    }
  }

  function deleteWidget(cmd) {
    const w = widgetRegistry.get(cmd.id);
    if (!w) return;
    w.el.remove();
    widgetRegistry.delete(cmd.id);
    removePanelIfEmpty();
  }

  function clearWidgets(canvasId) {
    for (const [id, w] of widgetRegistry) {
      if (canvasId && w.canvasId !== canvasId) continue;
      if (w.kind === 'input' && w.input && !w.input.disabled) postInputValue(id, null);
      w.el.remove();
      widgetRegistry.delete(id);
    }
    removePanelIfEmpty();
  }

  return { createWidget, createInputPrompt, createPauseNotice, updateWidget, deleteWidget, clearWidgets };
}
