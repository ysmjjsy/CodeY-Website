/* CodeGuys UI 系统标本页脚本。普通脚本，无模块、无外部依赖，file:// 直接打开可用。 */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ── 主题：浅色 / 跟随系统 / 深色 ───────────────────────── */
  var slider = document.getElementById('themeSlider');
  var mql = window.matchMedia('(prefers-color-scheme: dark)');
  var mode = 'system';
  try {
    var saved = window.localStorage.getItem('cg-ui-theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') mode = saved;
  } catch (e) { /* file:// 下部分浏览器禁用存储，静默退回 system */ }

  function resolvedTheme() {
    if (mode === 'system') return mql.matches ? 'dark' : 'light';
    return mode;
  }

  function applyTheme() {
    root.setAttribute('data-theme', resolvedTheme());
    if (!slider) return;
    var buttons = slider.querySelectorAll('button[data-mode]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-mode') === mode ? 'true' : 'false');
    }
    refreshSwatchValues();
  }

  if (slider) {
    slider.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-mode]');
      if (!btn) return;
      mode = btn.getAttribute('data-mode');
      try { window.localStorage.setItem('cg-ui-theme', mode); } catch (e) { /* 忽略 */ }
      applyTheme();
    });
  }
  if (mql.addEventListener) mql.addEventListener('change', function () { if (mode === 'system') applyTheme(); });

  /* ── 色板：从计算样式实时读值，切主题自动更新 ────────────── */
  var SWATCH_GROUPS = {
    swBrand: [
      ['--brand', 'brand 朱砂面'],
      ['--brand-hover', 'brand-hover'],
      ['--brand-text', 'brand-text'],
      ['--brand-tint', 'brand-tint'],
      ['--accent', 'accent 结构强调'],
      ['--on-accent', 'on-accent'],
      ['--product', 'product 青蓝'],
      ['--link', 'link'],
    ],
    swNeutral: [
      ['--bg-content', 'bg-content'],
      ['--bg-window', 'bg-window'],
      ['--bg-group', 'bg-group'],
      ['--fill-1', 'fill-1'],
      ['--fill-2', 'fill-2'],
      ['--fill-3', 'fill-3'],
      ['--text-1', 'text-1'],
      ['--text-2', 'text-2'],
      ['--text-3', 'text-3'],
      ['--inverse-bg', 'inverse'],
    ],
    swState: [
      ['--ok', 'ok'],
      ['--ok-tint', 'ok-tint'],
      ['--warn', 'warn 等你处理'],
      ['--warn-tint', 'warn-tint'],
      ['--danger', 'danger 绯红'],
      ['--danger-tint', 'danger-tint'],
      ['--info-tint', 'info-tint'],
      ['--focus', 'focus'],
    ],
  };

  function cssVar(name) {
    return getComputedStyle(root).getPropertyValue(name).trim();
  }

  function hexOf(color) {
    /* rgb() 转 hex；rgba() 保留原样（只取前三个通道会谎报不透明度） */
    if (color.indexOf('rgba') === 0) return color;
    var m = color.match(/rgb\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (!m) return color;
    function h(v) { return ('0' + parseInt(v, 10).toString(16)).slice(-2); }
    return '#' + h(m[1]) + h(m[2]) + h(m[3]);
  }

  function buildSwatches() {
    Object.keys(SWATCH_GROUPS).forEach(function (hostId) {
      var host = document.getElementById(hostId);
      if (!host) return;
      host.innerHTML = '';
      SWATCH_GROUPS[hostId].forEach(function (entry) {
        var wrap = document.createElement('div');
        wrap.className = 'swatch';
        var chip = document.createElement('div');
        chip.className = 'chip';
        chip.setAttribute('data-var', entry[0]);
        chip.style.background = 'var(' + entry[0] + ')';
        var name = document.createElement('span');
        name.className = 'sw-name';
        name.textContent = entry[1];
        var val = document.createElement('span');
        val.className = 'sw-val';
        val.setAttribute('data-var-val', entry[0]);
        wrap.appendChild(chip);
        wrap.appendChild(name);
        wrap.appendChild(val);
        host.appendChild(wrap);
      });
    });
    refreshSwatchValues();
  }

  function refreshSwatchValues() {
    /* 等一帧让 data-theme 生效后再读计算样式 */
    window.requestAnimationFrame(function () {
      var vals = document.querySelectorAll('[data-var-val]');
      for (var i = 0; i < vals.length; i++) {
        var v = cssVar(vals[i].getAttribute('data-var-val'));
        vals[i].textContent = hexOf(v) + ' · ' + vals[i].getAttribute('data-var-val');
      }
    });
  }

  /* ── 热力图：16 周 × 7 天，四分位等级分布的演示数据 ──────── */
  function buildHeat() {
    var host = document.getElementById('heatDemo');
    if (!host) return;
    /* 确定性伪随机，标本每次打开一致 */
    var seed = 42;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    }
    for (var week = 0; week < 16; week++) {
      for (var day = 0; day < 7; day++) {
        var cell = document.createElement('i');
        cell.className = 'heat-cell';
        var weekend = day >= 5;
        var r = rnd();
        var lv;
        if (weekend && r < 0.55) lv = 0;
        else if (r < 0.18) lv = 1;
        else if (r < 0.45) lv = 2;
        else if (r < 0.78) lv = 3;
        else lv = 4;
        if (weekend && lv > 2 && rnd() < 0.5) lv = lv - 2;
        if (lv > 0) cell.setAttribute('data-lv', String(lv));
        host.appendChild(cell);
      }
    }
  }

  /* ── 演示交互：开关、分段、分页、标签 ────────────────────── */
  function wireToggles() {
    document.addEventListener('click', function (ev) {
      var sw = ev.target.closest('.switch[role="switch"]');
      if (sw) {
        sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
        return;
      }
      var segItem = ev.target.closest('.seg-item');
      if (segItem && segItem.parentElement) {
        var items = segItem.parentElement.querySelectorAll('.seg-item');
        for (var i = 0; i < items.length; i++) items[i].setAttribute('aria-selected', 'false');
        segItem.setAttribute('aria-selected', 'true');
        return;
      }
      var page = ev.target.closest('.page-item');
      if (page && !page.getAttribute('aria-label')) {
        var pages = page.parentElement.querySelectorAll('.page-item');
        for (var j = 0; j < pages.length; j++) pages[j].removeAttribute('aria-current');
        page.setAttribute('aria-current', 'page');
      }
    });
  }

  /* ── 复制行 ─────────────────────────────────────────────── */
  function wireCopy() {
    document.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.copyline .btn-icon');
      if (!btn) return;
      var code = btn.parentElement.querySelector('code');
      if (!code) return;
      var text = code.textContent || '';
      function done() {
        btn.style.color = 'var(--ok-text)';
        window.setTimeout(function () { btn.style.color = ''; }, 1200);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      }
    });
  }

  /* ── 目录 scrollspy ─────────────────────────────────────── */
  function wireSpy() {
    var nav = document.getElementById('specNav');
    if (!nav || !('IntersectionObserver' in window)) return;
    var links = nav.querySelectorAll('a');
    var map = {};
    for (var i = 0; i < links.length; i++) {
      map[links[i].getAttribute('href').slice(1)] = links[i];
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        for (var j = 0; j < links.length; j++) links[j].classList.remove('on');
        var link = map[entry.target.id];
        if (link) link.classList.add('on');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    Object.keys(map).forEach(function (id) {
      var sec = document.getElementById(id);
      if (sec) observer.observe(sec);
    });
  }

  buildSwatches();
  buildHeat();
  wireToggles();
  wireCopy();
  wireSpy();
  applyTheme();
})();
