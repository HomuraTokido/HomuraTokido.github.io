/*! Homura Interface 2 v0.1.0-alpha.1+showroom.rc.1 */
/* ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
(() => {
// Horizontal layout in logical pixels. Button travel only changes the visible
// cap. It must never change these centres, hit boundaries, or group membership.
const KeyBank = (() => {
  // The 4 px inset aligns the icon centres with the Apple reference.
  // It is transparent layout space, outside every rendered group.
  const pitch = 48,
    pad = 4;
  const height = pitch + 2 * pad;
  const capSize = pitch;
  const gap = 20 + 2 * pad;
  // Preserve the demonstration's spacing sweep. The middle three keys stay
  // together a little longer so the slider also produces partial groups.
  const mid = [0.86, 0.2, 0.2, 0.86, 0.575];
  const count = mid.length + 1;
  const start = height / 2;
  const maxWidth = height + (count - 1) * (pitch + gap);
  const joinAt = 2 * pad + pitch * 0.16;

  function automatic(spread) {
    // Skip the dead range where every gap would snap back to zero.
    const firstSplit = joinAt / (gap * Math.max(...mid));
    const t = spread === 0 ? 0 : spread < 50 ? firstSplit + ((1 - firstSplit) * spread) / 50 : spread / 50;
    const gaps = mid.map((m) => gap * (t <= 1 ? m * t : m + (1 - m) * (t - 1)));
    const positions = [0];
    for (const distance of gaps) positions.push(positions.at(-1) + pitch + distance);
    const origin = (maxWidth - positions.at(-1)) / 2;
    return positions.map((x) => origin + x);
  }

  function move(centers, index, delta) {
    const x = centers.slice();
    const min = start + index * pitch;
    x[index] = Math.max(min, Math.min(x[index] + delta, min + (count - 1) * gap));
    for (let i = index - 1; i >= 0; --i) x[i] = Math.min(x[i], x[i + 1] - pitch);
    for (let i = index + 1; i < count; ++i) x[i] = Math.max(x[i], x[i - 1] + pitch);
    return x;
  }

  function layout(spread, manual = null) {
    const centers = manual || automatic(spread);
    // Keep the requested positions for drag continuity. Within each group,
    // lock the caps together at exactly one pitch, centred on the group.
    const groups = [];
    for (let i = 0; i < count; i++) {
      if (!i || centers[i] - centers[i - 1] > pitch + joinAt) groups.push({ first: i, last: i });
      else groups.at(-1).last = i;
    }
    for (const group of groups) {
      const { first, last } = group;
      const midpoint = (centers[first] + centers[last]) / 2;
      const halfWidth = ((last - first + 1) * pitch) / 2;
      group.left = midpoint - halfWidth;
      group.right = midpoint + halfWidth;
    }
    // Keep manual positions in the full track's coordinates. Crop unused
    // space symmetrically so auto-fit sees exactly 296 px at zero spacing.
    const inset = Math.floor(Math.min(groups[0].left, maxWidth - groups.at(-1).right) - pad);
    const width = maxWidth - 2 * inset;
    // Each pair flags a neighbour on the left and right. The renderer
    // clips the face at those seams while its shadow can extend past them.
    const cells = [],
      seams = [],
      joins = new Float32Array(count * 2);
    for (const group of groups) {
      group.left -= inset;
      group.right -= inset;
      for (let i = group.first; i <= group.last; i++) {
        const capLeft = group.left + (i - group.first) * pitch;
        const capRight = capLeft + capSize;
        if (i !== group.first) {
          seams.push(capLeft);
          joins[2 * i - 1] = 1;
          joins[2 * i] = 1;
        }
        cells.push({
          x: capLeft + capSize / 2,
          capLeft,
          capRight,
          group,
          hitStart: capLeft,
          hitEnd: capRight,
        });
      }
    }
    return { centers, cells, groups, seams, joins, width };
  }

  // In manual mode use the span of the whole assembly as the slider reading.
  function spreadOf(centers) {
    const extra = centers.at(-1) - centers[0] - (count - 1) * pitch;
    return Math.round((100 * extra) / ((count - 1) * gap));
  }

  return { layout, move, spreadOf, height, pitch, capSize, pad };
})();

;
// HI1 Clear values define this Web trial's ceiling. They are not Apple measurements.
const HI2Glass = (() => {
  const styles = getComputedStyle(document.documentElement);
  const number = (name) => parseFloat(styles.getPropertyValue(name));
  return {
    maximum: Math.round(100 * number('--material-glass-t-clear')),
    minimum: 10,
    blur: number('--material-glass-clear-blur'),
    tuning: (settings, spec = false) => [
      settings.blur,
      settings.edge ?? 1.35,
      1 - settings.transmission / 100,
      Number(spec),
    ],
  };
})();

// Sample once when the picture or geometry changes. Each group gets one ink
// decision so its labels don't oscillate when crossing a light/dark boundary.
class KeyLight {
  constructor() {
    this.ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  }
  read(scene, bounds, source) {
    const canvas = this.ctx.canvas;
    this.bed = bounds;
    this.changed = this.source !== source;
    this.source = source;
    this.w = canvas.width = Math.max(1, Math.ceil(bounds.width / 5));
    this.h = canvas.height = Math.max(1, Math.ceil(bounds.height / 5));
    this.ctx.drawImage(scene, 0, 0, this.w, this.h);
    this.pixels = this.ctx.getImageData(0, 0, this.w, this.h).data;
  }
  group(bounds, previous) {
    const x = ((bounds.left - this.bed.left) / this.bed.width) * this.w;
    const y = ((bounds.top - this.bed.top) / this.bed.height) * this.h;
    const dx = (bounds.width / this.bed.width) * this.w,
      dy = (bounds.height / this.bed.height) * this.h;
    let sum = 0,
      total = 0;
    for (let py = Math.max(0, Math.ceil(y + dy * 0.12)); py < Math.min(this.h, y + dy * 0.88); py++) {
      for (let px = Math.max(0, Math.ceil(x + dx * 0.08)); px < Math.min(this.w, x + dx * 0.92); px++) {
        const i = 4 * (py * this.w + px);
        sum += 0.2126 * this.pixels[i] + 0.7152 * this.pixels[i + 1] + 0.0722 * this.pixels[i + 2];
        total++;
      }
    }
    const light = sum / Math.max(1, 255 * total);
    const threshold = this.changed || previous === undefined ? 0.485 : previous ? 0.515 : 0.455;
    return { light, dark: light < threshold };
  }
}

// One small render target per pane. Upload only the pixels below the actual sample.
class LensEngine {
  constructor(fragmentSource = document.getElementById('optical-source')?.textContent.trim()) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'optical';
    this.patch = document.createElement('canvas');
    this.copy = this.patch.getContext('2d', { alpha: false });
    this.gl = this.canvas.getContext('webgl2', {
      alpha: true,
      depth: false,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
    });
    if (!this.gl) return;
    const gl = this.gl,
      p = (this.program = gl.createProgram());
    const vs = `#version 300 es
  out vec2 uv;
  void main(){
   vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
   uv=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);
  }`;
    for (const [type, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, s);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    this.loc = {};
    for (const name of [
      'uBox[0]',
      'uState[0]',
      'uJoin[0]',
      'uDark',
      'uStyle',
      'uCount',
      'uScene',
      'uCircle',
      'uKeyFace',
      'uCapHalf',
      'uTuning',
      'uViewport',
    ])
      this.loc[name] = gl.getUniformLocation(p, name);
    this.tex = gl.createTexture();
    this.unjoined = new Float32Array(2 * 8);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.loc.uScene, 0);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = null;
      this.canvas.parentElement?.classList.add('fallback');
    });
  }
  render(
    surf,
    scene,
    scale,
    mat,
    boxes,
    flags,
    tuning,
    { circle = false, keyFace, refresh, joins, dark, cell, sourceRect },
  ) {
    const gl = this.gl;
    if (!gl) return;
    const loc = this.loc,
      C = this.canvas,
      bg = sourceRect || scene.getBoundingClientRect(),
      rect = C.getBoundingClientRect();
    const width = surf.offsetWidth + 52,
      height = surf.offsetHeight + 52;
    const dpr = Math.min(4, Math.max(1.75, scale * window.devicePixelRatio)),
      W = Math.round(width * dpr),
      H = Math.round(height * dpr);
    if (W !== C.width || H !== C.height) {
      C.width = W;
      C.height = H;
      gl.viewport(0, 0, W, H);
      refresh = true;
    }
    if (refresh || !this.patchReady) {
      const sx = scene.width / bg.width,
        sy = scene.height / bg.height;
      const sw = Math.max(1, Math.round(rect.width * sx)),
        sh = Math.max(1, Math.round(rect.height * sy));
      if (this.patch.width !== sw || this.patch.height !== sh) {
        this.patch.width = sw;
        this.patch.height = sh;
      }
      this.copy.clearRect(0, 0, sw, sh);
      this.copy.drawImage(
        scene,
        (rect.left - bg.left) * sx,
        (rect.top - bg.top) * sy,
        rect.width * sx,
        rect.height * sy,
        0,
        0,
        sw,
        sh,
      );
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.patch);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.patchReady = true;
    }
    gl.uniform2f(loc.uViewport, width, height);
    gl.uniform1i(loc.uStyle, mat);
    gl.uniform1i(loc.uCircle, Number(circle));
    gl.uniform1i(loc.uKeyFace, Number(keyFace));
    gl.uniform2f(loc.uCapHalf, (cell?.w ?? KeyBank.capSize) / 2, (cell?.h ?? KeyBank.capSize) / 2);
    gl.uniform1i(loc.uCount, boxes.length / 4);
    gl.uniform4fv(loc['uBox[0]'], boxes);
    gl.uniform3fv(loc['uState[0]'], flags);
    gl.uniform2fv(loc['uJoin[0]'], joins ?? this.unjoined);
    gl.uniform1f(loc.uDark, Number(dark));
    gl.uniform4fv(loc.uTuning, tuning);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

;
const HI2Appearance = (() => {
  'use strict';

  const keys = Object.freeze([
    'font',
    'palette',
    'square',
    'seams',
    'dish',
    'depth',
    'shadow',
    'press',
    'grain',
    'segment-lever',
    'brightness-lever',
    'switch-lever',
    'underline',
    'panels',
  ]);

  const presets = Object.freeze({
    apple: Object.freeze({ transmission: 88, dye: 50 }),
    homura: Object.freeze({ transmission: 50, dye: 100 }),
  });

  function collect(scope, selector) {
    const root = scope || document;
    const list = [...root.querySelectorAll(selector)];
    if (root.matches?.(selector)) list.unshift(root);
    return list;
  }

  function ignored(el, excludeMedia = false) {
    return !!el.closest(excludeMedia ? '[data-hi2-ignore], [data-hi2-controls]' : '[data-hi2-ignore]');
  }

  function syncLevers(scope = document, flags = null) {
    const doc = document.documentElement;
    const has = (key) => (flags ? !!flags[key] : doc.hasAttribute('data-' + key));
    const leverMap = [
      ['.hi2-segments', has('segment-lever')],
      ['input.hi2-slider', has('brightness-lever')],
      ['input.hi2-switch', has('switch-lever')],
    ];
    for (const [selector, on] of leverMap) {
      for (const el of collect(scope, selector)) {
        if (ignored(el, true)) continue;
        el.toggleAttribute('data-lever', on);
        if (el.matches('.hi2-segments')) el.dataset.hi2Keys = 'off';
      }
    }
  }

  function sync(scope = document) {
    const doc = document.documentElement;
    const has = (key) => doc.hasAttribute('data-' + key);

    syncLevers(scope);

    const pressOn = has('press') ? 'on' : 'off';
    const dishOn = has('dish') ? 'on' : 'off';
    const grainOn = has('grain');
    for (const media of collect(scope, '[data-hi2-surface="media"]')) {
      if (ignored(media)) continue;
      media.dataset.hi2Press = pressOn;
      media.dataset.hi2Dish = dishOn;
      media.toggleAttribute('data-hi2-prominent', true);
      media.dataset.mode = grainOn ? 'homura' : 'apple';
      media.dataset.hi2Keys = grainOn ? 'on' : 'off';
    }

    for (const button of collect(scope, '.hi2-button')) {
      if (ignored(button, true) || button.closest('.hi2-face-label')) continue;
      button.classList.add('solid-action');
      if (!button.querySelector(':scope > .hi2-key-face')) {
        const cap = document.createElement('span');
        cap.className = 'hi2-key-face';
        cap.setAttribute('aria-hidden', 'true');
        button.prepend(cap);
      }
    }
  }

  function apply(mode, scope = document) {
    const doc = document.documentElement;
    if (mode !== 'apple' && mode !== 'homura' && !Array.isArray(mode)) {
      throw new TypeError('Choose apple, homura, or an array of HI2 appearance keys.');
    }
    const active =
      mode === 'apple' ? [] : mode === 'homura' ? [...keys] : keys.filter((key) => mode.includes(key));
    const activeSet = new Set(active);

    doc.setAttribute('data-hi2-appearance', '');
    doc.dataset.mode = active.length === 0 ? 'apple' : active.length === keys.length ? 'homura' : 'mixed';

    for (const key of keys) {
      doc.toggleAttribute('data-' + key, activeSet.has(key));
    }

    // Support both a whole application and an embedded .hi2 root.
    for (const body of document.querySelectorAll('.hi2:not(.hi2 .hi2)')) {
      if (body.matches('.hi2'))
        body.dataset.hi2Keys =
          activeSet.has('press') ||
          activeSet.has('depth') ||
          activeSet.has('dish') ||
          activeSet.has('shadow') ||
          activeSet.has('grain')
            ? 'on'
            : 'off';
      if (mode === 'apple' || mode === 'homura') {
        const preset = presets[mode];
        body.style.setProperty('--hi2-transmission', preset.transmission / 100);
        body.style.setProperty('--hi2-media-strength', preset.dye + '%');
      }
      const dark =
        doc.dataset.theme === 'red-black' ||
        body.dataset.theme === 'red-black' ||
        getComputedStyle(body).colorScheme === 'dark';
      body.style.setProperty(
        '--hi2-button-color',
        activeSet.has('palette') ? '#c61d35' : dark ? '#0091ff' : '#0088ff',
      );
    }

    sync(scope);
    if (typeof HI2Media !== 'undefined') HI2Media.refresh(scope);
    return active;
  }

  return { keys, presets, apply, sync, syncLevers };
})();

;
// The kit and both views of the button lab read one set of design values.
// Colour strengths are percentages. They are never opacity or blur inputs.
const ButtonPalette = (() => {
  const root = getComputedStyle(document.documentElement);
  const defaults = Object.freeze({
    color: root.getPropertyValue('--hi2-button-color').trim() || '#c61d35',
    solidStrength: parseFloat(root.getPropertyValue('--hi2-solid-strength') || '88'),
    mediaStrength: parseFloat(root.getPropertyValue('--hi2-media-strength') || '50'),
  });
  const blend = (from, to, amount) => from.map((v, i) => Math.round(v + (to[i] - v) * amount));
  const color = (a) => 'rgb(' + a.join(' ') + ')';
  function bright(rgb) {
    const [r, g, b] = rgb.map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.186;
  }
  const rgbOf = (hex) => hex.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16));
  function sliderColor(hex) {
    const rgb = rgbOf(hex);
    return bright(rgb) ? color(blend(rgb, [0, 0, 0], 0.22)) : hex;
  }
  function paint(bed, hexColor, strengthPercent, night) {
    const rgb = rgbOf(hexColor);
    const amount = strengthPercent / 100;
    const neutral = night ? [29, 31, 35] : [239, 241, 244];
    const tint = blend(neutral, rgb, amount);
    const sunk = blend(night ? [172, 174, 178] : [96, 102, 111], blend(rgb, [0, 0, 0], 0.18), amount);
    const light = bright(tint);
    const set = (name, value) => bed.style.setProperty('--primary-' + name, value);
    set('surface', color(tint));
    set('ink', light ? '#12151c' : '#fff');
    set('scheme', light ? 'light' : 'dark');
    set('hover', color(blend(tint, light ? [0, 0, 0] : [255, 255, 255], 0.055)));
    set('edge', color(blend(tint, [8, 13, 22], 0.46)));
    set('wall', color(blend(tint, [172, 179, 192], 0.3)));
    set('shadow', 'rgba(' + blend([10, 20, 44], rgb, 0.4 * amount).join(',') + ',.25)');
    set('pressed', color(sunk));
    set('pressed-ink', bright(sunk) ? '#11141a' : '#fff');
  }
  function read(el) {
    const css = getComputedStyle(el);
    const percentage = (name, fallback) => {
      const n = parseFloat(css.getPropertyValue(name));
      return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback;
    };
    const hue = css.getPropertyValue('--hi2-button-color').trim();
    return {
      color: /^#[\da-f]{6}$/i.test(hue) ? hue : defaults.color,
      solidStrength: percentage('--hi2-solid-strength', defaults.solidStrength),
      mediaStrength: percentage('--hi2-media-strength', defaults.mediaStrength),
      night: css.colorScheme === 'dark',
    };
  }
  return { defaults, paint, read, sliderColor };
})();

;
// Share a single optical canvas and background texture across all the groups.
// Only the strip behind the buttons is copied to the GPU. The solid backgrounds
// use the regular CSS kit, with no picture sampler.
class PictureKeys {
  constructor(bed, report, options = {}) {
    this.bed = bed;
    this.scene = options.scene || bed.querySelector('#scene');
    this.line = options.line || bed.querySelector('.line');
    this.surface = options.line || bed;
    if (!options.scene) this.ctx = this.scene.getContext('2d', { alpha: false });
    this.probe = new KeyLight();
    this.report = report;
    const units =
      options.units ||
      [...this.line.querySelectorAll('.unit')].map((unit) => ({
        unit,
        buttons: [...unit.querySelectorAll('.key')],
      }));
    this.groups = units.map(({ unit, buttons }) => {
      const keys = buttons.map((el) => ({ el, lift: 1, over: 0, pressLift: null }));
      const joins = new Float32Array(2 * keys.length);
      keys.forEach((_, i) => {
        if (i > 0) joins[2 * i - 1] = joins[2 * i] = 1;
      });
      return {
        keys,
        joins,
        unit,
        quiet: keys[0].el.matches('.quiet, .hi2-text'),
        primary: keys[0].el.classList.contains('primary'),
        wide: keys[0].el.matches('.wide, .hi2-button, .hi2-segments > button'),
      };
    });
    // Preserve every control in an unusually long bank. The shared GPU
    // shader accepts up to eight cells per individual draw.
    if (this.groups.some((group) => group.keys.length > 8)) {
      this.useCSS();
      return;
    }
    try {
      const lens = new LensEngine(options.shader);
      if (lens.gl) {
        const gl = lens.gl;
        this.loc = Object.fromEntries(
          ['uDye', 'uBackingDye', 'uVisibility', 'uWide'].map((key) => [key, gl.getUniformLocation(lens.program, key)]),
        );
        this.lens = lens;
        this.line.prepend(lens.canvas);
        lens.canvas.addEventListener('webglcontextlost', () => {
          if (!this.closed) this.useCSS();
        });
        this.surface.classList.add('optics');
      }
    } catch (err) {
      console.warn('图片键面切换到 CSS', err.message);
    }
    if (!this.lens) this.useCSS();
  }
  useCSS() {
    this.surface.classList.remove('optics');
    this.surface.classList.add('fallback');
    this.report('Canvas 2D 近似');
    for (const group of this.groups) {
      if (!group.primary) continue;
      const canvas = document.createElement('canvas');
      canvas.className = 'dye-pixels';
      canvas.setAttribute('aria-hidden', 'true');
      group.keys[0].el.prepend(canvas);
      group.keys[0].backup = canvas.getContext('2d', { willReadFrequently: true });
    }
    this.dirty = true;
    if (this.state) this.update(this.state);
  }
  destroy() {
    this.closed = true;
    cancelAnimationFrame(this.raf);
    this.lens?.canvas.remove();
    this.lens?.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    for (const group of this.groups) for (const key of group.keys) key.backup?.canvas.remove();
    this.surface.classList.remove('optics', 'fallback');
  }
  // Source coordinates are measured from the centre of the crop. Keep the
  // user's pan in image fractions when changing zoom, scene or window size.
  paint(image, state, mag) {
    const { width, height } = this.bed.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sw = Math.round(width * dpr),
      sh = Math.round(height * dpr);
    const c = this.ctx;
    if (sw !== this.scene.width || sh !== this.scene.height) {
      this.scene.width = sw;
      this.scene.height = sh;
    }
    this.mag = mag;
    c.setTransform(sw / width, 0, 0, sh / height, 0, 0);
    const paper = state.image === 'figure' || state.image.startsWith('file-');
    c.fillStyle = paper ? '#fff' : '#24242a';
    c.fillRect(0, 0, width, height);
    if (image?.naturalWidth) {
      const iw = image.naturalWidth,
        ih = image.naturalHeight;
      const fit =
        state.image === 'figure' ? Math.max(3.4 * height, width * 0.5) / ih : Math.max(width / iw, height / ih);
      const w = (iw * fit * state.zoom) / 100,
        h = (ih * fit * state.zoom) / 100;
      const position = (n, dest, size) =>
        size <= dest ? 0.5 : Math.max(dest / (2 * size), Math.min(1 - dest / (2 * size), n));
      this.crop = { w, h, x: position(state.x, width, w), y: position(state.y, height, h) };
      c.drawImage(image, width / 2 - w * this.crop.x, height / 2 - h * this.crop.y, w, h);
    }
    this.measure(image, state, mag);
  }
  // An existing canvas from the demo and the lab's own image share the exact
  // same sampling, foreground decision, travel and tint.
  measure(image, state, mag = 1) {
    const bed = this.bed.getBoundingClientRect(),
      line = this.line.getBoundingClientRect();
    const { width, height } = bed;
    if (!width || !height || !line.width || !line.height || this.closed) return;
    this.mag = mag;
    this.bounds = bed;
    this.probe.read(this.scene, bed, image);
    for (const g of this.groups) {
      Object.assign(g, this.probe.group(g.unit.getBoundingClientRect(), g.dark));
      g.keys.forEach((key) => {
        const r = key.el.getBoundingClientRect();
        key.x = (r.left - line.left + r.width / 2) / mag + 26;
        key.y = (r.top - line.top + r.height / 2) / mag + 26;
        key.w = r.width / mag;
        key.h = r.height / mag;
      });
    }
    this.dirty = true;
    this.update(state);
  }
  update(state) {
    this.state = state;
    for (const group of this.groups) {
      const baseDark = state.ink === 'auto' ? group.dark : state.ink === 'light';
      for (const key of group.keys) {
        const el = key.el;
        const phase = state.press === false ? null : el.getAttribute('data-key-phase');
        let colorDown;
        if (phase) {
          const latch = el.getAttribute('data-hi2-press-latch');
          const rawStroke = parseFloat(el.style.getPropertyValue('--hi2-stroke'));
          const stroke = Number.isFinite(rawStroke) ? Math.min(1, Math.max(0, rawStroke)) : 0;
          if (phase === 'travel') {
            const wasLatched = latch === 'on';
            key.pressLift = wasLatched ? 0 : 1 - stroke;
            colorDown = wasLatched;
          } else if (phase === 'bottom') {
            key.pressLift = 0;
            colorDown = latch !== 'on';
          } else {
            key.pressLift = 1 - stroke;
            colorDown = false;
          }
          key.down = key.pressLift < 0.5;
        } else {
          key.pressLift = null;
          key.down =
            el.hasAttribute('data-sunk') ||
            state.pressed === el ||
            el.matches('[aria-pressed=true], [aria-checked=true], [data-hi2-preview="pressed"]');
          if (state.press === false) key.down = false;
          colorDown = key.down;
        }
        key.hover = el.hasAttribute('data-hover') || state.hovered === el;
        key.dark = baseDark !== (colorDown && !group.quiet);
        const lightInk = key.dark || (group.primary && state.prominent);
        el.style.setProperty('--optical-ink', lightInk ? '#f6f7fb' : '#171a22');
        el.style.setProperty('--optical-guard', lightInk ? '#050711dd' : '#ffffffe6');
        if (!this.lens?.gl && this.mag && !group.quiet) {
          const risk = key.dark ? group.light : 1 - group.light;
          const weight = Math.min(1, Math.max(0, (risk - 0.44) / 0.56));
          const correction = 0.46 * weight * weight * (3 - 2 * weight);
          const t = (state.transmission ?? HI2Glass.maximum) / 100;
          const alpha = 1 - t + t * ((colorDown ? 0.13 : 0) + (key.hover ? 0.045 : 0));
          const density = alpha + (1 - alpha) * correction;
          const tint = key.dark ? [23, 30, 44] : [239, 243, 249];
          el.style.setProperty('--fallback-fill', 'rgb(' + tint.join(' ') + ' / ' + density + ')');
          if (key.backup && key.w && key.h) this.paintFilteredKey(key, tint, density);
        }
      }
    }
    if (!this.lens?.gl) this.dirty = false;
    else if (this.mag && !this.raf) this.raf = requestAnimationFrame((t) => this.draw(t));
  }
  // In the absence of WebGL, only the tinted cap needs software filtering.
  // The other caps use the kit's CSS blur. Keep the colour slider out of alpha.
  paintFilteredKey(key, tint, density) {
    const { color, strength, prominent } = this.state;
    const signature = [color, strength, prominent, key.dark, density].join('/');
    if (!this.dirty && key.lastFilter === signature) return;
    key.lastFilter = signature;
    const c = key.backup;
    const rect = key.el.getBoundingClientRect(),
      bg = this.bed.getBoundingClientRect();
    const ratio = this.scene.width / bg.width;
    const w = (c.canvas.width = Math.round(rect.width * ratio));
    const h = (c.canvas.height = Math.round(rect.height * ratio));
    c.filter = 'blur(' + (this.state.blur ?? HI2Glass.blur) * ratio * this.mag + 'px)';
    c.drawImage(this.scene, (bg.left - rect.left) * ratio, (bg.top - rect.top) * ratio);
    const patch = c.getImageData(0, 0, w, h),
      px = patch.data;
    const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const display = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    const rgb = color.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16));
    if (prominent) tint = tint.map((v, i) => v + (rgb[i] - v) * strength / 100);
    const dye = rgb.map((v) => linear(Math.max(0.075, v / 255)) ** (strength / 100));
    const weights = [0.2126, 0.7152, 0.0722];
    const channels = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) {
      let y = 0,
        filtered = 0;
      for (let j = 0; j < 3; j++) {
        const v = linear((px[i + j] * (1 - density) + tint[j] * density) / 255);
        channels[j] = v * dye[j];
        y += v * weights[j];
        filtered += channels[j] * weights[j];
      }
      const gain = y / Math.max(1e-8, filtered);
      const k = Math.min(1, (1 - y) / Math.max(1e-8, Math.max(...channels) * gain - y));
      for (let j = 0; j < 3; j++) px[i + j] = display(y + k * (channels[j] * gain - y));
    }
    c.putImageData(patch, 0, 0);
  }
  draw(t) {
    this.raf = 0;
    const gl = this.lens.gl;
    if (!gl || !this.mag) return;
    const step = this.last ? Math.min(t - this.last, 54) : 16;
    const reduce = this.state.motion === false || matchMedia('(prefers-reduced-motion: reduce)').matches;
    let moving = false,
      refresh = this.dirty;
    function approach(value, target, ms) {
      if (reduce || Math.abs(value - target) < 0.003) return target;
      moving = true;
      return value + (target - value) * (1 - Math.exp(-step / ms));
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);
    const resolution = Math.min(4, Math.max(1.75, this.mag * window.devicePixelRatio));
    const rgb = this.state.color.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16) / 255);
    const tuning = HI2Glass.tuning({
      blur: this.state.blur ?? HI2Glass.blur,
      transmission: this.state.transmission ?? HI2Glass.maximum,
    });
    for (const group of this.groups) {
      if (group.quiet || !group.keys[0].w || !group.keys[0].h) continue;
      const boxes = [],
        flags = [];
      for (const key of group.keys) {
        key.lift = key.pressLift ?? approach(key.lift, key.down ? 0 : 1, key.down ? 29 : 43);
        key.over = approach(key.over, key.hover ? 1 : 0, 37);
        const scale = (1 + 0.065 * key.lift) / 1.065;
        const amount = ((1 - scale) * key.h) / 2;
        boxes.push(key.x, key.y, key.w / 2 - amount, key.h / 2 - amount);
        flags.push(key.lift, +key.dark, key.over);
        key.el.style.setProperty('--projection', group.wide ? (1 + scale) * 0.5 : scale);
      }
      const first = group.keys[0],
        last = group.keys.at(-1);
      const left = first.x - first.w / 2 - 26;
      const right = last.x + last.w / 2 + 26;
      gl.scissor(
        Math.floor(left * resolution),
        0,
        Math.ceil((right - left) * resolution) + 2,
        Math.ceil((this.line.offsetHeight + 52) * resolution),
      );
      gl.uniform1i(this.loc.uWide, Number(group.wide));
      gl.uniform1f(
        this.loc.uVisibility,
        first.el.hasAttribute('data-disabled') || (this.line === this.surface && first.el.disabled) ? 0.44 : 1,
      );
      const strength = group.primary ? this.state.strength / 100 : 0;
      gl.uniform4f(this.loc.uDye, ...rgb, strength);
      gl.uniform4f(this.loc.uBackingDye, ...rgb, this.state.prominent ? strength : 0);
      this.lens.render(this.line, this.scene, this.mag, 3, boxes, flags, tuning, {
        cell: first,
        sourceRect: this.bounds,
        keyFace: !group.wide && this.state.dish !== false,
        refresh,
        joins: group.joins,
        dark: group.dark,
      });
      refresh = false;
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    this.dirty = false;
    this.last = moving ? t : 0;
    if (moving) this.raf = requestAnimationFrame((now) => this.draw(now));
  }
}

;
// Attach the same projected key faces used by the comparison page to an
// ordinary image or a live canvas. Native controls keep all event semantics.
const HI2Media = (() => {
  'use strict';
  const shader = "#version 300 es\n#define main hi2BaseKey\n// Grain and shadow helpers adapted from monalisa-design aef0fe7 (acrylic_matte.frag, acrylic_shadow.frag).\nprecision highp float;\nuniform sampler2D uScene;\nuniform vec4 uBackingDye;   // optical pigment on prominent actions, neutral by default\nuniform vec2 uViewport;\nuniform int uStyle;\nuniform bool uCircle;\nuniform bool uKeyFace;\nuniform int uCount;\nuniform vec4 uBox[8];        // centre in CSS px, half-extents\nuniform vec3 uState[8];      // lift, dark surface, hover\nuniform vec2 uJoin[8];       // joined to the left and right, respectively\nuniform float uDark;\nuniform vec2 uCapHalf;      // resting half extents of one cell in this group\nuniform vec4 uTuning;        // blur radius, depth, base tint opacity, reference sampling\nin vec2 uv;\nout vec4 frag;\nvec2 erfApprox(vec2 x) {\n    vec2 s = sign(x);\n    vec2 a = abs(x);\n    vec2 t = 1.0 / (1.0 + 0.3275911 * a);\n    vec2 y = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a);\n    return s * y;\n}\n\nfloat rectShadow(vec2 p, vec2 h, float sigma) {\n    float inv = 1.0 / max(sigma * 1.41421356, 0.001);\n    vec2 d = 0.5 * (erfApprox((p + h) * inv) - erfApprox((p - h) * inv));\n    return clamp(d.x * d.y, 0.0, 1.0);\n}\n\n\nfloat hash12(vec2 p) {\n    vec3 p3 = fract(vec3(p.xyx) * 0.1031);\n    p3 += dot(p3, p3.yzx + 33.33);\n    return fract((p3.x + p3.y) * p3.z);\n}\n\n\nfloat shadowAt(vec2 p, vec2 h, float lift){\n    // 1. Wide soft penumbra from the floating canopy (fixed top-left sun)\n    vec2 penOff = vec2(1.0 + 3.0 * lift, 1.4 + 4.4 * lift);\n    float penSigma = mix(1.2, 6.4, lift);\n    float pen = rectShadow(p - penOff, h, penSigma);\n\n    // 2. Half-width guide-column umbra (Mohist mechanism shaft)\n    vec2 umbOff = vec2(0.5 + 1.5 * lift, 0.7 + 2.2 * lift);\n    float umbSigma = mix(0.85, 2.9, lift);\n    float umb = rectShadow(p - umbOff, h * 0.52, umbSigma);\n\n    // 3. Subtle omnidirectional contact AO (keeps light slab legible even on pure white)\n    float aoSigma = mix(0.95, 2.5, lift);\n    float ao = rectShadow(p, h + vec2(0.3), aoSigma);\n\n    // Combine with smooth physical density\n    float penW = mix(0.24, 0.34, lift);\n    float umbW = mix(0.20, 0.22, lift);\n    float aoW  = mix(0.18, 0.11, lift);\n\n    float a = 1.0 - (1.0 - pen * penW) * (1.0 - umb * umbW) * (1.0 - ao * aoW);\n    a = clamp(a, 0.0, 0.68);\n\n\n  return a;\n}\nfloat distanceToFace(vec2 p,vec2 h){\n return uCircle ? length(p)-h.x : max(abs(p.x)-h.x,abs(p.y)-h.y);\n}\nfloat diskShadow(vec2 p,float radius,float lift){\n vec2 off=mix(vec2(1.,1.4),vec2(4.,5.8),lift);\n float pen=.5-.5*erfApprox(vec2((length(p-off)-radius)/(1.414*mix(1.2,6.4,lift)))).x;\n float ao=.5-.5*erfApprox(vec2((length(p)-radius-.3)/(1.414*mix(.95,2.5,lift)))).x;\n float core=rectShadow(p-off*.5,vec2(radius*.52),mix(.85,2.9,lift));\n return 1.-(1.-pen*mix(.24,.34,lift))*(1.-core*mix(.2,.22,lift))*(1.-ao*mix(.18,.11,lift));\n}\nfloat lum(vec3 col){return dot(col,vec3(.2126,.7152,.0722));}\nvec3 at(vec2 q,float lod){return textureLod(uScene,clamp(q/uViewport,0.,1.),max(0.,lod)).rgb;}\nvec3 diffuse(vec2 q,float spread){\n float res=float(textureSize(uScene,0).x)/uViewport.x;\n float lo=log2(max(1.,spread*res*.63));\n vec2 d=vec2(spread*.55,0.);\n vec3 v=.25*at(q,lo);\n v+=.125*(at(q+d,lo)+at(q-d,lo)+at(q+d.yx,lo)+at(q-d.yx,lo));\n vec2 f=d.xy+d.yx;\n v+=.0625*(at(q+f,lo)+at(q-f,lo)+at(q+vec2(-f.x,f.y),lo)+at(q+vec2(f.x,-f.y),lo));\n return v;\n}\nfloat ambient(vec4 box){\n return lum(diffuse(box.xy,box.z*.93));\n}\n// Keep the background estimate independent of the key's own lighting.\nvec3 clearFace(vec2 q,vec2 p,vec2 h,float sd,float wall,\n               vec3 pigment,float lift,float dk,float over) {\n float blur=uTuning.x*mix(4.5/11.5,1.,lift);\n float rim=1.-smoothstep(.0, min(4.,.25*h.y),-sd);\n // Each cap bends the image a little inside the dish, returning to the\n // original plane at all four edges. The tint and blur stay independent.\n vec2 uvScene=q-p/h*(wall*1.75*rim);\n if(uKeyFace){\n  vec2 f=clamp(p/h,-1.,1.);\n  uvScene+=1.8*lift*f*(1.-f*f)*(1.-rim);\n }\n vec3 base=blur<.01 ? at(uvScene,0.) : diffuse(uvScene,blur*(1.-.65*rim));\n float density=mix(uTuning.z,1.,over*.045+(1.-lift)*.13);\n float ambientLight=lum(diffuse(q, max(blur, 10.)));\n float risk=mix(1.-ambientLight,ambientLight,dk);\n float clearWeight=1.-smoothstep(.15,.64,density);\n // Preserve a small physical separation when surface and picture match.\n float neutral=(1.-smoothstep(.0,.23,risk))*clearWeight;\n pigment=mix(pigment,mix(vec3(.76,.78,.82),vec3(.69,.73,.8),dk),neutral);\n pigment=mix(pigment,uBackingDye.rgb,uBackingDye.a);\n vec3 face=mix(base,pigment,density);\n // Bias only the bright/dark regions that compete with the fixed ink.\n float coverage=.46*smoothstep(.44,1.,risk)*clearWeight;\n return mix(face,vec3(1.-dk),coverage);\n}\n// Local coordinates restart at each seam. A fixed upper-left light gives\n// the shallow dish a shaded back slope and a soft reflection at the front.\nvec3 capLight(vec3 face,vec2 p,vec2 h,float lift){\n vec2 a=clamp(p/h,-1.,1.);\n vec2 slope=a*(1.-a*a)*(1.-.73*a.yx*a.yx);\n float fall=.037-.88*dot(slope,vec2(.138,.236));\n float glint=a.y+.29*a.x-.65;\n vec2 farEdge=max(h-p,vec2(0.)),nearEdge=max(h+p,vec2(0.));\n float occlusion=.135*exp(-farEdge.x/1.45)+.12*exp(-farEdge.y/1.45);\n float sheen=.24*exp(-nearEdge.x/1.35)+.16*exp(-nearEdge.y/1.4)\n             +.24*exp(-glint*glint*13.)*(1.-a.x*a.x);\n float gain=.5+.5*lift;\n vec3 shaded=face*(1.-gain*(fall+occlusion)*vec3(1.04,1.,.87));\n return mix(shaded,vec3(1.),gain*sheen);\n}\n\n// The edge of a neighbouring cap is exposed only by a difference in height.\nvec3 recess(int i,vec2 p,vec2 margin,float lift,float aa,bool left,bool right){\n vec3 well=mix(vec3(.105,.129,.167),vec3(.035,.05,.08),uDark);\n if(left && p.x<0.){\n  float delta=max(0.,uState[i-1].x-lift);\n  float width=uTuning.y*delta;\n  well=mix(well,vec3(.51,.57,.65),delta*(1.-smoothstep(width-aa,width+aa,margin.x)));\n }\n if(right && p.x>0.){\n  float delta=max(0.,uState[i+1].x-lift);\n  float width=uTuning.y*(1.05/1.35)*delta;\n  well=mix(well,vec3(.29,.32,.39),delta*(1.-smoothstep(width-aa,width+aa,margin.x)));\n }\n return well;\n}\nvoid main(){\n vec2 q=uv*uViewport;\n float pixel=uViewport.x/float(textureSize(uScene,0).x);\n float aa=max(.25,.65*pixel);\n vec4 outCol=vec4(0.);\n for(int i=0;i<8;i++){\n  if(i>=uCount)break;\n  vec4 box=uBox[i];\n  vec3 state=uState[i];\n  // Joining clips the keys at their shared boundaries, never their z travel.\n  vec2 p=q-box.xy,h=box.zw;\n  bool left=uJoin[i].x>.5,right=uJoin[i].y>.5;\n  if((left && p.x< -uCapHalf.x) || (right && p.x>=uCapHalf.x))continue;\n  if(max(abs(p.x)-h.x,abs(p.y)-h.y)>26.)continue;\n  float lift=state.x,dk=state.y,over=state.z;\n  bool ml=uStyle==2;\n  float sd=distanceToFace(p,h);\n  float wall=mix(.45,ml?1.35:uTuning.y,lift);\n  float s=uCircle ? diskShadow(p,h.x,lift) : shadowAt(p,h,lift);\n  if((left || right) && abs(p.y)>h.y-aa){\n   // Shadows can cross the seam outside the row. Avoid a hard cut in the penumbra.\n   for(int k=-1;k<=1;k+=2){\n    if(k<0 ? !left : !right)continue;\n    int j=i+k;\n    vec4 other=uBox[j];\n    vec2 d=q-other.xy;\n    if(abs(d.x)-other.z>26.)continue;\n    s=1.-(1.-s)*(1.-shadowAt(d,other.zw,uState[j].x));\n   }\n  }\n  vec4 layer=vec4(mix(vec3(.05,.07,.14),vec3(.02,.03,.07),dk)*s,s);\n  if((left || right) && lift<1.){\n   vec2 margin=uCapHalf-abs(p);\n   float inset=smoothstep(-aa,aa,min(margin.x,margin.y))*smoothstep(.0,.42,1.-lift);\n   layer=mix(layer,vec4(recess(i,p,margin,lift,aa,left,right),1.),inset);\n  }\n  float sd2=distanceToFace(p-vec2(wall,wall),h);\n  float side=1.-smoothstep(-aa,aa,sd2);\n  if(side>.001 && sd>=0.){\n   float lower=uCircle ? smoothstep(-.2,.2,(p.y-p.x)/h.x) : step(abs(p.x)-h.x,abs(p.y)-h.y);\n   vec3 edge=mix(mix(vec3(.68,.75,.84),vec3(.46,.52,.62),lower),mix(vec3(.32,.36,.44),vec3(.16,.19,.25),lower),dk);\n   if(uKeyFace)edge*=1.-lower*(.24*exp(-max(h.x-abs(p.x),0.)/1.8)+.11*p.x/h.x);\n   float ea=side*(.86+.04*lower-.04*dk);\n   layer=vec4(edge*ea,ea)+layer*(1.-ea);\n  }\n  float opacity=1.-smoothstep(-aa,aa,sd);\n  if(opacity>0.){\n   vec2 t=p/(2.*h)+.5;\n   float grain=hash12(floor((p+h)*2.))-.5;\n   float diag=(1.-t.x-t.y)*.5;\n   // Stable light/dark polarity is set by the key, never by the picture.\n   vec3 pigment=mix(vec3(.945,.955,.972),vec3(.165,.185,.235),dk)\n              +diag*mix(.03,.06,lift)+grain*mix(.032,.042,dk);\n   float alpha=mix(.64,.72,dk) + over*.06;\n   vec3 face;\n   if(!ml){\n    face=clearFace(q,p,h,sd,wall,pigment,lift,dk,over);\n   }else if(uTuning.w<.5){\n    // The Plasma reference has no backdrop capture.\n    face=mix(at(q,0.)*(1.-layer.a)+layer.rgb,pigment,alpha);\n   }else{\n    float L=ambient(box);\n    float similar=mix(L,1.-L,dk);\n    float adjusted=alpha+.19*(similar-.5);\n    face=mix(diffuse(q,mix(4.5,11.5,lift)),pigment,clamp(adjusted,.47,.87));\n   }\n   if(uKeyFace){\n    face=capLight(face,p,h,lift);\n    face*=1.-.24*(1.-lift)*exp(-max(min(p.x+h.x,p.y+h.y),0.)/2.3);\n   }\n   layer=mix(layer,vec4(clamp(face,0.,1.),1.),opacity);\n  }\n  outCol=layer+outCol*(1.-layer.a);\n }\n frag=outCol;\n}\n\n#undef main\n// Shared by the component kit, desktop demo and button lab.\n// Each draw covers one group. Isolated wide keys have a single uBox.\nuniform vec4 uDye;          // sRGB primaries and filter strength\nuniform bool uWide;\nuniform float uVisibility;\n\nvec3 toLinear(vec3 c) {\n  return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(vec3(.04045),c));\n}\nvec3 toDisplay(vec3 c) {\n  c=clamp(c,0.,1.);\n  return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));\n}\nvec3 filterColor(vec3 c) {\n  // Tint the transmitted light. Match the original linear luminance, then\n  // limit chroma along that same luminance plane when a channel overflows.\n  vec3 rgb=toLinear(clamp(c,0.,1.));\n  float y=lum(rgb);\n  vec3 dye=pow(toLinear(max(uDye.rgb,vec3(.075))),vec3(uDye.a));\n  vec3 trans=rgb*dye;\n  vec3 d=trans*(y/max(lum(trans),1e-8))-y;\n  vec3 room=mix(vec3(y),vec3(1.-y),step(vec3(0.),d));\n  vec3 k=room/max(abs(d),vec3(1e-8));\n  return toDisplay(vec3(y)+d*min(1.,min(k.x,min(k.y,k.z))));\n}\nvoid main() {\n  hi2BaseKey();\n  if(frag.a<=.0001)return;\n  vec2 q=uv*uViewport;\n  for(int i=0;i<8;i++){\n    if(i>=uCount)break;\n    vec2 p=q-uBox[i].xy, h=uBox[i].zw;\n    if(any(greaterThan(abs(p),h)))continue;\n    vec3 face=frag.rgb/max(frag.a,.0001);\n    if(uWide) {\n      // Extend only the flat middle. The end slopes each occupy half the\n      // height, however long the caption becomes.\n      float end=sign(p.x)*max(0.,abs(p.x)-(h.x-h.y));\n      face=capLight(face,vec2(end,p.y),vec2(h.y),uState[i].x);\n      face*=1.-.24*(1.-uState[i].x)*exp(-max(min(p.x+h.x,p.y+h.y),0.)/2.3);\n    }\n    if(uDye.a>0.)face=filterColor(face);\n    // Keep a light grain on the surface, independent of the 12% glass fill.\n    float grain=hash12(floor((p+h)*2.))-.5;\n    face+=grain*mix(.032,.042,uState[i].y)*.58;\n    frag.rgb=clamp(face,0.,1.)*frag.a;\n    break;\n  }\n  frag*=uVisibility;\n}\n";
  const active = new Map();
  const holder = '[data-hi2-surface="media"]';
  const keySelector = '.hi2-key,.hi2-button,.hi2-segments > button,.hi2-text';

  function collect(line) {
    const groups = new Map();
    for (const el of line.querySelectorAll(keySelector)) {
      const unit = el.closest('.hi2-bank,.hi2-segments') || el;
      if (!groups.has(unit)) groups.set(unit, []);
      groups.get(unit).push(el);
    }
    return Array.from(groups, ([unit, buttons]) => ({ unit, buttons }));
  }
  function settings(el) {
    const css = getComputedStyle(el),
      palette = ButtonPalette.read(el);
    const enabled = !el.closest('[data-hi2-color="off"]');
    return {
      // A host can vary these independently without recreating keys.
      press: el.dataset.hi2Press !== 'off',
      dish: el.dataset.hi2Dish !== 'off',
      prominent: el.hasAttribute('data-hi2-prominent'),
      color: palette.color,
      strength: enabled ? palette.mediaStrength : 0,
      transmission: Math.round(parseFloat(css.getPropertyValue('--hi2-transmission')) * 100),
      blur: parseFloat(css.getPropertyValue('--hi2-blur')),
      ink: el.closest('[data-hi2-ink]')?.dataset.hi2Ink || 'auto',
      motion: !el.closest('[data-hi2-motion="off"]'),
    };
  }
  // Reproduce the displayed object-fit crop, including the host's pan,
  // brightness and zoom. The image itself remains an ordinary <img>.
  function sampleImage(element, source, canvas) {
    if (!source.naturalWidth) return false;
    const bed = element.getBoundingClientRect(),
      box = source.getBoundingClientRect();
    if (!box.width || !box.height || !bed.width || !bed.height) return false;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(bed.width * dpr),
      h = Math.round(bed.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d'),
      style = getComputedStyle(source);
    ctx.setTransform(w / bed.width, 0, 0, h / bed.height, 0, 0);
    ctx.save();
    ctx.clearRect(0, 0, bed.width, bed.height);
    ctx.fillStyle = getComputedStyle(element).backgroundColor;
    ctx.fillRect(0, 0, bed.width, bed.height);
    ctx.translate(box.left - bed.left, box.top - bed.top);
    ctx.beginPath();
    ctx.rect(0, 0, box.width, box.height);
    ctx.clip();
    const iw = source.naturalWidth,
      ih = source.naturalHeight;
    const fit =
      style.objectFit === 'contain'
        ? Math.min(box.width / iw, box.height / ih)
        : Math.max(box.width / iw, box.height / ih);
    const xSize = style.objectFit === 'fill' ? box.width : iw * fit,
      ySize = style.objectFit === 'fill' ? box.height : ih * fit;
    const offsets = style.objectPosition.split(' ');
    const pos = (v, free) => (v.endsWith('%') ? (free * parseFloat(v)) / 100 : parseFloat(v));
    ctx.filter = style.filter;
    ctx.drawImage(
      source,
      pos(offsets[0], box.width - xSize),
      pos(offsets[1], box.height - ySize),
      xSize,
      ySize,
    );
    ctx.restore();
    return true;
  }

  function mount(bed, line, source) {
    const image = source instanceof HTMLImageElement;
    const scene = image ? document.createElement('canvas') : source;
    const units = collect(line);
    const opts = { line, scene, units, shader };
    let renderer = null,
      frame = 0,
      state,
      closed = false;
    const abort = new AbortController();
    function listen(el, type, fn, capture = false) {
      el.addEventListener(type, fn, { capture, signal: abort.signal });
    }
    function stop() {
      renderer?.destroy();
      renderer = null;
    }
    function measure() {
      frame = 0;
      if (closed || !line.isConnected) return;
      if (
        bed.dataset.mode === 'apple' ||
        line.matches('[data-mode="apple"] .hi2-sample *') ||
        line.closest('[data-hi2-glass="off"]') ||
        (!line.closest('[data-hi2-glass]') && matchMedia('(prefers-reduced-transparency:reduce)').matches)
      ) {
        stop();
        return;
      }
      if (!line.offsetWidth || !line.offsetHeight) return;
      try {
        if (image && !sampleImage(bed, source, scene)) return;
        if (!renderer) renderer = new PictureKeys(bed, () => {}, opts);
        renderer.measure(source, state);
      } catch (err) {
        // An external image may be drawable but not readable. Its normal CSS
        // faces remain usable without sampling the pixels.
        stop();
        if (err.name !== 'SecurityError') throw err;
        if (image) scene.width = 0;
        return;
      }
      if (image && source.getAnimations().some((a) => a.playState === 'running')) schedule();
    }
    function schedule() {
      if (!closed && !frame) frame = requestAnimationFrame(measure);
    }
    function refresh() {
      state = { ...state, ...settings(bed) };
      if (state.press === false) state.pressed = null;
      if (state.press === false || bed.dataset.mode !== 'homura') {
        document.dispatchEvent(new CustomEvent('hi2:press-sync'));
      }
      schedule();
    }
    function interact(change) {
      Object.assign(state, change);
      renderer?.update(state);
    }
    // Use one eligibility rule for keyboard, pointer and fallback renderers.
    const usesPhysicalPress = el => typeof HI2Press !== 'undefined' && HI2Press.isEligible(el);
    const key = (e) => e.target.closest(keySelector);
    listen(line, 'hi2:key-stroke', () => {
      renderer?.update(state);
    });
    listen(line, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      const target = key(e);
      if (usesPhysicalPress(target)) return;
      interact({ pressed: target });
    });
    listen(line, 'pointermove', (e) => {
      if (state.pressed?.closest('.hi2-segments.ios-dragging')) interact({ pressed: null });
    });
    listen(line, 'pointerover', (e) => interact({ hovered: key(e) }));
    listen(line, 'pointerleave', () => interact({ hovered: null }));
    listen(line, 'keydown', (e) => {
      if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      const target = key(e);
      if (usesPhysicalPress(target)) return;
      interact({ pressed: target });
    });
    listen(line, 'focusout', (e) => {
      if (e.target === state.pressed) interact({ pressed: null });
    });
    function release() {
      if (state.pressed) interact({ pressed: null });
    }
    listen(window, 'pointerup', release, true);
    listen(window, 'pointercancel', release, true);
    listen(window, 'keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') release();
    });
    listen(window, 'blur', () => interact({ pressed: null, hovered: null }));
    const geometry = new ResizeObserver(schedule);
    geometry.observe(bed);
    geometry.observe(line);
    for (const g of units) geometry.observe(g.unit);
    if (image)
      for (const type of ['load', 'transitionrun', 'transitionend', 'transitioncancel'])
        listen(source, type, schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(line, {
      attributes: true,
      subtree: true,
      attributeFilter: ['aria-pressed', 'aria-checked', 'disabled', 'data-hi2-preview'],
    });
    if (image) observer.observe(source, { attributes: true, attributeFilter: ['style', 'src', 'class'] });
    refresh();
    const original = units.flatMap((group) => group.buttons);
    return {
      refresh,
      schedule,
      sameContents(nextSource) {
        const dom = line.querySelectorAll(keySelector);
        return (
          source === nextSource && original.length === dom.length && original.every((b, i) => b === dom[i])
        );
      },
      dispose() {
        closed = true;
        abort.abort();
        cancelAnimationFrame(frame);
        geometry.disconnect();
        observer.disconnect();
        stop();
        active.delete(line);
      },
    };
  }

  function clear(scope) {
    for (const [line, binding] of active) if (!line.isConnected || scope?.contains(line)) binding.dispose();
  }
  function refresh(scope = document) {
    clear();
    const hosts = new Set(scope.querySelectorAll('.hi2'));
    const parent = scope.closest?.('.hi2');
    if (parent) hosts.add(parent);
    for (const host of hosts) {
      const { color, solidStrength, night } = ButtonPalette.read(host);
      const plain = host.closest('[data-hi2-color="off"]') ? (night ? '#e9eaf0' : '#252834') : color;
      ButtonPalette.paint(host, plain, solidStrength, night);
    }
    for (const [line, binding] of active) if (scope.contains(line)) binding.refresh();
  }
  function init(scope = document) {
    const lines = [...scope.querySelectorAll('[data-hi2-controls]')];
    if (scope.matches?.('[data-hi2-controls]')) lines.push(scope);
    for (const line of lines) {
      const bed = line.closest(holder),
        source = bed?.querySelector('[data-hi2-background]');
      if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) continue;
      const existing = active.get(line);
      if (existing?.sameContents(source)) continue;
      existing?.dispose();
      active.set(line, mount(bed, line, source));
    }
    refresh(scope);
  }
  return { init, clear, refresh, redraw: (line) => active.get(line)?.schedule() };
})();

;
(() => {
  'use strict';
  const root = document.documentElement;
  const selector = [
    '.hi2 .hi2-segments > button:enabled',
    '.hi2 input.hi2-switch:enabled',
    '.unit.style-0 input.hi-switch:enabled',
    '.unit.style-3 input.hi-switch:enabled',
  ].join(', ');
  let active = null,
    blocked = null;

  // A local change of handle or press style cancels a captured gesture
  // just as a complete mode switch does.
  const gripMode = (control) =>
    [root.dataset.mode, control.hasAttribute('data-lever'), root.hasAttribute('data-press')].join('/');
  function valid({ source, control, mode }) {
    return (
      gripMode(control) === mode &&
      source.isConnected &&
      source.matches(selector) &&
      (source === control || source.parentElement === control)
    );
  }
  const observer = new MutationObserver(() => {
    if (!active) return;
    if (!valid(active) || (active.preview && active.preview.parentElement !== active.control))
      return cancel();
    if (active.preview?.matches(':disabled')) setPreview(nearest(active.control, active.x));
  });

  function setPreview(button) {
    const { preview, previous } = active;
    if (button === preview) return;
    if (preview) {
      if (previous === null) preview.removeAttribute('data-hi2-preview');
      else preview.setAttribute('data-hi2-preview', previous);
    }
    active.preview = button;
    if (button) {
      active.previous = button.getAttribute('data-hi2-preview');
      button.setAttribute('data-hi2-preview', 'pressed');
    }
  }

  function clear(blockClick) {
    if (!active) return;
    const { control, id, dragging } = active;
    setPreview(null);
    active = null;
    observer.disconnect();
    if (blockClick) blocked = id;
    control.classList.remove('ios-holding', 'ios-dragging');
    if (dragging) {
      control.style.removeProperty('--ios-drag-x');
      if (control.hasPointerCapture(id)) control.releasePointerCapture(id);
    }
  }
  const cancel = () => clear(true);
  const owns = (e) => active && active.id === e.pointerId;
  function center(el) {
    const rect = el.getBoundingClientRect();
    return rect.left + rect.width / 2;
  }
  function nearest(control, x) {
    let best = null,
      distance = Infinity;
    for (const button of control.querySelectorAll(':scope > button:enabled')) {
      const d = Math.abs(center(button) - x);
      if (d < distance) {
        best = button;
        distance = d;
      }
    }
    return best;
  }

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      if (active && !owns(e)) return;
      clear(false);
      blocked = null;
      const source = e.target.closest?.(selector);
      if (!source) return;
      const control = source.matches('input') ? source : source.parentElement;
      active = {
        source,
        control,
        mode: gripMode(control),
        id: e.pointerId,
        start: e.clientX,
        dragging: false,
      };
      control.classList.add('ios-holding');
      observer.observe(root, {
        subtree: true,
        childList: true,
        attributeFilter: ['data-mode', 'data-press', 'data-lever', 'class', 'disabled'],
      });
    },
    true,
  );

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!owns(e)) return;
      // The pointer can leave the window and be released before capture starts.
      if (!(e.buttons & 1) || !valid(active)) return cancel();
      const { source, control, start } = active;
      if (!active.dragging) {
        if (Math.abs(e.clientX - start) <= 4) return;
        active.dragging = true;
        control.setPointerCapture(e.pointerId);
        control.classList.add('ios-dragging');
      }
      const { left, width } = control.getBoundingClientRect();
      const localWidth = control.offsetWidth;
      if (!width || !localWidth) return cancel();
      const inset = parseFloat(getComputedStyle(control).getPropertyValue('--lever-half')) || 21;
      let min = width * inset / localWidth,
        max = width - min;
      if (source !== control) {
        const items = control.querySelectorAll(':scope > button');
        const first = center(items[0]) - left,
          last = center(items[items.length - 1]) - left;
        min = Math.min(first, last);
        max = Math.max(first, last);
        active.x = e.clientX;
        setPreview(control.closest('[data-mode="apple"] .hi2-sample, [data-hi2-keys="off"]') ? null : nearest(control, active.x));
      }
      const x = Math.max(min, Math.min(max, e.clientX - left));
      // The material lab scales the whole group. CSS positions are local to the control.
      control.style.setProperty('--ios-drag-x', (x * localWidth) / width + 'px');
    },
    true,
  );

  window.addEventListener(
    'pointerup',
    (e) => {
      if (!owns(e)) return;
      if (!valid(active)) return cancel();
      const { source, control, dragging, mode } = active;
      if (!dragging) return clear(false);
      const target = source === control ? control : nearest(control, e.clientX);
      clear(true);
      if (!target) return;
      target.focus({ preventScroll: true });
      if (!valid({ source: target, control, mode })) return;
      if (source !== control || control.checked !== e.clientX >= center(control)) target.click();
    },
    true,
  );

  window.addEventListener(
    'pointercancel',
    (e) => {
      if (owns(e)) cancel();
    },
    true,
  );
  window.addEventListener(
    'lostpointercapture',
    (e) => {
      // Touch may transfer implicit capture from the pressed label to its group.
      if (owns(e) && (!active.dragging || e.target === active.control)) cancel();
    },
    true,
  );
  window.addEventListener('blur', cancel);

  // A new press clears the guard even if this gesture produced no native click.
  window.addEventListener(
    'click',
    (e) => {
      if (blocked === null || !e.isTrusted || !e.detail) return;
      if (e.pointerId != null && e.pointerId !== blocked) return;
      blocked = null;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
})();

;
// HI2 Web controls. Native inputs retain their form and keyboard semantics.
const HI2UI = (() => {
  'use strict';
  const svgSymbols = "<symbol id=\"hi2-activity\" viewBox=\"0 0 24 24\">\n  <path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\" />\n</symbol><symbol id=\"hi2-archive\" viewBox=\"0 0 24 24\">\n  <rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\" />\n  <path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8\" />\n  <path d=\"M10 12h4\" />\n</symbol><symbol id=\"hi2-arrow-down-to-line\" viewBox=\"0 0 24 24\">\n  <path d=\"M12 17V3\" />\n  <path d=\"m6 11 6 6 6-6\" />\n  <path d=\"M19 21H5\" />\n</symbol><symbol id=\"hi2-arrow-down\" viewBox=\"0 0 24 24\">\n  <path d=\"M12 5v14\" />\n  <path d=\"m19 12-7 7-7-7\" />\n</symbol><symbol id=\"hi2-arrow-left\" viewBox=\"0 0 24 24\">\n  <path d=\"m12 19-7-7 7-7\" />\n  <path d=\"M19 12H5\" />\n</symbol><symbol id=\"hi2-arrow-right\" viewBox=\"0 0 24 24\">\n  <path d=\"M5 12h14\" />\n  <path d=\"m12 5 7 7-7 7\" />\n</symbol><symbol id=\"hi2-arrow-up-right\" viewBox=\"0 0 24 24\">\n  <path d=\"M7 7h10v10\" />\n  <path d=\"M7 17 17 7\" />\n</symbol><symbol id=\"hi2-arrow-up\" viewBox=\"0 0 24 24\">\n  <path d=\"m5 12 7-7 7 7\" />\n  <path d=\"M12 19V5\" />\n</symbol><symbol id=\"hi2-audio-lines\" viewBox=\"0 0 24 24\">\n  <path d=\"M2 10v3\" />\n  <path d=\"M6 6v11\" />\n  <path d=\"M10 3v18\" />\n  <path d=\"M14 8v7\" />\n  <path d=\"M18 5v13\" />\n  <path d=\"M22 10v3\" />\n</symbol><symbol id=\"hi2-bell\" viewBox=\"0 0 24 24\">\n  <path d=\"M10.268 21a2 2 0 0 0 3.464 0\" />\n  <path d=\"M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326\" />\n</symbol><symbol id=\"hi2-book-open\" viewBox=\"0 0 24 24\">\n  <path d=\"M12 7v14\" />\n  <path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\" />\n</symbol><symbol id=\"hi2-bookmark\" viewBox=\"0 0 24 24\">\n  <path d=\"m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z\" />\n</symbol><symbol id=\"hi2-box\" viewBox=\"0 0 24 24\">\n  <path d=\"M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z\" />\n  <path d=\"m3.3 7 8.7 5 8.7-5\" />\n  <path d=\"M12 22V12\" />\n</symbol><symbol id=\"hi2-boxes\" viewBox=\"0 0 24 24\">\n  <path d=\"M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z\" />\n  <path d=\"m7 16.5-4.74-2.85\" />\n  <path d=\"m7 16.5 5-3\" />\n  <path d=\"M7 16.5v5.17\" />\n  <path d=\"M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z\" />\n  <path d=\"m17 16.5-5-3\" />\n  <path d=\"m17 16.5 4.74-2.85\" />\n  <path d=\"M17 16.5v5.17\" />\n  <path d=\"M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z\" />\n  <path d=\"M12 8 7.26 5.15\" />\n  <path d=\"m12 8 4.74-2.85\" />\n  <path d=\"M12 13.5V8\" />\n</symbol><symbol id=\"hi2-braces\" viewBox=\"0 0 24 24\">\n  <path d=\"M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1\" />\n  <path d=\"M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1\" />\n</symbol><symbol id=\"hi2-check\" viewBox=\"0 0 24 24\">\n  <path d=\"M20 6 9 17l-5-5\" />\n</symbol><symbol id=\"hi2-chevron-down\" viewBox=\"0 0 24 24\">\n  <path d=\"m6 9 6 6 6-6\" />\n</symbol><symbol id=\"hi2-chevron-left\" viewBox=\"0 0 24 24\">\n  <path d=\"m15 18-6-6 6-6\" />\n</symbol><symbol id=\"hi2-chevron-right\" viewBox=\"0 0 24 24\">\n  <path d=\"m9 18 6-6-6-6\" />\n</symbol><symbol id=\"hi2-circle-alert\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\" />\n  <line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\" />\n</symbol><symbol id=\"hi2-circle-arrow-down\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 8v8\" />\n  <path d=\"m8 12 4 4 4-4\" />\n</symbol><symbol id=\"hi2-circle-check\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"m9 12 2 2 4-4\" />\n</symbol><symbol id=\"hi2-circle-help\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\" />\n  <path d=\"M12 17h.01\" />\n</symbol><symbol id=\"hi2-circle\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n</symbol><symbol id=\"hi2-cloud\" viewBox=\"0 0 24 24\">\n  <path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z\" />\n</symbol><symbol id=\"hi2-code-xml\" viewBox=\"0 0 24 24\">\n  <path d=\"m18 16 4-4-4-4\" />\n  <path d=\"m6 8-4 4 4 4\" />\n  <path d=\"m14.5 4-5 16\" />\n</symbol><symbol id=\"hi2-columns-2\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M12 3v18\" />\n</symbol><symbol id=\"hi2-contrast\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 18a6 6 0 0 0 0-12v12z\" />\n</symbol><symbol id=\"hi2-copy\" viewBox=\"0 0 24 24\">\n  <rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\" />\n  <path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\" />\n</symbol><symbol id=\"hi2-disc-3\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M6 12c0-1.7.7-3.2 1.8-4.2\" />\n  <circle cx=\"12\" cy=\"12\" r=\"2\" />\n  <path d=\"M18 12c0 1.7-.7 3.2-1.8 4.2\" />\n</symbol><symbol id=\"hi2-disc\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <circle cx=\"12\" cy=\"12\" r=\"2\" />\n</symbol><symbol id=\"hi2-download\" viewBox=\"0 0 24 24\">\n  <path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />\n  <polyline points=\"7 10 12 15 17 10\" />\n  <line x1=\"12\" x2=\"12\" y1=\"15\" y2=\"3\" />\n</symbol><symbol id=\"hi2-ellipsis-vertical\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"1\" />\n  <circle cx=\"12\" cy=\"5\" r=\"1\" />\n  <circle cx=\"12\" cy=\"19\" r=\"1\" />\n</symbol><symbol id=\"hi2-ellipsis\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"1\" />\n  <circle cx=\"19\" cy=\"12\" r=\"1\" />\n  <circle cx=\"5\" cy=\"12\" r=\"1\" />\n</symbol><symbol id=\"hi2-expand\" viewBox=\"0 0 24 24\">\n  <path d=\"m21 21-6-6m6 6v-4.8m0 4.8h-4.8\" />\n  <path d=\"M3 16.2V21m0 0h4.8M3 21l6-6\" />\n  <path d=\"M21 7.8V3m0 0h-4.8M21 3l-6 6\" />\n  <path d=\"M3 7.8V3m0 0h4.8M3 3l6 6\" />\n</symbol><symbol id=\"hi2-eye-off\" viewBox=\"0 0 24 24\">\n  <path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49\" />\n  <path d=\"M14.084 14.158a3 3 0 0 1-4.242-4.242\" />\n  <path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143\" />\n  <path d=\"m2 2 20 20\" />\n</symbol><symbol id=\"hi2-eye\" viewBox=\"0 0 24 24\">\n  <path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n</symbol><symbol id=\"hi2-file-audio-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v2\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />\n  <circle cx=\"3\" cy=\"17\" r=\"1\" />\n  <path d=\"M2 17v-3a4 4 0 0 1 8 0v3\" />\n  <circle cx=\"9\" cy=\"17\" r=\"1\" />\n</symbol><symbol id=\"hi2-file-down\" viewBox=\"0 0 24 24\">\n  <path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />\n  <path d=\"M12 18v-6\" />\n  <path d=\"m9 15 3 3 3-3\" />\n</symbol><symbol id=\"hi2-focus\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n  <path d=\"M3 7V5a2 2 0 0 1 2-2h2\" />\n  <path d=\"M17 3h2a2 2 0 0 1 2 2v2\" />\n  <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" />\n  <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" />\n</symbol><symbol id=\"hi2-folder-open\" viewBox=\"0 0 24 24\">\n  <path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\" />\n</symbol><symbol id=\"hi2-frame\" viewBox=\"0 0 24 24\">\n  <line x1=\"22\" x2=\"2\" y1=\"6\" y2=\"6\" />\n  <line x1=\"22\" x2=\"2\" y1=\"18\" y2=\"18\" />\n  <line x1=\"6\" x2=\"6\" y1=\"2\" y2=\"22\" />\n  <line x1=\"18\" x2=\"18\" y1=\"2\" y2=\"22\" />\n</symbol><symbol id=\"hi2-gallery-horizontal-end\" viewBox=\"0 0 24 24\">\n  <path d=\"M2 7v10\" />\n  <path d=\"M6 5v14\" />\n  <rect width=\"12\" height=\"18\" x=\"10\" y=\"3\" rx=\"2\" />\n</symbol><symbol id=\"hi2-grid-2x2\" viewBox=\"0 0 24 24\">\n  <path d=\"M12 3v18\" />\n  <path d=\"M3 12h18\" />\n  <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" />\n</symbol><symbol id=\"hi2-grip-vertical\" viewBox=\"0 0 24 24\">\n  <circle cx=\"9\" cy=\"12\" r=\"1\" />\n  <circle cx=\"9\" cy=\"5\" r=\"1\" />\n  <circle cx=\"9\" cy=\"19\" r=\"1\" />\n  <circle cx=\"15\" cy=\"12\" r=\"1\" />\n  <circle cx=\"15\" cy=\"5\" r=\"1\" />\n  <circle cx=\"15\" cy=\"19\" r=\"1\" />\n</symbol><symbol id=\"hi2-heart\" viewBox=\"0 0 24 24\">\n  <path d=\"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z\" />\n</symbol><symbol id=\"hi2-image-plus\" viewBox=\"0 0 24 24\">\n  <path d=\"M16 5h6\" />\n  <path d=\"M19 2v6\" />\n  <path d=\"M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5\" />\n  <path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\" />\n  <circle cx=\"9\" cy=\"9\" r=\"2\" />\n</symbol><symbol id=\"hi2-image\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\" />\n  <circle cx=\"9\" cy=\"9\" r=\"2\" />\n  <path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\" />\n</symbol><symbol id=\"hi2-info\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 16v-4\" />\n  <path d=\"M12 8h.01\" />\n</symbol><symbol id=\"hi2-keyboard\" viewBox=\"0 0 24 24\">\n  <path d=\"M10 8h.01\" />\n  <path d=\"M12 12h.01\" />\n  <path d=\"M14 8h.01\" />\n  <path d=\"M16 12h.01\" />\n  <path d=\"M18 8h.01\" />\n  <path d=\"M6 8h.01\" />\n  <path d=\"M7 16h10\" />\n  <path d=\"M8 12h.01\" />\n  <rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\" />\n</symbol><symbol id=\"hi2-layers-2\" viewBox=\"0 0 24 24\">\n  <path d=\"m16.02 12 5.48 3.13a1 1 0 0 1 0 1.74L13 21.74a2 2 0 0 1-2 0l-8.5-4.87a1 1 0 0 1 0-1.74L7.98 12\" />\n  <path d=\"M13 13.74a2 2 0 0 1-2 0L2.5 8.87a1 1 0 0 1 0-1.74L11 2.26a2 2 0 0 1 2 0l8.5 4.87a1 1 0 0 1 0 1.74Z\" />\n</symbol><symbol id=\"hi2-layers\" viewBox=\"0 0 24 24\">\n  <path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\" />\n  <path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\" />\n  <path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\" />\n</symbol><symbol id=\"hi2-layout-grid\" viewBox=\"0 0 24 24\">\n  <rect width=\"7\" height=\"7\" x=\"3\" y=\"3\" rx=\"1\" />\n  <rect width=\"7\" height=\"7\" x=\"14\" y=\"3\" rx=\"1\" />\n  <rect width=\"7\" height=\"7\" x=\"14\" y=\"14\" rx=\"1\" />\n  <rect width=\"7\" height=\"7\" x=\"3\" y=\"14\" rx=\"1\" />\n</symbol><symbol id=\"hi2-library-big\" viewBox=\"0 0 24 24\">\n  <rect width=\"8\" height=\"18\" x=\"3\" y=\"3\" rx=\"1\" />\n  <path d=\"M7 3v18\" />\n  <path d=\"M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z\" />\n</symbol><symbol id=\"hi2-link-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M9 17H7A5 5 0 0 1 7 7h2\" />\n  <path d=\"M15 7h2a5 5 0 1 1 0 10h-2\" />\n  <line x1=\"8\" x2=\"16\" y1=\"12\" y2=\"12\" />\n</symbol><symbol id=\"hi2-list-filter\" viewBox=\"0 0 24 24\">\n  <path d=\"M3 6h18\" />\n  <path d=\"M7 12h10\" />\n  <path d=\"M10 18h4\" />\n</symbol><symbol id=\"hi2-list-music\" viewBox=\"0 0 24 24\">\n  <path d=\"M21 15V6\" />\n  <path d=\"M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z\" />\n  <path d=\"M12 12H3\" />\n  <path d=\"M16 6H3\" />\n  <path d=\"M12 18H3\" />\n</symbol><symbol id=\"hi2-list-plus\" viewBox=\"0 0 24 24\">\n  <path d=\"M11 12H3\" />\n  <path d=\"M16 6H3\" />\n  <path d=\"M16 18H3\" />\n  <path d=\"M18 9v6\" />\n  <path d=\"M21 12h-6\" />\n</symbol><symbol id=\"hi2-list\" viewBox=\"0 0 24 24\">\n  <path d=\"M3 12h.01\" />\n  <path d=\"M3 18h.01\" />\n  <path d=\"M3 6h.01\" />\n  <path d=\"M8 12h13\" />\n  <path d=\"M8 18h13\" />\n  <path d=\"M8 6h13\" />\n</symbol><symbol id=\"hi2-maximize-2\" viewBox=\"0 0 24 24\">\n  <polyline points=\"15 3 21 3 21 9\" />\n  <polyline points=\"9 21 3 21 3 15\" />\n  <line x1=\"21\" x2=\"14\" y1=\"3\" y2=\"10\" />\n  <line x1=\"3\" x2=\"10\" y1=\"21\" y2=\"14\" />\n</symbol><symbol id=\"hi2-maximize\" viewBox=\"0 0 24 24\">\n  <path d=\"M8 3H5a2 2 0 0 0-2 2v3\" />\n  <path d=\"M21 8V5a2 2 0 0 0-2-2h-3\" />\n  <path d=\"M3 16v3a2 2 0 0 0 2 2h3\" />\n  <path d=\"M16 21h3a2 2 0 0 0 2-2v-3\" />\n</symbol><symbol id=\"hi2-menu\" viewBox=\"0 0 24 24\">\n  <line x1=\"4\" x2=\"20\" y1=\"12\" y2=\"12\" />\n  <line x1=\"4\" x2=\"20\" y1=\"6\" y2=\"6\" />\n  <line x1=\"4\" x2=\"20\" y1=\"18\" y2=\"18\" />\n</symbol><symbol id=\"hi2-minimize\" viewBox=\"0 0 24 24\">\n  <path d=\"M8 3v3a2 2 0 0 1-2 2H3\" />\n  <path d=\"M21 8h-3a2 2 0 0 1-2-2V3\" />\n  <path d=\"M3 16h3a2 2 0 0 1 2 2v3\" />\n  <path d=\"M16 21v-3a2 2 0 0 1 2-2h3\" />\n</symbol><symbol id=\"hi2-minus\" viewBox=\"0 0 24 24\">\n  <path d=\"M5 12h14\" />\n</symbol><symbol id=\"hi2-monitor\" viewBox=\"0 0 24 24\">\n  <rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\" />\n  <line x1=\"8\" x2=\"16\" y1=\"21\" y2=\"21\" />\n  <line x1=\"12\" x2=\"12\" y1=\"17\" y2=\"21\" />\n</symbol><symbol id=\"hi2-moon\" viewBox=\"0 0 24 24\">\n  <path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z\" />\n</symbol><symbol id=\"hi2-mouse-pointer-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z\" />\n</symbol><symbol id=\"hi2-move\" viewBox=\"0 0 24 24\">\n  <path d=\"M12 2v20\" />\n  <path d=\"m15 19-3 3-3-3\" />\n  <path d=\"m19 9 3 3-3 3\" />\n  <path d=\"M2 12h20\" />\n  <path d=\"m5 9-3 3 3 3\" />\n  <path d=\"m9 5 3-3 3 3\" />\n</symbol><symbol id=\"hi2-music-2\" viewBox=\"0 0 24 24\">\n  <circle cx=\"8\" cy=\"18\" r=\"4\" />\n  <path d=\"M12 18V2l7 4\" />\n</symbol><symbol id=\"hi2-palette\" viewBox=\"0 0 24 24\">\n  <circle cx=\"13.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\" />\n  <circle cx=\"17.5\" cy=\"10.5\" r=\".5\" fill=\"currentColor\" />\n  <circle cx=\"8.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\" />\n  <circle cx=\"6.5\" cy=\"12.5\" r=\".5\" fill=\"currentColor\" />\n  <path d=\"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z\" />\n</symbol><symbol id=\"hi2-panel-left\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M9 3v18\" />\n</symbol><symbol id=\"hi2-panel-right\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M15 3v18\" />\n</symbol><symbol id=\"hi2-panel-top\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M3 9h18\" />\n</symbol><symbol id=\"hi2-panels-left-bottom\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M9 3v18\" />\n  <path d=\"M9 15h12\" />\n</symbol><symbol id=\"hi2-panels-top-left\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M3 9h18\" />\n  <path d=\"M9 21V9\" />\n</symbol><symbol id=\"hi2-pause\" viewBox=\"0 0 24 24\">\n  <rect x=\"14\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\" />\n  <rect x=\"6\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\" />\n</symbol><symbol id=\"hi2-picture-in-picture-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4\" />\n  <rect width=\"10\" height=\"7\" x=\"12\" y=\"13\" rx=\"2\" />\n</symbol><symbol id=\"hi2-play\" viewBox=\"0 0 24 24\">\n  <polygon points=\"6 3 20 12 6 21 6 3\" />\n</symbol><symbol id=\"hi2-plus\" viewBox=\"0 0 24 24\">\n  <path d=\"M5 12h14\" />\n  <path d=\"M12 5v14\" />\n</symbol><symbol id=\"hi2-quote\" viewBox=\"0 0 24 24\">\n  <path d=\"M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z\" />\n  <path d=\"M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z\" />\n</symbol><symbol id=\"hi2-radio\" viewBox=\"0 0 24 24\">\n  <path d=\"M4.9 19.1C1 15.2 1 8.8 4.9 4.9\" />\n  <path d=\"M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5\" />\n  <circle cx=\"12\" cy=\"12\" r=\"2\" />\n  <path d=\"M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5\" />\n  <path d=\"M19.1 4.9C23 8.8 23 15.1 19.1 19\" />\n</symbol><symbol id=\"hi2-repeat-1\" viewBox=\"0 0 24 24\">\n  <path d=\"m17 2 4 4-4 4\" />\n  <path d=\"M3 11v-1a4 4 0 0 1 4-4h14\" />\n  <path d=\"m7 22-4-4 4-4\" />\n  <path d=\"M21 13v1a4 4 0 0 1-4 4H3\" />\n  <path d=\"M11 10h1v4\" />\n</symbol><symbol id=\"hi2-repeat\" viewBox=\"0 0 24 24\">\n  <path d=\"m17 2 4 4-4 4\" />\n  <path d=\"M3 11v-1a4 4 0 0 1 4-4h14\" />\n  <path d=\"m7 22-4-4 4-4\" />\n  <path d=\"M21 13v1a4 4 0 0 1-4 4H3\" />\n</symbol><symbol id=\"hi2-rotate-ccw\" viewBox=\"0 0 24 24\">\n  <path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" />\n  <path d=\"M3 3v5h5\" />\n</symbol><symbol id=\"hi2-rows-3\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M21 9H3\" />\n  <path d=\"M21 15H3\" />\n</symbol><symbol id=\"hi2-save\" viewBox=\"0 0 24 24\">\n  <path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\" />\n  <path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\" />\n  <path d=\"M7 3v4a1 1 0 0 0 1 1h7\" />\n</symbol><symbol id=\"hi2-scan-line\" viewBox=\"0 0 24 24\">\n  <path d=\"M3 7V5a2 2 0 0 1 2-2h2\" />\n  <path d=\"M17 3h2a2 2 0 0 1 2 2v2\" />\n  <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" />\n  <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" />\n  <path d=\"M7 12h10\" />\n</symbol><symbol id=\"hi2-scan\" viewBox=\"0 0 24 24\">\n  <path d=\"M3 7V5a2 2 0 0 1 2-2h2\" />\n  <path d=\"M17 3h2a2 2 0 0 1 2 2v2\" />\n  <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" />\n  <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" />\n</symbol><symbol id=\"hi2-search\" viewBox=\"0 0 24 24\">\n  <circle cx=\"11\" cy=\"11\" r=\"8\" />\n  <path d=\"m21 21-4.3-4.3\" />\n</symbol><symbol id=\"hi2-settings-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M20 7h-9\" />\n  <path d=\"M14 17H5\" />\n  <circle cx=\"17\" cy=\"17\" r=\"3\" />\n  <circle cx=\"7\" cy=\"7\" r=\"3\" />\n</symbol><symbol id=\"hi2-settings\" viewBox=\"0 0 24 24\">\n  <path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n</symbol><symbol id=\"hi2-shuffle\" viewBox=\"0 0 24 24\">\n  <path d=\"m18 14 4 4-4 4\" />\n  <path d=\"m18 2 4 4-4 4\" />\n  <path d=\"M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22\" />\n  <path d=\"M2 6h1.972a4 4 0 0 1 3.6 2.2\" />\n  <path d=\"M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45\" />\n</symbol><symbol id=\"hi2-skip-back\" viewBox=\"0 0 24 24\">\n  <polygon points=\"19 20 9 12 19 4 19 20\" />\n  <line x1=\"5\" x2=\"5\" y1=\"19\" y2=\"5\" />\n</symbol><symbol id=\"hi2-skip-forward\" viewBox=\"0 0 24 24\">\n  <polygon points=\"5 4 15 12 5 20 5 4\" />\n  <line x1=\"19\" x2=\"19\" y1=\"5\" y2=\"19\" />\n</symbol><symbol id=\"hi2-sliders-horizontal\" viewBox=\"0 0 24 24\">\n  <line x1=\"21\" x2=\"14\" y1=\"4\" y2=\"4\" />\n  <line x1=\"10\" x2=\"3\" y1=\"4\" y2=\"4\" />\n  <line x1=\"21\" x2=\"12\" y1=\"12\" y2=\"12\" />\n  <line x1=\"8\" x2=\"3\" y1=\"12\" y2=\"12\" />\n  <line x1=\"21\" x2=\"16\" y1=\"20\" y2=\"20\" />\n  <line x1=\"12\" x2=\"3\" y1=\"20\" y2=\"20\" />\n  <line x1=\"14\" x2=\"14\" y1=\"2\" y2=\"6\" />\n  <line x1=\"8\" x2=\"8\" y1=\"10\" y2=\"14\" />\n  <line x1=\"16\" x2=\"16\" y1=\"18\" y2=\"22\" />\n</symbol><symbol id=\"hi2-sliders-vertical\" viewBox=\"0 0 24 24\">\n  <line x1=\"4\" x2=\"4\" y1=\"21\" y2=\"14\" />\n  <line x1=\"4\" x2=\"4\" y1=\"10\" y2=\"3\" />\n  <line x1=\"12\" x2=\"12\" y1=\"21\" y2=\"12\" />\n  <line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"3\" />\n  <line x1=\"20\" x2=\"20\" y1=\"21\" y2=\"16\" />\n  <line x1=\"20\" x2=\"20\" y1=\"12\" y2=\"3\" />\n  <line x1=\"2\" x2=\"6\" y1=\"14\" y2=\"14\" />\n  <line x1=\"10\" x2=\"14\" y1=\"8\" y2=\"8\" />\n  <line x1=\"18\" x2=\"22\" y1=\"16\" y2=\"16\" />\n</symbol><symbol id=\"hi2-square-check\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"m9 12 2 2 4-4\" />\n</symbol><symbol id=\"hi2-square-minus\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M8 12h8\" />\n</symbol><symbol id=\"hi2-square-mouse-pointer\" viewBox=\"0 0 24 24\">\n  <path d=\"M12.034 12.681a.498.498 0 0 1 .647-.647l9 3.5a.5.5 0 0 1-.033.943l-3.444 1.068a1 1 0 0 0-.66.66l-1.067 3.443a.5.5 0 0 1-.943.033z\" />\n  <path d=\"M21 11V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6\" />\n</symbol><symbol id=\"hi2-square-plus\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M8 12h8\" />\n  <path d=\"M12 8v8\" />\n</symbol><symbol id=\"hi2-square\" viewBox=\"0 0 24 24\">\n  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n</symbol><symbol id=\"hi2-star\" viewBox=\"0 0 24 24\">\n  <path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z\" />\n</symbol><symbol id=\"hi2-sun\" viewBox=\"0 0 24 24\">\n  <circle cx=\"12\" cy=\"12\" r=\"4\" />\n  <path d=\"M12 2v2\" />\n  <path d=\"M12 20v2\" />\n  <path d=\"m4.93 4.93 1.41 1.41\" />\n  <path d=\"m17.66 17.66 1.41 1.41\" />\n  <path d=\"M2 12h2\" />\n  <path d=\"M20 12h2\" />\n  <path d=\"m6.34 17.66-1.41 1.41\" />\n  <path d=\"m19.07 4.93-1.41 1.41\" />\n</symbol><symbol id=\"hi2-swatch-book\" viewBox=\"0 0 24 24\">\n  <path d=\"M11 17a4 4 0 0 1-8 0V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2Z\" />\n  <path d=\"M16.7 13H19a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H7\" />\n  <path d=\"M 7 17h.01\" />\n  <path d=\"m11 8 2.3-2.3a2.4 2.4 0 0 1 3.404.004L18.6 7.6a2.4 2.4 0 0 1 .026 3.434L9.9 19.8\" />\n</symbol><symbol id=\"hi2-text-cursor-input\" viewBox=\"0 0 24 24\">\n  <path d=\"M5 4h1a3 3 0 0 1 3 3 3 3 0 0 1 3-3h1\" />\n  <path d=\"M13 20h-1a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5\" />\n  <path d=\"M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1\" />\n  <path d=\"M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7\" />\n  <path d=\"M9 7v10\" />\n</symbol><symbol id=\"hi2-text\" viewBox=\"0 0 24 24\">\n  <path d=\"M17 6.1H3\" />\n  <path d=\"M21 12.1H3\" />\n  <path d=\"M15.1 18H3\" />\n</symbol><symbol id=\"hi2-trash-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M3 6h18\" />\n  <path d=\"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6\" />\n  <path d=\"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2\" />\n  <line x1=\"10\" x2=\"10\" y1=\"11\" y2=\"17\" />\n  <line x1=\"14\" x2=\"14\" y1=\"11\" y2=\"17\" />\n</symbol><symbol id=\"hi2-triangle-alert\" viewBox=\"0 0 24 24\">\n  <path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\" />\n  <path d=\"M12 9v4\" />\n  <path d=\"M12 17h.01\" />\n</symbol><symbol id=\"hi2-type\" viewBox=\"0 0 24 24\">\n  <polyline points=\"4 7 4 4 20 4 20 7\" />\n  <line x1=\"9\" x2=\"15\" y1=\"20\" y2=\"20\" />\n  <line x1=\"12\" x2=\"12\" y1=\"4\" y2=\"20\" />\n</symbol><symbol id=\"hi2-upload\" viewBox=\"0 0 24 24\">\n  <path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />\n  <polyline points=\"17 8 12 3 7 8\" />\n  <line x1=\"12\" x2=\"12\" y1=\"3\" y2=\"15\" />\n</symbol><symbol id=\"hi2-view\" viewBox=\"0 0 24 24\">\n  <path d=\"M21 17v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2\" />\n  <path d=\"M21 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2\" />\n  <circle cx=\"12\" cy=\"12\" r=\"1\" />\n  <path d=\"M18.944 12.33a1 1 0 0 0 0-.66 7.5 7.5 0 0 0-13.888 0 1 1 0 0 0 0 .66 7.5 7.5 0 0 0 13.888 0\" />\n</symbol><symbol id=\"hi2-volume-1\" viewBox=\"0 0 24 24\">\n  <path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\" />\n  <path d=\"M16 9a5 5 0 0 1 0 6\" />\n</symbol><symbol id=\"hi2-volume-2\" viewBox=\"0 0 24 24\">\n  <path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\" />\n  <path d=\"M16 9a5 5 0 0 1 0 6\" />\n  <path d=\"M19.364 18.364a9 9 0 0 0 0-12.728\" />\n</symbol><symbol id=\"hi2-volume-x\" viewBox=\"0 0 24 24\">\n  <path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\" />\n  <line x1=\"22\" x2=\"16\" y1=\"9\" y2=\"15\" />\n  <line x1=\"16\" x2=\"22\" y1=\"9\" y2=\"15\" />\n</symbol><symbol id=\"hi2-x\" viewBox=\"0 0 24 24\">\n  <path d=\"M18 6 6 18\" />\n  <path d=\"m6 6 12 12\" />\n</symbol><symbol id=\"hi2-zoom-in\" viewBox=\"0 0 24 24\">\n  <circle cx=\"11\" cy=\"11\" r=\"8\" />\n  <line x1=\"21\" x2=\"16.65\" y1=\"21\" y2=\"16.65\" />\n  <line x1=\"11\" x2=\"11\" y1=\"8\" y2=\"14\" />\n  <line x1=\"8\" x2=\"14\" y1=\"11\" y2=\"11\" />\n</symbol><symbol id=\"hi2-zoom-out\" viewBox=\"0 0 24 24\">\n  <circle cx=\"11\" cy=\"11\" r=\"8\" />\n  <line x1=\"21\" x2=\"16.65\" y1=\"21\" y2=\"16.65\" />\n  <line x1=\"8\" x2=\"14\" y1=\"11\" y2=\"11\" />\n</symbol>";
  const svg = (name) =>
    `<svg class="hi2-ico fill-${name}" aria-hidden="true" viewBox="0 0 24 24"><use href="#hi2-${name}"/></svg>`;
  const query = (scope, s) => [...scope.querySelectorAll(s)];
  function range(input) {
    const min = +input.min || 0,
      max = input.max === '' ? 100 : +input.max;
    input.style.setProperty('--pct', (max > min ? (100 * (input.valueAsNumber - min)) / (max - min) : 0) + '%');
    if (input.id) {
      const o = document.getElementById(input.id + '-out');
      if (o) o.textContent = input.value + (o.dataset.unit || '');
    }
  }
  function current(group) {
    const b = group.querySelector('[aria-current=true]');
    if (!b) return;
    group.style.setProperty('--current-x', b.offsetLeft + 'px');
    group.style.setProperty('--current-w', b.offsetWidth + 'px');
  }
  function choose(group, b) {
    const nav = group.classList.contains('hi2-current');
    const items = query(group, ':scope>button');
    if (!nav) {
      // The Apple specimen has one moving selection. Keep HI2's independent key faces.
      group.style.setProperty('--ios-count', items.length);
      group.style.setProperty('--ios-index', items.indexOf(b));
    }
    for (const item of items) {
      item.setAttribute(nav ? 'aria-current' : 'aria-checked', String(item === b));
      if (!nav) item.setAttribute('role', 'radio');
      item.tabIndex = item === b ? 0 : -1;
    }
    if (nav) current(group);
  }
  function init(scope = document) {
    // Wrap captions only once, including controls inserted after a route change.
    if (!document.getElementById('hi2-icons')) {
      document.body.insertAdjacentHTML(
        'afterbegin',
        `<svg width="0" height="0" style="position:absolute" id="hi2-icons" aria-hidden="true"><defs>
         <filter id="hi2-tint-filter" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">
           <feFlood flood-color="var(--hi2-strong)" flood-opacity=".68" result="dye"/>
           <feBlend in="SourceGraphic" in2="dye" mode="multiply"/>
         </filter>${svgSymbols}</defs></svg>`,
      );
    }
    for (const el of query(scope, '[data-hi2-icon]')) {
      if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', svg(el.dataset.hi2Icon));
    }
    // Keep native buttons and radio children in place. Only the caption
    // travels with a wide face; resizing the host would move its hit area.
    for (const el of query(scope, '.hi2-button,.hi2-segments > button,.hi2-key.readout')) {
      if (el.querySelector(':scope > .hi2-face-label')) continue;
      const label = document.createElement('span');
      label.className = 'hi2-face-label';
      label.append(...[...el.childNodes].filter(n => !n.classList?.contains('hi2-key-face')));
      el.append(label);
    }
    // The component pair works on its own. The editor and catalogue own
    // their preset controls and opt out of the automatic initial preset.
    const root = document.documentElement;
    if (!root.hasAttribute('data-hi2-appearance') && !root.hasAttribute('data-hi2-managed')) {
      HI2Appearance.apply(root.dataset.mode === 'apple' ? 'apple' : 'homura');
    }
    if (root.hasAttribute('data-hi2-appearance')) HI2Appearance.sync(scope);
    HI2Media.init(scope);
    query(scope, 'input.hi2-slider').forEach(range);
    for (const group of query(scope, '.hi2-segments,.hi2-current')) {
      if (group.classList.contains('hi2-segments')) group.setAttribute('role', 'radiogroup');
      const b =
        group.querySelector('[aria-checked=true],[aria-current=true]') ||
        group.querySelector('button:not(:disabled)');
      if (b) choose(group, b);
    }
  }
  function label(button, text) {
    const content = button.querySelector(':scope > .hi2-face-label') || button;
    content.textContent = text;
  }
  let pop = null,
    opener = null;
  function hide(restore = false) {
    if (!pop) return;
    pop.remove();
    opener?.setAttribute('aria-expanded', 'false');
    if (restore && opener?.isConnected) opener.focus({ preventScroll: true });
    pop = null;
    opener = null;
  }
  function menu(trigger, items, select) {
    if (pop && opener === trigger) {
      hide(true);
      return;
    }
    hide();
    opener = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div');
    pop.className = 'hi2-popup hi2-sample';
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', trigger.getAttribute('aria-label') || trigger.innerText || '菜单');
    const hasLead = items.some((item) => item && (item.checked || item.icon));
    items.forEach((item) => {
      if (!item) {
        const hr = document.createElement('hr');
        hr.className = 'hi2-rule';
        pop.append(hr);
        return;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', item.checked === undefined ? 'menuitem' : item.radio ? 'menuitemradio' : 'menuitemcheckbox');
      if (item.destructive) b.classList.add('destructive');
      if (item.checked !== undefined) b.setAttribute('aria-checked', String(item.checked));
      b.disabled = !!item.disabled;
      if (item.checked || item.icon) b.innerHTML = svg(item.checked ? 'check' : item.icon);
      else if (hasLead) b.innerHTML = '<span class="hi2-menu-slot" aria-hidden="true"></span>';
      b.append(document.createTextNode(item.label));
      b.onclick = () => {
        hide(true);
        select(item.value);
      };
      pop.append(b);
    });
    const holder = trigger.closest('dialog, [data-hi2-menu-host]') || document.body;
    holder.append(pop);
    positionMenu();
    pop.querySelector('button:enabled')?.focus({ preventScroll: true });
  }
  function positionMenu() {
    if (!pop || !opener) return;
    const anchor = opener.getBoundingClientRect(),
      p = { width: pop.offsetWidth, height: pop.offsetHeight };
    const right = opener.dataset.align === 'end';
    const start = right ? anchor.right - p.width : anchor.left;
    const x = Math.max(10, Math.min(innerWidth - p.width - 10, start));
    const below = anchor.bottom + 8 + p.height <= innerHeight - 8;
    pop.style.left = x + 'px';
    pop.style.top = Math.max(8, below ? anchor.bottom + 8 : anchor.top - p.height - 8) + 'px';
    pop.style.transformOrigin = (below ? 'top' : 'bottom') + (right ? ' right' : ' left');
  }
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (pop && !pop.contains(event.target) && !opener.contains(event.target)
          && !event.target.closest('[data-hi2-keep-menu]')) hide();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (pop) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          hide(true);
          return;
        }
        if (e.key === 'Tab' && pop.contains(e.target)) {
          hide(true);
          return;
        }
      }
      const b = e.target.closest('button');
      if (!b) return;
      const group = b.closest('.hi2-segments,.hi2-current,.hi2-popup');
      if (!group || !['Home', 'End', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const choices = query(group, ':scope>button:enabled');
      let i = choices.indexOf(b);
      i =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? choices.length - 1
            : (i + (/Left|Up/.test(e.key) ? -1 : 1) + choices.length) % choices.length;
      choices[i].focus();
      if (group !== pop) choices[i].click();
    },
    true,
  );
  document.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    const group = button.closest('.hi2-segments,.hi2-current');
    if (group) choose(group, button);
    if (button.hasAttribute('data-hi2-toggle')) {
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    }
    if (button.hasAttribute('data-hi2-menu')) {
      const items = button.dataset.hi2Menu.split('|').map((value) => ({ label: value, value }));
      menu(button, items, (value) => {
        const output = button.parentElement.querySelector('output');
        if (output) output.textContent = value;
        button.dispatchEvent(new CustomEvent('hi2:pick', { bubbles: true, detail: value }));
      });
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.matches('input.hi2-slider')) range(e.target);
  });
  function resize() {
    hide();
    query(document, '.hi2-current').forEach(current);
  }
  window.addEventListener('resize', resize);
  document.addEventListener(
    'scroll',
    (e) => {
      if (!pop || pop.contains(e.target) || e.target.closest?.('[data-hi2-keep-menu]')) return;
      // Comparison pages can track an open menu while the control strip changes height.
      if (opener?.closest('[data-hi2-menu-follow]')) {
        const anchor = opener.getBoundingClientRect();
        if (anchor.bottom > 0 && anchor.top < innerHeight) {
          positionMenu();
          return;
        }
      }
      hide();
    },
    true,
  );
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', () => init(), { once: true });
  else init();
  document.fonts?.ready.then(resize);
  return {
    init,
    label,
    appearance: HI2Appearance,
    keyBank: KeyBank,
    media: HI2Media,
    buttons: ButtonPalette,
    glass: HI2Glass,
    svg,
    menu,
    hide,
    range,
    choose,
    current,
    positionMenu,
    get popup() {
      return pop;
    },
  };
})();
window.HI2UI = HI2UI;

;
// HI2 physical key travel and bottom-out confirmation controller.
// Self-initializing delegated behavior for plain-surface and enabled HI2 media
// .hi2-key and .hi2-button controls.
const HI2Press = (() => {
  'use strict';

  const DEFAULT_TRAVEL_MS = 90;
  const MIN_CONFIRM_MS = 65;
  const MIN_RETURN_MS = 110;
  const MAX_RETURN_MS = 420;
  const CONTROL_SELECTOR = '.hi2-key, .hi2-button';
  const EXCLUDED_SELF = ':disabled, [disabled], [aria-disabled="true"], [data-disabled], .quiet, .hi2-text';
  const EXCLUDED_ANCESTOR =
    '[data-hi2-ignore], [data-mode="apple"], .hi2-segments, [data-white-variant]';

  const doc = document.documentElement;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
  const active = new Map();

  doc.setAttribute('data-hi2-press-ready', '');

  function isPressEnabled() {
    return doc.hasAttribute('data-press') && doc.getAttribute('data-mode') !== 'apple';
  }

  function isReducedMotion(el) {
    return !!(reducedMotion?.matches || el.closest('[data-hi2-motion="off"]'));
  }

  function isMediaControl(el) {
    const surface = el.closest('[data-hi2-surface]');
    if (!surface || surface.getAttribute('data-hi2-surface') !== 'media') return false;
    if (surface.getAttribute('data-mode') !== 'homura') return false;
    if (surface.getAttribute('data-hi2-press') === 'off' || el.closest('[data-hi2-press="off"]')) return false;
    const controls = el.closest('[data-hi2-controls]');
    if (!controls || !surface.contains(controls)) return false;
    return controls.classList.contains('optics') || controls.classList.contains('fallback');
  }

  function isEligible(el) {
    if (!isPressEnabled() || !(el instanceof Element)) return false;
    if (!el.matches(CONTROL_SELECTOR) || el.disabled || el.matches(EXCLUDED_SELF)) return false;
    if (!el.closest('.hi2') || el.closest(EXCLUDED_ANCESTOR)) return false;
    const surface = el.closest('[data-hi2-surface]');
    const controls = el.closest('[data-hi2-controls]');
    if (surface && surface.getAttribute('data-hi2-surface') === 'media') {
      if (!isMediaControl(el)) return false;
    } else if (controls) {
      return false;
    }
    if (el.classList.contains('hi2-key')) {
      const keys = el.closest('[data-hi2-keys]');
      if (keys && keys.getAttribute('data-hi2-keys') === 'off') return false;
    }
    return true;
  }

  function isLatched(el) {
    return (
      el.getAttribute('aria-pressed') === 'true' ||
      el.getAttribute('aria-checked') === 'true' ||
      el.hasAttribute('data-sunk')
    );
  }

  function getTravelMs(el) {
    const raw = Number(el.dataset.pressMs);
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TRAVEL_MS;
  }

  function pointInside(el, x, y) {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function setStroke(el, value) {
    const clamped = value <= 0 ? 0 : value >= 1 ? 1 : value;
    el.style.setProperty('--hi2-stroke', clamped.toFixed(4));
    return clamped;
  }

  function stopTimers(state) {
    if (state.raf) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = 0;
    }
  }

  function notify(state, phase = state.phase, stroke = state.stroke) {
    if (!state.notify || !state.el.isConnected) return;
    state.el.dispatchEvent(
      new CustomEvent('hi2:key-stroke', {
        bubbles: true,
        detail: { phase, stroke, latched: state.wasLatched },
      }),
    );
  }

  function cleanup(state) {
    stopTimers(state);
    active.delete(state.el);
    state.el.removeAttribute('data-key-phase');
    state.el.removeAttribute('data-hi2-press-latch');
    state.el.style.removeProperty('--hi2-stroke');
    notify(state, null, 0);
  }

  function startReturn(state) {
    stopTimers(state);
    state.el.removeAttribute('data-hi2-press-latch');
    if (!state.el.isConnected || isReducedMotion(state.el) || state.stroke <= 0.001 || isLatched(state.el)) {
      cleanup(state);
      return;
    }
    state.phase = 'return';
    state.startStroke = state.stroke;
    state.startAt = performance.now();
    const duration = Math.max(24, state.returnMs * state.startStroke);
    state.el.setAttribute('data-key-phase', 'return');
    notify(state);

    const step = (now) => {
      if (active.get(state.el) !== state) return;
      if (!state.el.isConnected) return cleanup(state);
      const t = Math.max(0, Math.min(1, (now - state.startAt) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      state.stroke = setStroke(state.el, state.startStroke * (1 - eased));
      if (t >= 1) {
        cleanup(state);
        return;
      }
      notify(state);
      state.raf = requestAnimationFrame(step);
    };
    state.raf = requestAnimationFrame(step);
  }

  function finishBottom(state) {
    if (active.get(state.el) !== state) return;
    state.timer = 0;
    if (!state.el.isConnected) {
      cleanup(state);
      return;
    }
    state.el.removeAttribute('data-hi2-press-latch');
    // If an unlatched toggle latched on click, settle directly into its latched static state.
    if (!state.cancelled && !state.wasLatched && isLatched(state.el)) {
      cleanup(state);
      return;
    }
    startReturn(state);
  }

  function enterBottom(state) {
    stopTimers(state);
    if (active.get(state.el) !== state || !state.el.isConnected) {
      cleanup(state);
      return;
    }
    state.phase = 'bottom';
    state.stroke = setStroke(state.el, 1);
    state.bottomAt = performance.now();
    state.el.setAttribute('data-key-phase', 'bottom');
    notify(state);

    if (!state.bottomFired) {
      state.bottomFired = true;
      state.el.dispatchEvent(
        new CustomEvent('hi2:key-bottom', {
          bubbles: true,
          detail: { phase: 'bottom', latched: state.wasLatched, duration: state.travelMs },
        }),
      );
    }

    if (state.released) {
      if (state.cancelled) {
        startReturn(state);
      } else {
        state.timer = setTimeout(() => finishBottom(state), MIN_CONFIRM_MS);
      }
    }
  }

  function startPress(el, { pointerId = null, key = null }) {
    const prev = active.get(el);
    let initialStroke = 0;
    if (prev) {
      if (prev.phase === 'return') initialStroke = prev.stroke;
      stopTimers(prev);
    }

    const travelMs = getTravelMs(el);
    const returnMs = Math.min(MAX_RETURN_MS, Math.max(MIN_RETURN_MS, Math.round(travelMs * 0.65)));
    const wasLatched = isLatched(el);
    const state = {
      el,
      phase: 'travel',
      stroke: initialStroke,
      travelMs,
      returnMs,
      wasLatched,
      released: false,
      cancelled: false,
      bottomAt: 0,
      bottomFired: false,
      startAt: performance.now(),
      startStroke: initialStroke,
      pointerId,
      key,
      notify: !!el.closest('[data-hi2-controls]'),
      raf: 0,
      timer: 0,
    };
    active.set(el, state);
    el.setAttribute('data-hi2-press-latch', wasLatched ? 'on' : 'off');

    if (isReducedMotion(el)) {
      enterBottom(state);
      return;
    }

    el.setAttribute('data-key-phase', 'travel');
    state.stroke = setStroke(el, initialStroke);
    notify(state);
    const duration = Math.max(16, travelMs * (1 - initialStroke));

    const step = (now) => {
      if (active.get(el) !== state) return;
      if (!el.isConnected) return cleanup(state);
      const t = Math.max(0, Math.min(1, (now - state.startAt) / duration));
      state.stroke = setStroke(el, state.startStroke + (1 - state.startStroke) * t);
      if (t >= 1) {
        enterBottom(state);
        return;
      }
      notify(state);
      state.raf = requestAnimationFrame(step);
    };
    state.raf = requestAnimationFrame(step);
  }

  function releasePress(state, cancelled) {
    if (!state || state.released) return;
    state.released = true;
    state.cancelled = !!cancelled;

    if (state.cancelled) {
      startReturn(state);
      return;
    }

    if (state.phase === 'travel') {
      // Fast tap: continue travel to bottom-out and hold for MIN_CONFIRM_MS.
      return;
    }

    if (state.phase === 'bottom') {
      const wait = Math.max(0, MIN_CONFIRM_MS - (performance.now() - state.bottomAt));
      if (wait > 0) {
        state.timer = setTimeout(() => finishBottom(state), wait);
      } else {
        // Defer one frame so synchronous click handlers finish updating aria-pressed/aria-checked.
        state.raf = requestAnimationFrame(() => finishBottom(state));
      }
    }
  }

  function clearAll() {
    for (const state of [...active.values()]) cleanup(state);
  }

  function cancelAll() {
    for (const state of [...active.values()]) {
      if (!state.released) releasePress(state, true);
    }
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target instanceof Element ? e.target.closest(CONTROL_SELECTOR) : null;
    if (!isEligible(el)) return;
    startPress(el, { pointerId: e.pointerId });
  });

  window.addEventListener('pointermove', (e) => {
    if (!active.size) return;
    for (const state of active.values()) {
      if (state.pointerId === e.pointerId && !state.released) {
        if (!pointInside(state.el, e.clientX, e.clientY)) releasePress(state, true);
      }
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!active.size) return;
    for (const state of active.values()) {
      if (state.pointerId === e.pointerId && !state.released) {
        releasePress(state, !pointInside(state.el, e.clientX, e.clientY));
      }
    }
  });

  window.addEventListener('pointercancel', (e) => {
    if (!active.size) return;
    for (const state of active.values()) {
      if (state.pointerId === e.pointerId && !state.released) releasePress(state, true);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== ' ' && e.key !== 'Enter') return;
    const el = e.target instanceof Element ? e.target.closest(CONTROL_SELECTOR) : null;
    if (!isEligible(el)) return;
    startPress(el, { key: e.key });
  });

  document.addEventListener('keyup', (e) => {
    if (!active.size) return;
    for (const state of active.values()) {
      if (state.key && state.key === e.key && !state.released) releasePress(state, false);
    }
  });

  document.addEventListener(
    'blur',
    (e) => {
      const state = active.get(e.target);
      if (state && state.key && !state.released) releasePress(state, true);
    },
    true,
  );

  window.addEventListener('blur', cancelAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAll();
  });

  function syncPressState() {
    if (!isPressEnabled()) {
      clearAll();
      return;
    }
    for (const state of [...active.values()]) {
      if (!isEligible(state.el)) cleanup(state);
    }
  }

  document.addEventListener('hi2:press-sync', syncPressState);
  new MutationObserver(syncPressState).observe(doc, {
    attributes: true,
    attributeFilter: ['data-press', 'data-mode'],
  });

  return { isEligible };
})();

})();