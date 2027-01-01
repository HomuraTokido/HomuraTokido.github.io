(() => {
  'use strict';

  const SNIPPETS = {
    buttons: `<div class="hi2-row">
  <button type="button" class="hi2-button primary" data-hi2-icon="plus">新建</button>
  <button type="button" class="hi2-button" data-hi2-icon="star" data-hi2-toggle aria-pressed="false">收藏</button>
  <button type="button" class="hi2-button destructive" data-hi2-icon="trash-2">删除</button>
  <button type="button" class="hi2-text quiet">取消</button>
</div>

<div class="hi2-bank" role="group" aria-label="缩放">
  <button type="button" class="hi2-key" data-hi2-icon="minus" aria-label="缩小"></button>
  <button type="button" class="hi2-key readout" aria-label="还原缩放">100%</button>
  <button type="button" class="hi2-key" data-hi2-icon="plus" aria-label="放大"></button>
</div>`,

    levers: `<div class="hi2-segments" role="radiogroup" aria-label="排版密度">
  <button type="button">紧凑</button>
  <button type="button" aria-checked="true">标准</button>
  <button type="button">宽松</button>
</div>

<div class="hi2-settings">
  <label class="hi2-setting">
    <span>字号</span>
    <input class="hi2-slider" id="font-size" type="range" min="14" max="26" value="18">
    <output class="hi2-output" for="font-size" id="font-size-out" data-unit=" px">18 px</output>
  </label>
  <label class="hi2-setting">
    <span>自动保存</span>
    <input class="hi2-switch" type="checkbox" role="switch" checked>
  </label>
</div>`,

    selection: `<div class="hi2-row" role="group" aria-label="显示字段">
  <label class="hi2-check"><input type="checkbox" checked>标题</label>
  <label class="hi2-check"><input type="checkbox" checked>日期</label>
</div>

<div class="hi2-row" role="radiogroup" aria-label="排列方式">
  <label class="hi2-check"><input type="radio" name="sort" checked>最近更新</label>
  <label class="hi2-check"><input type="radio" name="sort">按名称</label>
</div>

<label class="hi2-field">
  <span>导出格式</span>
  <select class="hi2-input">
    <option>PNG</option>
    <option>JPEG</option>
    <option>WebP</option>
  </select>
</label>

<div class="hi2-current" role="group" aria-label="分类">
  <button type="button" aria-current="true">全部</button>
  <button type="button" aria-current="false">控件</button>
  <button type="button" aria-current="false">排版</button>
</div>`,

    inputs: `<label class="hi2-field inline">
  <span>文稿名称</span>
  <input class="hi2-input" type="text" value="晚间阅读笔记" maxlength="32">
</label>

<label class="hi2-field">
  <span>摘要备注</span>
  <textarea class="hi2-input" rows="2" placeholder="可选"></textarea>
</label>

<label class="hi2-search" data-hi2-icon="search">
  <input class="hi2-input" type="search" placeholder="搜索" aria-label="搜索">
</label>`,

    overlays: `<!-- 弹出菜单：使用 HI2UI.menu(trigger, items, onSelect) 或声明式 data-hi2-menu -->
<button type="button" class="hi2-button" data-hi2-menu="按编辑时间|按名称|按大小" aria-haspopup="menu">
  排序方式
</button>

<button type="button" class="hi2-button" id="show-rename">重命名</button>
<dialog class="hi2-dialog" id="rename-dialog" aria-label="重命名">
  <form method="dialog">
    <div class="hi2-dialog-head">
      <h3 class="hi2-heading">重命名</h3>
      <button type="button" class="hi2-key small" data-hi2-icon="x" data-dismiss aria-label="关闭"></button>
    </div>
    <div class="hi2-dialog-body">
      <label class="hi2-field">
        <span>新名称</span>
        <input class="hi2-input" type="text" required>
      </label>
    </div>
    <div class="hi2-dialog-foot">
      <button type="button" class="hi2-text quiet" data-dismiss>取消</button>
      <button type="submit" class="hi2-button primary" data-hi2-icon="check">确定</button>
    </div>
  </form>
</dialog>
<script>
  const rename = document.getElementById('rename-dialog');
  document.getElementById('show-rename').onclick = () => rename.showModal();
  for (const button of rename.querySelectorAll('[data-dismiss]')) {
    button.onclick = () => rename.close('cancel');
  }
</script>`,

    install: `<!doctype html>
<html lang="zh-Hans" data-theme="white-default">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="./hi2.css">
  <script src="./hi2.js" defer></script>
</head>
<body class="hi2">
  <button type="button" class="hi2-button primary" data-hi2-icon="plus">新建</button>
  <!-- 可选：在脚本中通过 HI2UI.appearance.apply('homura' | 'apple' | [...]) 切换外观 -->
</body>
</html>`,
  };

  const SEARCH_ITEMS = [
    { cls: '.hi2-button.primary', desc: '主要实体操作键，按压触底确认' },
    { cls: '.hi2-bank > .hi2-key', desc: '连排图标方键组，相邻保留细缝' },
    { cls: '.hi2-segments', desc: '分段拨头，支持点击与横向拖动' },
    { cls: 'input.hi2-slider', desc: '连续滑块拨头，配 output 实时读数' },
    { cls: 'input.hi2-switch', desc: '双位开关拨头，支持点击与拖动' },
    { cls: '.hi2-check', desc: '原生复选框与单选框样式' },
    { cls: '.hi2-current', desc: '当前项指示条，支持键盘方向键' },
    { cls: '.hi2-field.inline / .hi2-search', desc: '行内输入与搜索框，支持输入底线' },
    { cls: 'HI2UI.menu() / dialog.hi2-dialog', desc: '弹出菜单与模态对话框浮层' },
  ];

  const $ = (id) => document.getElementById(id);

  function boot() {
    if (typeof window.HI2UI === 'undefined') return;
    const doc = document.documentElement;
    const skin = window.HI2UI.appearance;

    // 填充代码块内容
    for (const [key, code] of Object.entries(SNIPPETS)) {
      const target = $('snippet-' + key);
      if (target) target.textContent = code;
    }

    // 补全顶栏与展开按钮中的图标（因为 data-hi2-ignore 只排除拨头/键帽，HI2UI.init 会注入 SVG）
    window.HI2UI.init(document);

    const picture = $('strip-art');
    const mediaControls = document.querySelector('#media-strip [data-hi2-controls]');
    const lightbox = $('image-view');
    function drawPicture() {
      picture.style.transform = 'scale(' + (zoom / 100) + ')';
      picture.style.filter = toneMoon.getAttribute('aria-pressed') === 'true' ? 'brightness(.48)' : 'none';
      window.HI2UI.media.redraw(mediaControls);
    }

    // 原位外观对照与 14 项原型开关
    const layerInputs = [...document.querySelectorAll('#layers-grid input[type="checkbox"]')];
    const btnHomura = $('preset-homura');
    const btnApple = $('preset-apple');
    const btnLight = $('theme-light');
    const btnDark = $('theme-dark');
    const statusLabel = $('appearance-status');
    const layersToggle = $('layers-toggle');
    const layersPanel = $('layers-panel');
    const panelOption = $('compare-panel');
    panelOption.addEventListener('change', () => {
      layerInputs.find(input => input.value === 'panels').checked = panelOption.checked;
      applyMode(getCheckedKeys());
    });

    function getCheckedKeys() {
      return layerInputs.filter((el) => el.checked).map((el) => el.value);
    }

    function syncAppearanceUI(activeKeys) {
      const activeSet = new Set(activeKeys);
      for (const input of layerInputs) {
        input.checked = activeSet.has(input.value);
      }
      panelOption.checked = activeSet.has('panels');
      const total = skin.keys.length;
      const count = activeKeys.length;
      const isHomura = count === total;
      const isApple = count === 0;
      btnHomura.setAttribute('aria-pressed', String(isHomura));
      btnApple.setAttribute('aria-pressed', String(isApple));
      statusLabel.textContent = isHomura
        ? `HI2 · ${total}/${total}`
        : isApple
          ? `iOS 参照 · 0/${total}`
          : `逐项 · ${count}/${total}`;
    }

    function applyMode(mode) {
      const active = skin.apply(mode);
      syncAppearanceUI(active);
      requestAnimationFrame(window.HI2UI.positionMenu);
      window.HI2UI.media.redraw(mediaControls);
    }

    function setTheme(theme) {
      doc.dataset.theme = theme;
      btnLight.setAttribute('aria-pressed', String(theme === 'white-default'));
      btnDark.setAttribute('aria-pressed', String(theme === 'red-black'));
      const current = getCheckedKeys();
      const mode =
        current.length === skin.keys.length
          ? 'homura'
          : current.length === 0
            ? 'apple'
            : current;
      applyMode(mode);
    }

    btnHomura.addEventListener('click', () => applyMode('homura'));
    btnApple.addEventListener('click', () => applyMode('apple'));
    btnLight.addEventListener('click', () => setTheme('white-default'));
    btnDark.addEventListener('click', () => setTheme('red-black'));

    $('layers-all').addEventListener('click', () => applyMode('homura'));
    $('layers-none').addEventListener('click', () => applyMode('apple'));

    $('layers-grid').addEventListener('change', () => {
      applyMode(getCheckedKeys());
    });

    layersToggle.addEventListener('click', () => {
      const open = layersToggle.getAttribute('aria-expanded') === 'true';
      layersToggle.setAttribute('aria-expanded', String(!open));
      layersPanel.hidden = open;
    });

    const comparison = $('layers');
    new ResizeObserver(() => {
      doc.style.setProperty('--control-height', comparison.offsetHeight + 16 + 'px');
      window.HI2UI.positionMenu();
    }).observe(comparison);
    if (location.hash === '#layers') {
      layersToggle.click();
      // The controls stay visible when following the link from the gallery.
      requestAnimationFrame(() => window.scrollTo({ top: comparison.offsetTop, behavior: 'instant' }));
    }

    // 同步初始外观状态（由 hi2.js 默认启用 homura）
    syncAppearanceUI(skin.keys.filter((k) => doc.hasAttribute('data-' + k)));

    // 01 按键与键组交互
    const buttonsStatus = $('buttons-status');
    let zoom = 100;
    const zoomReadout = $('zoom-readout');

    function setZoom(next, source) {
      zoom = Math.max(50, Math.min(200, next));
      window.HI2UI.label(zoomReadout, zoom + '%');
      drawPicture();
      for (const id of ['zoom-out', 'media-minus']) $(id).disabled = zoom <= 50;
      for (const id of ['zoom-in', 'media-plus']) $(id).disabled = zoom >= 200;
      buttonsStatus.textContent = `${source} · 当前缩放 ${zoom}%`;
    }

    $('btn-new').addEventListener('click', () => {
      buttonsStatus.textContent = '你按下了主操作「新建」。';
    });
    $('btn-plain').addEventListener('click', () => {
      buttonsStatus.textContent = $('btn-plain').getAttribute('aria-pressed') === 'true'
        ? '已移出稍后阅读。' : '已加入稍后阅读。';
    });
    $('btn-danger').addEventListener('click', () => {
      buttonsStatus.textContent = '你按下了删除键。控件库会保留所有样本。';
    });
    $('btn-text-action').addEventListener('click', () => {
      buttonsStatus.textContent = '你选择了文字操作「编辑」。';
    });
    $('btn-cancel').addEventListener('click', () => {
      buttonsStatus.textContent = '已取消当前操作。';
    });

    $('zoom-out').addEventListener('click', () => setZoom(zoom - 10, '连排键组'));
    $('zoom-in').addEventListener('click', () => setZoom(zoom + 10, '连排键组'));
    zoomReadout.addEventListener('click', () => setZoom(100, '已还原缩放'));

    const toneSun = $('tone-sun');
    const toneMoon = $('tone-moon');
    toneSun.addEventListener('click', () => {
      toneSun.setAttribute('aria-pressed', 'true');
      toneMoon.setAttribute('aria-pressed', 'false');
      drawPicture();
      buttonsStatus.textContent = '图片已切至明亮。';
    });
    toneMoon.addEventListener('click', () => {
      toneSun.setAttribute('aria-pressed', 'false');
      toneMoon.setAttribute('aria-pressed', 'true');
      drawPicture();
      buttonsStatus.textContent = '图片已切至暗调。';
    });

    $('toolbar-reset').addEventListener('click', () => setZoom(100, '工具栏复位'));
    $('toolbar-confirm').addEventListener('click', () => {
      buttonsStatus.textContent = '工具栏「确认」已执行。';
    });
    $('media-minus').addEventListener('click', () => setZoom(zoom - 10, '内容底面键'));
    $('media-plus').addEventListener('click', () => setZoom(zoom + 10, '内容底面键'));
    $('media-inspect').addEventListener('click', () => {
      const image = lightbox.querySelector('img');
      image.src = picture.src;
      image.style.filter = picture.style.filter;
      lightbox.showModal();
    });

    // 02 三种拨头联动
    const leverDensity = $('lever-density');
    const leverSize = $('lever-size');
    const leverLeading = $('lever-leading');
    const leverAutosave = $('lever-autosave');
    const leverQuote = $('lever-quote');
    const readingPreview = $('reading-preview');
    const leversStatus = $('levers-status');

    function updateLevers() {
      const activeBtn = leverDensity.querySelector('[aria-checked="true"]');
      const densityValue = activeBtn?.dataset.value || 'normal';
      const densityLabel = activeBtn?.textContent.trim() || '标准';
      const size = leverSize.value;
      const leading = Number(leverLeading.value).toFixed(2);
      const autosave = leverAutosave.checked;
      const quote = leverQuote.checked;

      readingPreview.dataset.density = densityValue;
      readingPreview.dataset.quote = quote ? 'on' : 'off';
      readingPreview.style.setProperty('--preview-size', size + 'px');
      readingPreview.style.setProperty('--preview-leading', leading);
      $('lever-leading-out').textContent = leading;

      leversStatus.textContent = `${densityLabel} · ${size} px · 行距 ${leading} · 自动保存${autosave ? '已开启' : '已关闭'}`;
    }

    leverSize.addEventListener('input', updateLevers);
    leverLeading.addEventListener('input', updateLevers);
    leverAutosave.addEventListener('change', updateLevers);
    leverQuote.addEventListener('change', updateLevers);
    updateLevers();

    // 03 选择控件联动
    const selectionStatus = $('selection-status');
    const selectFormat = $('select-format');
    const currentAccent = $('current-accent');
    const currentFill = $('current-fill');

    function updateSelection() {
      const fields = [...document.querySelectorAll('input[name="meta-field"]:checked')].map((el) => el.value);
      const order = document.querySelector('input[name="sort-order"]:checked')?.value || '最近更新';
      const format = selectFormat.value;
      const tab = currentAccent.querySelector('[aria-current="true"]')?.textContent.trim() || '全部';
      selectionStatus.textContent = `显示：${fields.length ? fields.join('、') : '无'} · 排列：${order} · 格式：${format} · 分类：${tab}`;
    }

    for (const el of document.querySelectorAll('input[name="meta-field"], input[name="sort-order"]')) {
      el.addEventListener('change', updateSelection);
    }
    selectFormat.addEventListener('change', updateSelection);
    updateSelection();

    // 统一在 document 冒泡阶段读取由 hi2.js 更新后的 toggle / segment / current 状态，避免时序滞后
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.id === 'btn-star') {
        const pressed = btn.getAttribute('aria-pressed') === 'true';
        buttonsStatus.textContent = pressed ? '已锁定「收藏」状态。' : '已取消「收藏」状态。';
      } else if (btn.id === 'key-heart') {
        const pressed = btn.getAttribute('aria-pressed') === 'true';
        buttonsStatus.textContent = pressed ? '方键「喜欢」已锁定。' : '方键「喜欢」已解除。';
      } else if (btn.id === 'key-bookmark') {
        const pressed = btn.getAttribute('aria-pressed') === 'true';
        buttonsStatus.textContent = pressed ? '方键「书签」已锁定。' : '方键「书签」已解除。';
      } else if (btn.id === 'toolbar-mark') {
        const pressed = btn.getAttribute('aria-pressed') === 'true';
        buttonsStatus.textContent = pressed ? '工具栏「标记」已开启。' : '工具栏「标记」已关闭。';
      } else if (btn.parentElement === leverDensity) {
        updateLevers();
      } else if (btn.parentElement === currentAccent || btn.parentElement === currentFill) {
        const source = btn.parentElement;
        const target = source === currentAccent ? currentFill : currentAccent;
        const idx = [...source.querySelectorAll(':scope > button')].indexOf(btn);
        const peer = target.querySelectorAll(':scope > button')[idx];
        if (peer) window.HI2UI.choose(target, peer);
        updateSelection();
      }
    });

    // 04 文本操作与输入
    const fieldTitle = $('field-title');
    const fieldNote = $('field-note');
    const formCount = $('form-count');
    const inputsStatus = $('inputs-status');
    let savedForm = { title: fieldTitle.value, note: fieldNote.value };

    function validateTitle() {
      const len = fieldTitle.value.trim().length;
      const invalid = len === 0 || len > 24;
      fieldTitle.setAttribute('aria-invalid', String(invalid));
      formCount.textContent = invalid
        ? len === 0
          ? '名称不能为空（1–24 字）'
          : `超出长度：${len} / 24 字`
        : `名称 ${len} / 24 字 · 备注 ${fieldNote.value.length} 字`;
      return !invalid;
    }

    fieldTitle.addEventListener('input', validateTitle);
    fieldNote.addEventListener('input', validateTitle);
    fieldTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        fieldTitle.value = savedForm.title;
        validateTitle();
        inputsStatus.textContent = '已按 Esc 撤销名称修改。';
      }
    });

    $('demo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validateTitle()) {
        fieldTitle.focus();
        inputsStatus.textContent = '请先修正文稿名称长度（1 至 24 字）。';
        return;
      }
      savedForm = { title: fieldTitle.value.trim(), note: fieldNote.value };
      fieldTitle.value = savedForm.title;
      validateTitle();
      inputsStatus.textContent = `已保存「${savedForm.title}」（保存在当前页面状态中）。`;
    });

    $('form-reset').addEventListener('click', () => {
      fieldTitle.value = savedForm.title;
      fieldNote.value = savedForm.note;
      validateTitle();
      inputsStatus.textContent = '已还原到上次保存的内容。';
    });
    validateTitle();

    // 即时搜索
    const quickSearch = $('quick-search');
    const searchResults = $('search-results');

    function renderSearch() {
      const term = quickSearch.value.trim().toLowerCase();
      const matched = SEARCH_ITEMS.filter(
        (item) => !term || item.cls.toLowerCase().includes(term) || item.desc.toLowerCase().includes(term),
      );
      searchResults.replaceChildren();
      if (!matched.length) {
        const li = document.createElement('li');
        li.className = 'search-empty';
        li.textContent = `未找到包含「${quickSearch.value.trim()}」的控件条目。`;
        searchResults.append(li);
        return;
      }
      for (const item of matched.slice(0, 4)) {
        const li = document.createElement('li');
        const code = document.createElement('code');
        code.textContent = item.cls;
        const span = document.createElement('span');
        span.textContent = item.desc;
        li.append(code, span);
        searchResults.append(li);
      }
    }
    quickSearch.addEventListener('input', renderSearch);
    renderSearch();

    // 05 菜单与对话框
    const overlaysStatus = $('overlays-status');
    let currentSort = '按编辑时间';

    $('menu-sort-trigger').addEventListener('click', (e) => {
      const trigger = e.currentTarget;
      const options = ['按编辑时间', '按名称', '按文件大小'];
      window.HI2UI.menu(
        trigger,
        options.map((label) => ({
          label,
          value: label,
          radio: true,
          checked: label === currentSort,
        })),
        (picked) => {
          currentSort = picked;
          overlaysStatus.textContent = `已切换排序方式：${picked}`;
        },
      );
    });

    $('menu-more-trigger').addEventListener('click', (e) => {
      const trigger = e.currentTarget;
      window.HI2UI.menu(
        trigger,
        [
          { label: '重命名样本', value: 'rename', icon: 'code-xml' },
          { label: '复制当前名称', value: 'copy', icon: 'copy' },
          null,
          { label: '重置为默认名称', value: 'reset', icon: 'rotate-ccw', destructive: true },
        ],
        (action) => {
          if (action === 'rename') openRenameDialog();
          else if (action === 'copy') {
            copyText($('sample-doc-name').textContent).then((ok) => {
              overlaysStatus.textContent = ok ? '已复制当前样本名称。' : '复制失败，请手动选取名称。';
            });
          } else if (action === 'reset') {
            $('sample-doc-name').textContent = '设计草稿 · 01';
            overlaysStatus.textContent = '已重置样本名称为「设计草稿 · 01」。';
          }
        },
      );
    });

    $('menu-quick-trigger').addEventListener('hi2:pick', (e) => {
      overlaysStatus.textContent = `快捷视图已切换为「${e.detail}」。`;
    });

    const renameDialog = $('rename-dialog');
    const renameInput = $('rename-input');
    const sampleDocName = $('sample-doc-name');

    function openRenameDialog() {
      renameInput.value = sampleDocName.textContent.trim();
      renameDialog.showModal();
      renameInput.select();
    }

    $('open-rename-dialog').addEventListener('click', openRenameDialog);
    $('rename-close').addEventListener('click', () => renameDialog.close());
    $('rename-cancel').addEventListener('click', () => renameDialog.close());
    renameDialog.addEventListener('cancel', () => {
      overlaysStatus.textContent = '已取消重命名。';
    });

    $('rename-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const next = renameInput.value.trim();
      if (!next) {
        renameInput.focus();
        return;
      }
      sampleDocName.textContent = next;
      renameDialog.close();
      overlaysStatus.textContent = `样本已重命名为「${next}」。`;
    });

    // 代码展开与复制（成功/失败明确可见，降级兜底）
    async function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch {
          // 降级到 execCommand
        }
      }
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.append(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
      return ok;
    }

    const feedbackTimers = new Map();

    function showFeedback(key, message, state) {
      const el = document.querySelector(`[data-feedback="${key}"]`);
      if (!el) return;
      clearTimeout(feedbackTimers.get(key));
      el.textContent = message;
      el.dataset.state = state;
      feedbackTimers.set(
        key,
        setTimeout(() => {
          el.textContent = '';
          delete el.dataset.state;
        }, 2600),
      );
    }

    for (const btn of document.querySelectorAll('[data-toggle-code]')) {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggleCode;
        const drawer = $('code-' + key);
        if (!drawer) return;
        const open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        btn.textContent = open ? '查看代码' : '收起代码';
        drawer.hidden = open;
      });
    }

    for (const btn of document.querySelectorAll('[data-copy-snippet]')) {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.copySnippet;
        const code = SNIPPETS[key];
        if (!code) return;
        const ok = await copyText(code);
        if (ok) {
          showFeedback(key, '已复制到剪贴板', 'ok');
          return;
        }
        // 复制失败时自动展开代码块并给出明确可见提示
        const drawer = $('code-' + key);
        const toggleBtn = document.querySelector(`[data-toggle-code="${key}"]`);
        if (drawer && drawer.hidden) {
          drawer.hidden = false;
          if (toggleBtn) {
            toggleBtn.setAttribute('aria-expanded', 'true');
            toggleBtn.textContent = '收起代码';
          }
        }
        showFeedback(key, '复制失败，请在下方代码块手动全选复制', 'err');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
