// CodeGuys UI 系统 — 动效（Web 版）
// 依赖先加载的 vendor/motion.js(window.Motion) 与 icons.js(window.CODEY_ICONS)。
// 普通脚本，不是模块：设计页要能 file:// 直接双击打开。
//
// 时长、曲线与 tokens.css 的 --dur-*/--ease-*/--spring-* 参数同源；
// 弹簧参数与 desktop 管线 build-motion.mjs 生成 CSS 缓动用的同一组。
// 正式实现时，这里的预设对应生产里的动效常量。
window.CodeYMotion = (() => {
  const { animate, stagger } = window.Motion
  const ICONS = window.CODEY_ICONS
  const NS = 'http://www.w3.org/2000/svg'
  const root = document.documentElement

  // ── token ────────────────────────────────────────────
  const dur = { instant: 0.1, fast: 0.15, base: 0.22, notice: 0.3, morph: 0.42, page: 0.48 }
  const ease = {
    enter: [0.16, 1, 0.3, 1],
    exit: [0.4, 0, 1, 1],
    standard: [0.32, 0.72, 0, 1],
  }
  const spring = {
    press: { type: 'spring', visualDuration: 0.15, bounce: 0 },
    toggle: { type: 'spring', visualDuration: 0.25, bounce: 0.15 },
    pop: { type: 'spring', visualDuration: 0.35, bounce: 0.35 },
  }

  /** 系统打开了“减少动态效果”，或根节点写了 data-motion="reduce"。 */
  function reduced() {
    if (root.dataset.motion === 'reduce') return true
    if (root.dataset.motion === 'full') return false
    return matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  // ── 进来和离开 ──────────────────────────────────────
  // from：进来时从哪里开始；out：离开时去哪里。进来用 enter 曲线 220，离开用 exit 曲线 150。
  const REST = { opacity: 1, x: 0, y: 0, scale: 1 }
  const PRESETS = {
    message: { from: { opacity: 0, y: 8 } }, // 新消息：从下面升起
    card: { from: { opacity: 0, y: 8, scale: 0.98 }, out: { opacity: 0, scale: 0.98 } }, // 确认卡
    surface: { from: { opacity: 0, y: 6, scale: 0.985 }, out: { opacity: 0, y: 4, scale: 0.985 } }, // 弹窗、搜索面板
    menu: { from: { opacity: 0, y: -4, scale: 0.96 }, out: { opacity: 0, scale: 0.97 } }, // 菜单：从按钮长出来
    panel: { from: { opacity: 0, x: 16 }, out: { opacity: 0, x: 12 } }, // 右侧面板
    toast: { from: { opacity: 0, y: 12, scale: 0.96 }, out: { opacity: 0, y: 6 }, spring: 'pop' }, // 提示条
    fade: { from: { opacity: 0 }, out: { opacity: 0 } }, // 遮罩、切换
  }

  function keyframes(from) {
    const k = {}
    for (const prop in from) k[prop] = [from[prop], REST[prop]]
    return k
  }

  /** 让元素进来。减少动态效果时只淡入。返回可以 await 的动画。 */
  function enter(el, kind = 'surface', { delay = 0 } = {}) {
    const p = PRESETS[kind]
    if (reduced()) return animate(el, { opacity: [0, 1] }, { duration: dur.fast, delay })
    const t = p.spring ? { ...spring[p.spring], delay } : { duration: dur.base, ease: ease.enter, delay }
    return animate(el, keyframes(p.from), t)
  }

  /** 让元素离开。比进来快。 */
  function exit(el, kind = 'surface') {
    const out = PRESETS[kind].out || { opacity: 0 }
    if (reduced()) return animate(el, { opacity: 0 }, { duration: dur.fast })
    return animate(el, out, { duration: dur.fast, ease: ease.exit })
  }

  /** 一组东西依次进来，相隔 40ms。用在一次出现的几条消息、搜索结果上。 */
  function enterList(els, kind = 'message') {
    if (reduced()) return animate(els, { opacity: [0, 1] }, { duration: dur.fast })
    return animate(els, keyframes(PRESETS[kind].from), { duration: dur.base, ease: ease.enter, delay: stagger(0.04) })
  }

  /** 数字变化时滚到新值，而不是直接跳。 */
  function count(el, to, format = (v) => `${Math.round(v)}%`) {
    const from = Number.parseFloat(el.textContent) || 0
    if (reduced()) {
      el.textContent = format(to)
      return
    }
    return animate(from, to, { duration: dur.notice, ease: ease.standard, onUpdate: (v) => (el.textContent = format(v)) })
  }

  // ── 图标 ─────────────────────────────────────────────
  /** 画一个普通图标（lucide 节点集）。 */
  function icon(name, cls = '') {
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('class', `icon ${cls}`.trim())
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.75')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    for (const [tag, attrs] of ICONS[name] || []) {
      const el = document.createElementNS(NS, tag)
      for (const k in attrs) el.setAttribute(k, attrs[k])
      svg.append(el)
    }
    return svg
  }

  // ── 控件 ─────────────────────────────────────────────
  /** 分段选择器：加一块会滑动的选中块。没有脚本时退回按钮自己的底色。
   *  生产里用 layout 动画做同样的事。 */
  function initSeg(seg) {
    if (seg.querySelector('.seg-thumb')) return
    const thumb = document.createElement('i')
    thumb.className = 'seg-thumb'
    seg.prepend(thumb)
    seg.classList.add('has-thumb')
    const place = (moving) => {
      const on = seg.querySelector('button[aria-pressed="true"], button[aria-selected="true"]')
      if (!on || !on.offsetWidth) return
      thumb.style.transition = moving ? '' : 'none'
      thumb.style.width = `${on.offsetWidth}px`
      thumb.style.transform = `translateX(${on.offsetLeft}px)`
    }
    place(false)
    new MutationObserver(() => place(true)).observe(seg, {
      attributes: true,
      subtree: true,
      attributeFilter: ['aria-pressed', 'aria-selected'],
    })
    // 字体加载完、主题切换后宽度会变，重新对齐但不播动画
    new ResizeObserver(() => place(false)).observe(seg)
  }

  function init(scope = document) {
    scope.querySelectorAll('.seg').forEach(initSeg)
  }

  return { dur, ease, spring, reduced, enter, exit, enterList, count, icon, initSeg, init }
})()
