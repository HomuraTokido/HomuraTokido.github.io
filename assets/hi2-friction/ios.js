// Adapter around the v0 DynamicFrameLayout embedded liquid-glass shader.
// Source basis: https://v0.app/shuding/chat/dynamicframelayout-1VUCCecq7Uy
(function () {
  'use strict';

  const instances = new WeakMap();

  function smoothStep(a, b, t) {
    t = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function length(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function roundedRectSDF(x, y, width, height, radius) {
    const qx = Math.abs(x) - width + radius;
    const qy = Math.abs(y) - height + radius;
    return Math.min(Math.max(qx, qy), 0) + length(Math.max(qx, 0), Math.max(qy, 0)) - radius;
  }

  function texture(x, y) {
    return { type: 't', x, y };
  }

  function generateId() {
    return 'liquid-glass-' + Math.random().toString(36).slice(2, 11);
  }

  class Shader {
    constructor(element, options = {}) {
      this.element = element;
      this.width = options.width || 100;
      this.height = options.height || 100;
      this.fragment = options.fragment || ((uv) => texture(uv.x, uv.y));
      this.scaleMultiplier = options.scaleMultiplier || 0.5;
      this.canvasDPI = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
      this.id = generateId();
      this.createFilter();
      this.updateShader();
      this.applyToElement();
    }

    createFilter() {
      this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      this.svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      this.svg.setAttribute('width', '0');
      this.svg.setAttribute('height', '0');
      this.svg.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        z-index: 9998;
      `;

      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
      filter.setAttribute('id', `${this.id}_filter`);
      filter.setAttribute('filterUnits', 'userSpaceOnUse');
      filter.setAttribute('colorInterpolationFilters', 'sRGB');
      filter.setAttribute('x', '0');
      filter.setAttribute('y', '0');
      filter.setAttribute('width', this.width.toString());
      filter.setAttribute('height', this.height.toString());

      this.feImage = document.createElementNS('http://www.w3.org/2000/svg', 'feImage');
      this.feImage.setAttribute('id', `${this.id}_map`);
      this.feImage.setAttribute('width', this.width.toString());
      this.feImage.setAttribute('height', this.height.toString());

      this.feDisplacementMap = document.createElementNS('http://www.w3.org/2000/svg', 'feDisplacementMap');
      this.feDisplacementMap.setAttribute('in', 'SourceGraphic');
      this.feDisplacementMap.setAttribute('in2', `${this.id}_map`);
      this.feDisplacementMap.setAttribute('xChannelSelector', 'R');
      this.feDisplacementMap.setAttribute('yChannelSelector', 'G');

      filter.appendChild(this.feImage);
      filter.appendChild(this.feDisplacementMap);
      defs.appendChild(filter);
      this.svg.appendChild(defs);

      this.canvas = document.createElement('canvas');
      this.canvas.width = this.width * this.canvasDPI;
      this.canvas.height = this.height * this.canvasDPI;
      this.canvas.style.display = 'none';
      this.context = this.canvas.getContext('2d');
      document.body.appendChild(this.svg);
    }

    updateShader() {
      const w = this.width * this.canvasDPI;
      const h = this.height * this.canvasDPI;
      const data = new Uint8ClampedArray(w * h * 4);
      let maxScale = 0;
      const rawValues = [];

      for (let i = 0; i < data.length; i += 4) {
        const x = (i / 4) % w;
        const y = Math.floor(i / 4 / w);
        const pos = this.fragment({ x: x / w, y: y / h }, { x: 0, y: 0 });
        const dx = pos.x * w - x;
        const dy = pos.y * h - y;
        maxScale = Math.max(maxScale, Math.abs(dx), Math.abs(dy));
        rawValues.push(dx, dy);
      }

      maxScale *= this.scaleMultiplier;

      let index = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = rawValues[index++] / maxScale + 0.5;
        const g = rawValues[index++] / maxScale + 0.5;
        data[i] = r * 255;
        data[i + 1] = g * 255;
        data[i + 2] = 0;
        data[i + 3] = 255;
      }

      this.context.putImageData(new ImageData(data, w, h), 0, 0);
      this.feImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', this.canvas.toDataURL());
      this.feDisplacementMap.setAttribute('scale', (maxScale / this.canvasDPI).toString());
    }

    applyToElement() {
      const backdrop = `url(#${this.id}_filter) blur(0.18px) brightness(1.22) saturate(0.96) contrast(0.94)`;
      this.element.style.setProperty('overflow', 'hidden', 'important');
      this.element.style.setProperty('border', '0', 'important');
      this.element.style.setProperty('border-radius', '150px', 'important');
      this.element.style.setProperty('background', 'transparent', 'important');
      this.element.style.setProperty(
        'box-shadow',
        [
          '0 4px 8px rgba(0, 0, 0, 0.25)',
          '0 -10px 25px inset rgba(0, 0, 0, 0.15)',
          '0 -1px 4px 1px inset rgba(255, 255, 255, 0.74)'
        ].join(', '),
        'important'
      );
      this.element.style.setProperty('backdrop-filter', backdrop, 'important');
      this.element.style.setProperty('-webkit-backdrop-filter', backdrop, 'important');
    }

    destroy() {
      this.svg.remove();
      this.canvas.remove();
    }
  }

  function defaultFragment(uv) {
    const ix = uv.x - 0.5;
    const iy = uv.y - 0.5;
    const distanceToEdge = roundedRectSDF(ix, iy, 0.3, 0.2, 0.6);
    const displacement = smoothStep(0.8, 0, distanceToEdge - 0.15);
    const scaled = smoothStep(0, 1, displacement);
    return texture(ix * scaled + 0.5, iy * scaled + 0.5);
  }

  function prepareElement(element) {
    element.querySelectorAll(':scope > [data-shuding-liquid-glass-surface]').forEach((surface) => surface.remove());
    element.style.setProperty('position', 'absolute', 'important');
  }

  function install(element, options = {}) {
    if (!element) return null;
    // offsetWidth/offsetHeight: layout size, immune to any transform scale
    // on an ancestor (getBoundingClientRect would return the scaled rect
    // and misalign the displacement filter region).
    const width = Math.max(1, element.offsetWidth || Math.round(element.getBoundingClientRect().width));
    const height = Math.max(1, element.offsetHeight || Math.round(element.getBoundingClientRect().height));
    prepareElement(element);
    const existing = instances.get(element);
    if (existing && existing.width === width && existing.height === height && existing.svg.isConnected) {
      existing.applyToElement();
      return existing;
    }
    if (existing) existing.destroy();
    const shader = new Shader(element, {
      width,
      height,
      fragment: options.fragment || defaultFragment,
      scaleMultiplier: options.scaleMultiplier
    });
    instances.set(element, shader);
    return shader;
  }

  window.ShudingLiquidGlass = {
    install,
    smoothStep,
    roundedRectSDF,
    texture,
    defaultFragment
  };
})();

;
// Shared by the photo editor and the material lab. Only the dedicated
// backdrop refracts. Keep the symbols and hit targets in the foreground.
const IOSGlass = (() => {
  function mount(surface) {
    surface.classList.add('ios-lens');
    if (
      !CSS.supports('backdrop-filter', 'url(#lens)') ||
      !/Chrom(e|ium)/.test(navigator.userAgent) ||
      matchMedia('(prefers-reduced-transparency: reduce)').matches
    )
      return null;
    const w = surface.offsetWidth,
      h = surface.offsetHeight;
    if (!w || !h) return null;
    const radius = h / 2,
      flat = Math.max(0, (w - h) / 2);
    // Bend along the normal of the capsule, leaving the center optically flat.
    const shader = ShudingLiquidGlass.install(surface, {
      scaleMultiplier: 2,
      fragment({ x, y }) {
        const u = (x - 0.5) * w,
          v = (y - 0.5) * h;
        const dx = u - Math.min(flat, Math.max(-flat, u));
        const d = Math.hypot(dx, v);
        const edge = Math.max(0, Math.min(1, (d / radius - 0.38) / 0.62));
        const shift = (0.57 * radius * edge ** 2) / Math.max(d, 1);
        return { x: x - (shift * dx) / w, y: y - (shift * v) / h };
      },
    });
    // The archived adapter also supplies a whole preset. Reuse just its map.
    for (const k of ['background', 'box-shadow', 'backdrop-filter', '-webkit-backdrop-filter'])
      surface.style.removeProperty(k);
    surface.style.removeProperty('border-radius');
    surface.style.setProperty('--ios-bend', 'url(#' + shader.id + '_filter)');
    return shader;
  }

  // Measure the area under the bar only when the image or its position changes.
  function photo(canvas, tray) {
    const lens = tray.querySelector('.ios-lens');
    const swatch = document.createElement('canvas');
    swatch.width = 24;
    swatch.height = 5;
    const ctx = swatch.getContext('2d', { willReadFrequently: true });
    let filter;
    function dispose() {
      filter?.destroy();
      filter = undefined;
      lens.style.removeProperty('--ios-bend');
    }
    function update(enabled, transparent) {
      if (!enabled || !transparent) {
        if (filter !== undefined) dispose();
        delete tray.dataset.iosDark;
        return;
      }
      // On a comparison deep link the shell can still be laying out HI2.
      if (!lens.offsetWidth) return;
      if (filter === undefined) filter = mount(lens);
      const sx = canvas.width / canvas.clientWidth,
        sy = canvas.height / canvas.clientHeight;
      const w = lens.offsetWidth * sx,
        h = lens.offsetHeight * sy;
      ctx.drawImage(
        canvas,
        tray.offsetLeft * sx - w / 2,
        tray.offsetTop * sy - h / 2,
        w,
        h,
        0,
        0,
        swatch.width,
        swatch.height,
      );
      const { data } = ctx.getImageData(0, 0, swatch.width, swatch.height);
      let sum = 0,
        squares = 0;
      for (let i = 0; i < data.length; i += 4) {
        const l = (0.213 * data[i] + 0.715 * data[i + 1] + 0.072 * data[i + 2]) / 255;
        sum += l;
        squares += l * l;
      }
      const avg = sum / (data.length / 4);
      tray.dataset.iosDark = String(avg < (tray.dataset.iosDark === 'true' ? 0.5 : 0.45));
      const contrast = Math.sqrt(Math.max(0, squares / (data.length / 4) - avg * avg));
      tray.style.setProperty('--ios-detail', Math.min(1, 4 * contrast).toFixed(2));
    }
    return { update, dispose };
  }
  // The Appearance walkthrough opens on the middle stop. This is a
  // position on the demo's slider, not an opacity published by Apple.
  return { mount, photo, defaultTint: 50 };
})();

;
window.IOSGlass = IOSGlass;