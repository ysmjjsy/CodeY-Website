// ui-component 演示页共用脚本（Web 版）。
// 在 vendor/motion.js、vendor/morphicons.js、icons.js、motion-system.js 之后、
// 组件脚本之前加载。负责：页顶栏的主题滑杆与三端切换；暴露 window.UIK。
window.UIK = (() => {
  const M = window.CodeYMotion
  const NS = 'http://www.w3.org/2000/svg'
  const root = document.documentElement

  const $ = (sel, el = document) => el.querySelector(sel)
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)]

  /** 系统的“减少动态效果”开了，或页面 data-motion="reduce"。实时读取。 */
  const reduced = () => M.reduced()

  /** 建一个图标 svg（lucide 节点集）。 */
  const icon = (name, cls = '') => M.icon(name, cls)

  /** 把一段 HTML 变成元素，里面的 <i data-i="名字"> 换成对应图标。 */
  function html(markup) {
    const t = document.createElement('template')
    t.innerHTML = markup.trim()
    const el = t.content.firstElementChild
    $$('i[data-i]', el).forEach((i) => i.replaceWith(icon(i.dataset.i, i.className)))
    return el
  }

  /** 把文档里所有 <i data-i> 换成图标（组件页装饰用）。 */
  function hydrateIcons(scope = document) {
    $$('i[data-i]', scope).forEach((i) => i.replaceWith(icon(i.dataset.i, i.className)))
  }

  /** 等一帧再执行：用来让初始状态先渲染，再播进入动画。 */
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

  /** 等待毫秒。减少动态效果时流程等待压到 250ms 以内。 */
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? Math.min(ms, 250) : ms))

  /** 弹簧预设的快捷方式，参数和 tokens.css 里的一致。 */
  const spring = M.spring

  /** 直接操纵时常用的几组自定义弹簧。选型写进各组件的设计稿注释里，不要随手调。 */
  const jelly = { type: 'spring', visualDuration: 0.4, bounce: 0.5 } // 软糖、液滴：回弹明显
  const snap = { type: 'spring', visualDuration: 0.3, bounce: 0.25 } // 磁吸、回位
  const stiff = { type: 'spring', visualDuration: 0.2, bounce: 0 } // 拖拽跟随：贴手、不飘

  /* ── 页顶栏：主题滑杆 + 三端切换 ─────────────────────────
     主题档与标本页标本共用语义：浅色 / 跟随系统 / 深色。
     file:// 下部分浏览器禁用存储，静默退回 system。 */
  const THEME_KEY = 'cg-ui-theme'
  let mode = 'system'
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') mode = saved
  } catch (e) { /* 忽略 */ }

  const themeMql = window.matchMedia('(prefers-color-scheme: dark)')

  function resolvedTheme() {
    if (mode === 'system') return themeMql.matches ? 'dark' : 'light'
    return mode
  }

  function applyTheme() {
    root.setAttribute('data-theme', resolvedTheme())
    const seg = document.getElementById('themeSeg')
    if (!seg) return
    $$('button[data-mode]', seg).forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-mode') === mode ? 'true' : 'false')
    })
  }

  function wireTheme() {
    const seg = document.getElementById('themeSeg')
    if (!seg) return
    seg.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-mode]')
      if (!btn) return
      mode = btn.getAttribute('data-mode')
      try { window.localStorage.setItem(THEME_KEY, mode) } catch (e) { /* 忽略 */ }
      applyTheme()
    })
    if (themeMql.addEventListener) {
      themeMql.addEventListener('change', () => { if (mode === 'system') applyTheme() })
    }
  }

  /* 三端切换：改演示框宽度与触屏语境。手机档在 html 打 data-touch，
     组件用 [data-touch] 选择器放大触达目标（与 pointer:coarse 同效）。 */
  const DEVICE_META = {
    desktop: { label: '桌面', width: '通栏', touch: false },
    tablet: { label: '平板', width: 640, touch: false },
    mobile: { label: '手机', width: 343, touch: true },
  }
  let device = 'desktop'

  function applyDevice() {
    const vp = document.querySelector('.vp')
    if (vp) vp.setAttribute('data-device', device)
    if (DEVICE_META[device].touch) root.setAttribute('data-touch', '')
    else root.removeAttribute('data-touch')
    const meta = document.getElementById('vpMeta')
    if (meta) {
      const m = DEVICE_META[device]
      meta.innerHTML = ''
      const b = document.createElement('b')
      b.textContent = m.label
      meta.append(b, document.createTextNode(` 容器 ${m.width === '通栏' ? '通栏（≤880px）' : m.width + 'px'}${m.touch ? ' · 触屏语境（触达 ≥44px）' : ''}`))
    }
    const seg = document.getElementById('deviceSeg')
    if (!seg) return
    $$('button[data-device]', seg).forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-device') === device ? 'true' : 'false')
    })
    // 设备切换改变了容器宽度，组件需要重排（goo 指示块、趋势线等）
    window.dispatchEvent(new CustomEvent('uik-device', { detail: { device } }))
  }

  function wireDevice() {
    const seg = document.getElementById('deviceSeg')
    if (!seg) return
    seg.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-device]')
      if (!btn) return
      device = btn.getAttribute('data-device')
      applyDevice()
    })
  }

  wireTheme()
  wireDevice()
  applyTheme()
  applyDevice()

  return { $, $$, reduced, icon, html, hydrateIcons, nextFrame, wait, spring, jelly, snap, stiff }
})()
