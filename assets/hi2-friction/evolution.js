(() => {
  'use strict';

  const MODES = [
    {
      id: 'ios',
      note: 'iOS 的 Web 参照。六个动作共用一片玻璃，图标随底图明暗切换。',
    },
    {
      id: 'hi1',
      note: '第一代 Homura Interface。沿用连续的轮廓，让整片玻璃染上绯红。',
    },
    {
      id: 'monalisa',
      note: 'Mona Lisa 的 Web 复现。每一颗都是独立的磨砂方键，按下去看它垂直下沉。',
    },
    {
      id: 'hi2',
      note: 'HI2 把方键连成一排。拖动整排时一起适应光线，按下时只有指尖下的那颗变色。',
    },
  ];
  const MODE_MAP = new Map(MODES.map((m) => [m.id, m]));

  const DEFAULT_TRAY = { x: 0.5, y: 0.58 };
  const state = {
    mode: 'ios',
    zoom: 100,
    panX: 0.5,
    panY: 0.5,
    gray: false,
    liked: false,
    trayX: DEFAULT_TRAY.x,
    trayY: DEFAULT_TRAY.y,
  };

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function boot() {
    const ui = window.HI2UI;
    const stage = document.getElementById('stage');
    const source = document.getElementById('orbit-source');
    const canvas = document.getElementById('scene');
    const tray = document.getElementById('tray');
    const hi1Surface = document.getElementById('hi1-surface');
    const switcher = document.getElementById('switcher');
    const noteEl = document.getElementById('mode-note');
    if (!stage || !source || !canvas || !tray || !switcher || !noteEl) return;

    // Ensure HI2 icons, labels and media bindings are initialized even if script order varies.
    if (ui?.init) ui.init(stage);

    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    const modeButtons = [...switcher.querySelectorAll('button[data-mode-id]')];
    const keyButtons = [...tray.querySelectorAll('.hi2-key')];
    const byAct = (act) => tray.querySelector(`.hi2-key[data-act="${act}"]`);
    const gripBtn = byAct('drag');
    const minusBtn = byAct('minus');
    const resetBtn = byAct('reset-view');
    const plusBtn = byAct('plus');
    const grayBtn = byAct('gray');
    const loveBtn = byAct('love');

    const iosLens = window.IOSGlass?.photo ? window.IOSGlass.photo(canvas, tray) : null;
    const mlProbe = document.createElement('canvas');
    mlProbe.width = 8;
    mlProbe.height = 8;
    const mlCtx = mlProbe.getContext('2d', { willReadFrequently: true });

    let panExtent = [0, 0];
    let drawRaf = 0;
    let modeRaf = 0;

    function updateReadout() {
      const text = state.zoom + '%';
      if (ui?.label) ui.label(resetBtn, text);
      else resetBtn.textContent = text;
      resetBtn.setAttribute('aria-label', `当前缩放 ${text}，点按还原画面`);
      grayBtn.setAttribute('aria-pressed', String(state.gray));
      loveBtn.setAttribute('aria-pressed', String(state.liked));
      loveBtn.title = state.liked ? '取消收藏' : '收藏';
      loveBtn.setAttribute('aria-label', loveBtn.title);
    }

    function positionTray() {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      const halfW = (tray.offsetWidth || 296) / 2 + 12;
      const halfH = (tray.offsetHeight || 56) / 2;
      const topSafe = 68 + halfH;
      const bottomSafe = h - 58 - halfH;
      const x = clamp(state.trayX * w, halfW, Math.max(halfW, w - halfW));
      const y = clamp(state.trayY * h, topSafe, Math.max(topSafe, bottomSafe));
      tray.style.left = x + 'px';
      tray.style.top = y + 'px';
    }

    function sampleMonaLisa() {
      if (state.mode !== 'monalisa' || !canvas.width || !canvas.height) return;
      const stageRect = stage.getBoundingClientRect();
      if (!stageRect.width || !stageRect.height) return;
      const sx = canvas.width / stageRect.width;
      const sy = canvas.height / stageRect.height;
      for (const btn of keyButtons) {
        const r = btn.getBoundingClientRect();
        const cx = r.left - stageRect.left + r.width / 2;
        const cy = r.top - stageRect.top + r.height / 2;
        const size = 32;
        try {
          mlCtx.drawImage(
            canvas,
            (cx - size / 2) * sx,
            (cy - size / 2) * sy,
            size * sx,
            size * sy,
            0,
            0,
            mlProbe.width,
            mlProbe.height,
          );
          const data = mlCtx.getImageData(0, 0, mlProbe.width, mlProbe.height).data;
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) {
            sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
          }
          const bgLum = sum / (data.length / 4);
          const pressed = btn.getAttribute('aria-pressed') === 'true';
          // Mona Lisa spec: lower alpha when contrast with backdrop is high; raise alpha when similar.
          const keyLum = pressed ? 0.92 : 0.14;
          const contrast = Math.abs(bgLum - keyLum);
          const alpha = clamp(0.86 - contrast * 0.28, 0.58, 0.88);
          btn.style.setProperty('--ml-alpha', alpha.toFixed(3));
        } catch {
          btn.style.removeProperty('--ml-alpha');
        }
      }
    }

    function refreshSpecimenSurface(recreateLens = false) {
      if (state.mode === 'hi2') {
        ui?.media?.redraw(tray);
      } else if (state.mode === 'ios' && iosLens) {
        try {
          if (recreateLens) iosLens.dispose();
          iosLens.update(true, true);
        } catch {
          // Keep CSS glass fallback if canvas sampling is unavailable.
        }
      } else if (state.mode === 'hi1') {
        window.HomuraOptics?.refresh(tray);
      } else if (state.mode === 'monalisa') {
        sampleMonaLisa();
      }
    }

    function drawScene(recreateLens = false) {
      drawRaf = 0;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      ctx.fillStyle = '#0b0b0d';
      ctx.fillRect(0, 0, w, h);
      ctx.filter = state.gray ? 'grayscale(1)' : 'none';
      if (source.complete && source.naturalWidth > 0 && source.naturalHeight > 0) {
        const iw = source.naturalWidth;
        const ih = source.naturalHeight;
        const fit = Math.max(w / iw, h / ih);
        const scale = state.zoom / 100;
        const rw = iw * fit * scale;
        const rh = ih * fit * scale;
        panExtent = [w - rw, h - rh];
        ctx.drawImage(source, panExtent[0] * state.panX, panExtent[1] * state.panY, rw, rh);
      } else {
        panExtent = [0, 0];
      }
      ctx.restore();
      positionTray();
      refreshSpecimenSurface(recreateLens);
    }

    function scheduleDraw(recreateLens = false) {
      if (recreateLens) {
        cancelAnimationFrame(drawRaf);
        drawRaf = requestAnimationFrame(() => drawScene(true));
        return;
      }
      if (!drawRaf) drawRaf = requestAnimationFrame(() => drawScene(false));
    }

    function clearMonaLisaVars() {
      for (const btn of keyButtons) btn.style.removeProperty('--ml-alpha');
    }

    function setMode(nextMode, moveFocus = false) {
      const spec = MODE_MAP.get(nextMode);
      if (!spec) return;
      state.mode = spec.id;
      stage.dataset.specimen = spec.id;
      noteEl.textContent = spec.note;

      for (const btn of modeButtons) {
        const active = btn.dataset.modeId === spec.id;
        btn.setAttribute('aria-checked', String(active));
        btn.tabIndex = active ? 0 : -1;
        if (active && moveFocus) btn.focus({ preventScroll: true });
      }

      // Tear down previous optical layers cleanly before activating the target one.
      cancelAnimationFrame(modeRaf);
      iosLens?.update(false, false);
      hi1Surface.setAttribute('data-hi-optics', 'off');
      hi1Surface.hidden = true;
      window.HomuraOptics?.refresh(tray);
      clearMonaLisaVars();

      const doc = document.documentElement;
      if (spec.id === 'hi2') {
        stage.removeAttribute('data-hi2-glass');
        ui?.appearance?.apply('homura');
        ui?.media?.init(stage);
      } else if (spec.id === 'ios') {
        stage.removeAttribute('data-hi2-glass');
        ui?.appearance?.apply('apple');
        ui?.media?.clear(stage);
      } else if (spec.id === 'hi1') {
        stage.dataset.hi2Glass = 'off';
        ui?.appearance?.apply('apple');
        ui?.media?.clear(stage);
        doc.removeAttribute('data-hi2-appearance');
        doc.dataset.mode = 'hi1';
        stage.dataset.mode = 'hi1';
        stage.dataset.hi2Keys = 'off';
        hi1Surface.removeAttribute('data-hi-optics');
        hi1Surface.hidden = false;
      } else if (spec.id === 'monalisa') {
        stage.dataset.hi2Glass = 'off';
        ui?.appearance?.apply('apple');
        ui?.media?.clear(stage);
        doc.removeAttribute('data-hi2-appearance');
        doc.dataset.mode = 'monalisa';
        stage.dataset.mode = 'monalisa';
        stage.dataset.hi2Keys = 'off';
      }

      // Preserve business state and sync geometry after CSS layout settles.
      updateReadout();
      positionTray();
      modeRaf = requestAnimationFrame(() => {
        modeRaf = 0;
        if (state.mode === 'hi1') window.HomuraInterface?.init(tray);
        drawScene(state.mode === 'ios');
      });
    }

    function changeZoom(delta) {
      const next = clamp(state.zoom + delta, 60, 300);
      if (next === state.zoom) return;
      state.zoom = next;
      updateReadout();
      scheduleDraw();
    }

    function resetView() {
      state.zoom = 100;
      state.panX = 0.5;
      state.panY = 0.5;
      updateReadout();
      scheduleDraw();
    }

    // Mode switcher clicks & roving keyboard navigation.
    for (const btn of modeButtons) {
      btn.addEventListener('click', () => setMode(btn.dataset.modeId));
    }
    switcher.addEventListener('keydown', (e) => {
      const currentIdx = modeButtons.findIndex((b) => b.dataset.modeId === state.mode);
      if (currentIdx < 0) return;
      let nextIdx = currentIdx;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (currentIdx + 1) % modeButtons.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
        nextIdx = (currentIdx - 1 + modeButtons.length) % modeButtons.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = modeButtons.length - 1;
      else return;
      e.preventDefault();
      setMode(modeButtons[nextIdx].dataset.modeId, true);
    });

    // Number keys 1-4 switch specimens in place.
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key >= '1' && e.key <= '4') {
        const target = MODES[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          setMode(target.id);
        }
      }
    });

    // Toolbar actions.
    minusBtn.addEventListener('click', () => changeZoom(-20));
    plusBtn.addEventListener('click', () => changeZoom(20));
    resetBtn.addEventListener('click', resetView);
    grayBtn.addEventListener('click', () => {
      state.gray = !state.gray;
      updateReadout();
      scheduleDraw();
    });
    loveBtn.addEventListener('click', () => {
      state.liked = !state.liked;
      updateReadout();
      if (state.mode === 'monalisa') sampleMonaLisa();
      else if (state.mode === 'hi2') ui?.media?.redraw(tray);
    });

    // Drag grip moves the toolbar; clicking or activating via keyboard centers it back.
    let trayDrag = null;
    let trayMoved = false;
    gripBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      trayDrag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        left: tray.offsetLeft,
        top: tray.offsetTop,
      };
      trayMoved = false;
      gripBtn.setPointerCapture(e.pointerId);
    });
    gripBtn.addEventListener('pointermove', (e) => {
      if (!trayDrag || trayDrag.id !== e.pointerId) return;
      const dx = e.clientX - trayDrag.x;
      const dy = e.clientY - trayDrag.y;
      if (!trayMoved && Math.hypot(dx, dy) <= 3) return;
      trayMoved = true;
      stage.classList.add('dragging-tray');
      const w = stage.clientWidth || 1;
      const h = stage.clientHeight || 1;
      state.trayX = clamp((trayDrag.left + dx) / w, 0.05, 0.95);
      state.trayY = clamp((trayDrag.top + dy) / h, 0.14, 0.86);
      positionTray();
      refreshSpecimenSurface(false);
    });
    function endTrayDrag() {
      if (!trayDrag) return;
      trayDrag = null;
      stage.classList.remove('dragging-tray');
    }
    gripBtn.addEventListener('pointerup', endTrayDrag);
    gripBtn.addEventListener('pointercancel', endTrayDrag);
    gripBtn.addEventListener('lostpointercapture', endTrayDrag);
    gripBtn.addEventListener('click', (e) => {
      if (!trayMoved || e.detail === 0) {
        state.trayX = DEFAULT_TRAY.x;
        state.trayY = DEFAULT_TRAY.y;
        positionTray();
        refreshSpecimenSurface(false);
      }
      trayMoved = false;
    });

    // Keep the wheel available to scroll through chapters. Zoom lives on the toolbar.
    let panDrag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      panDrag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        panX: state.panX,
        panY: state.panY,
      };
      stage.classList.add('panning');
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!panDrag || panDrag.id !== e.pointerId) return;
      const dx = e.clientX - panDrag.x;
      const dy = e.clientY - panDrag.y;
      if (Math.abs(panExtent[0]) > 1) state.panX = clamp(panDrag.panX + dx / panExtent[0], 0, 1);
      if (Math.abs(panExtent[1]) > 1) state.panY = clamp(panDrag.panY + dy / panExtent[1], 0, 1);
      scheduleDraw();
    });
    function endPanDrag() {
      if (!panDrag) return;
      panDrag = null;
      stage.classList.remove('panning');
    }
    canvas.addEventListener('pointerup', endPanDrag);
    canvas.addEventListener('pointercancel', endPanDrag);
    canvas.addEventListener('lostpointercapture', endPanDrag);
    canvas.addEventListener('dblclick', resetView);

    // Prevent browser native drag-out of buttons or images.
    stage.addEventListener('dragstart', (e) => e.preventDefault());

    // Redraw on image load, resize and font load.
    source.addEventListener('load', () => scheduleDraw(state.mode === 'ios'));
    new ResizeObserver(() => scheduleDraw(state.mode === 'ios')).observe(stage);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => scheduleDraw(false));
    }

    // Show the reference first, keeping the same toolbar for every interpretation.
    setMode(state.mode);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
