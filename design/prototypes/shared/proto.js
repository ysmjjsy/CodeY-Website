// prototypes 高保真原型共用运行时。
// 加载顺序：vendor/motion.js → vendor/morphicons.js → icons.js → motion-system.js → 本文件 → 页面脚本。
// 普通脚本不是模块：file:// 双击必须完整渲染。
// 暴露 window.PROTO：壳层工具 + 微交互初始化（移植自 ui-component 参考实现，
// 逐件保持同源逻辑，参数化为 init(el, opts) 形态；行为改动回写在 design/README 验收记录）。
window.PROTO = (() => {
  const M = window.CodeYMotion
  const root = document.documentElement
  const $ = (sel, el = document) => el.querySelector(sel)
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)]

  const reduced = () => M.reduced()
  const icon = (name, cls = '') => M.icon(name, cls)
  const { spring, jelly, snap, stiff } = {
    spring: M.spring,
    jelly: { type: 'spring', visualDuration: 0.4, bounce: 0.5 },
    snap: { type: 'spring', visualDuration: 0.3, bounce: 0.25 },
    stiff: { type: 'spring', visualDuration: 0.2, bounce: 0 },
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? Math.min(ms, 250) : ms))
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

  function swapIcon(i) {
    // 内联尺寸随替换迁移：i[data-i] 上的 style（width/height/flex）是作者意图，
    // 换成 svg 后丢掉会让无 CSS 尺寸约束的图标涨满容器（余额不足警示三角实证）
    const svg = icon(i.dataset.i, i.className)
    const st = i.getAttribute('style')
    if (st) svg.setAttribute('style', st)
    i.replaceWith(svg)
  }
  function html(markup) {
    const t = document.createElement('template')
    t.innerHTML = markup.trim()
    const el = t.content.firstElementChild
    $$('i[data-i]', el).forEach(swapIcon)
    return el
  }
  function hydrateIcons(scope = document) {
    $$('i[data-i]', scope).forEach(swapIcon)
  }

  /* ── 主题：与 ui-component/flows 同一存储键与语义 ─────────── */
  const THEME_KEY = 'cg-ui-theme'
  let themeMode = 'system'
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') themeMode = saved
  } catch (e) { /* file:// 下部分浏览器禁用存储，静默退回 system */ }
  const themeMql = window.matchMedia('(prefers-color-scheme: dark)')
  function resolvedTheme() {
    if (themeMode === 'system') return themeMql.matches ? 'dark' : 'light'
    return themeMode
  }
  function applyTheme() {
    root.setAttribute('data-theme', resolvedTheme())
    $$('.demo-pill [data-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-mode') === themeMode ? 'true' : 'false')
    })
  }
  function setTheme(mode) {
    themeMode = mode
    try { window.localStorage.setItem(THEME_KEY, mode) } catch (e) { /* 忽略 */ }
    applyTheme()
  }
  if (themeMql.addEventListener) {
    themeMql.addEventListener('change', () => { if (themeMode === 'system') applyTheme() })
  }

  /* ── 触屏语境：镜像 pointer:coarse 到 html[data-touch] ─────
     ui-component 阶段的 [data-touch] 是演示档位；原型面向真实设备，
     用媒体查询实时镜像（CDP touch 仿真与真机同路径）。 */
  const coarseMql = window.matchMedia('(pointer: coarse)')
  function applyTouch() {
    if (coarseMql.matches) root.setAttribute('data-touch', '')
    else root.removeAttribute('data-touch')
    window.dispatchEvent(new CustomEvent('proto-touch', { detail: { touch: coarseMql.matches } }))
  }
  if (coarseMql.addEventListener) coarseMql.addEventListener('change', applyTouch)
  const touchMode = () => coarseMql.matches

  /* ── goo 滤镜：gooey-nav 的液体层需要，全文档只注入一份 ──── */
  function ensureGoo() {
    if (document.getElementById('goo-gn')) return
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('width', '0')
    svg.setAttribute('height', '0')
    svg.style.position = 'absolute'
    svg.setAttribute('aria-hidden', 'true')
    svg.innerHTML = '<defs><filter id="goo-gn"><feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur"></feGaussianBlur><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 30 -14" result="goo"></feColorMatrix><feComposite in="SourceGraphic" in2="goo" operator="atop"></feComposite></filter></defs>'
    document.body.append(svg)
  }

  /* ── 演示状态存储：localStorage 跨页共享，file:// 禁用存储时退内存 ── */
  const STORE_KEY = 'cg-proto'
  let memFallback = null
  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORE_KEY)
      if (raw) return JSON.parse(raw)
    } catch (e) { /* 退回内存 */ }
    return memFallback || null
  }
  function saveState(state) {
    memFallback = state
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)) } catch (e) { /* 静默 */ }
  }
  function resetState() {
    memFallback = null
    try { window.localStorage.removeItem(STORE_KEY) } catch (e) { /* 静默 */ }
  }

  /* ── 演示胶囊：右下角主题切换 + 重置演示 ─────────────────── */
  function mountDemoPill({ resetLabel = '重置演示', onReset = null } = {}) {
    if ($('.demo-pill')) return
    const pill = html(`<div class="demo-pill" role="group" aria-label="演示工具">
      <span class="dp-label">演示</span>
      <button type="button" data-mode="light" aria-pressed="false" aria-label="浅色主题"><i data-i="sun"></i></button>
      <button type="button" data-mode="system" aria-pressed="true" aria-label="跟随系统"><i data-i="monitor"></i></button>
      <button type="button" data-mode="dark" aria-pressed="false" aria-label="深色主题"><i data-i="moon"></i></button>
      <span class="dp-sep"></span>
      <button type="button" data-reset aria-label="${resetLabel}"><i data-i="rotate-ccw"></i></button>
    </div>`)
    pill.addEventListener('click', (ev) => {
      const modeBtn = ev.target.closest('[data-mode]')
      if (modeBtn) { setTheme(modeBtn.getAttribute('data-mode')); return }
      const resetBtn = ev.target.closest('[data-reset]')
      if (resetBtn) {
        resetState()
        if (onReset) onReset()
        else window.location.reload()
      }
    })
    document.body.append(pill)
  }

  /* ── toast ──────────────────────────────────────────────── */
  function toast(text, { icon: iconName = 'check', duration = 4000, onClick = null } = {}) {
    let stack = $('.toast-stack')
    if (!stack) {
      stack = document.createElement('div')
      stack.className = 'toast-stack'
      document.body.append(stack)
    }
    const el = document.createElement('span')
    el.className = 'toast'
    el.setAttribute('role', 'status')
    el.append(icon(iconName))
    const span = document.createElement('span')
    span.textContent = text
    el.append(span)
    if (onClick) {
      el.style.cursor = 'pointer'
      el.addEventListener('click', () => { onClick(); dismiss() })
    }
    stack.append(el)
    M.enter(el, 'toast')
    let gone = false
    function dismiss() {
      if (gone) return
      gone = true
      M.exit(el, 'toast').then(() => el.remove())
    }
    setTimeout(dismiss, reduced() ? Math.min(duration, 2500) : duration)
    return { dismiss }
  }

  /* ── 浮层控制：scrim + modal/sheet 开合、Esc、焦点归还 ────── */
  const openOverlays = []
  function openOverlay(scrimEl, { onClose = null, returnFocus = null } = {}) {
    scrimEl.hidden = false
    const panel = scrimEl.querySelector('.modal, .sheet')
    void scrimEl.offsetWidth // 强制回流让过渡生效
    scrimEl.classList.add('on')
    if (panel && !reduced()) M.enter(panel, 'surface')
    const entry = { scrimEl, onClose, returnFocus: returnFocus || document.activeElement }
    openOverlays.push(entry)
    // 初始焦点进面板第一个可交互件
    if (panel) {
      const focusable = panel.querySelector('button:not([disabled]), input, [tabindex="0"]')
      if (focusable) setTimeout(() => focusable.focus(), 60)
    }
    return entry
  }
  function closeOverlay(entry) {
    const idx = openOverlays.indexOf(entry)
    if (idx === -1) return
    openOverlays.splice(idx, 1)
    const { scrimEl, onClose, returnFocus } = entry
    scrimEl.classList.remove('on')
    const panel = scrimEl.querySelector('.modal, .sheet')
    const done = () => { scrimEl.hidden = true }
    if (panel && !reduced()) M.exit(panel, 'surface').then(done)
    else setTimeout(done, 160)
    if (returnFocus && returnFocus.isConnected) returnFocus.focus()
    if (onClose) onClose()
  }
  function closeTopOverlay() {
    if (!openOverlays.length) return false
    closeOverlay(openOverlays[openOverlays.length - 1])
    return true
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openOverlays.length) {
      // elastic-search 打开时先让它自己收（它 stopPropagation）
      closeTopOverlay()
    }
  })
  // scrim 点击空白处关闭（点在面板内不关）
  document.addEventListener('pointerdown', (e) => {
    const top = openOverlays[openOverlays.length - 1]
    if (!top) return
    if (e.target === top.scrimEl) closeOverlay(top)
  })

  /* ── hash 路由：页面内屏切换 ────────────────────────────── */
  function makeRouter(routes, { onChange = null } = {}) {
    // routes: { name: { el, title } }；未命中走第一个
    const names = Object.keys(routes)
    function current() {
      const h = window.location.hash.replace(/^#\/?/, '')
      return names.includes(h) ? h : names[0]
    }
    function apply() {
      const cur = current()
      names.forEach((n) => { routes[n].el.hidden = n !== cur })
      if (onChange) onChange(cur)
      // 屏切换滚回舞台顶
      const stage = $('.stage')
      if (stage) stage.scrollTop = 0
    }
    window.addEventListener('hashchange', apply)
    apply()
    return {
      go(name) { window.location.hash = `/${name}` },
      current,
      apply,
    }
  }

  /* ── 壳层导航同步：侧栏/窄轨/底栏/menu-morph 的 aria-current ─ */
  function syncNav(attr, value) {
    $$(`[data-nav]`).forEach((el) => {
      if (el.getAttribute('data-nav') === value) el.setAttribute('aria-current', 'page')
      else el.removeAttribute('aria-current')
    })
  }

  /* ══ 微交互移植 ═══════════════════════════════════════════ */

  /* ── gooey-nav：液体分段。init 时机要求页签已完成排版；
     与参考实现同逻辑，仅把 uik-device 重排改为 proto-touch + resize。 */
  function initGooeyNav(gn) {
    if (gn.dataset.gnInit) return
    gn.dataset.gnInit = '1'
    ensureGoo()
    const { animate } = window.Motion
    const main = gn.querySelector('[data-role="main"]')
    const tail = gn.querySelector('[data-role="tail"]')
    const tabs = $$('.gn-tab', gn)
    if (!main || !tail || !tabs.length) return

    function measure() {
      const base = gn.getBoundingClientRect()
      return tabs.map((t) => {
        const r = t.getBoundingClientRect()
        return { x: r.left - base.left, w: r.width }
      })
    }
    let geo = measure()
    const beads = [
      { el: main, x: geo[0] ? geo[0].x : 0, sx: 1, sy: 1, anim: null },
      { el: tail, x: geo[0] ? geo[0].x : 0, sx: 1, sy: 1, anim: null },
    ]
    function paint(b) {
      b.el.style.transform = `translateX(${b.x}px) scale(${b.sx}, ${b.sy})`
    }
    function stopAnim(b) {
      if (b.anim) { b.anim.stop(); b.anim = null }
    }
    function slide(b, tx, soft, instant) {
      stopAnim(b)
      if (instant || reduced()) {
        if (reduced() && !instant) {
          const x0 = b.x
          b.anim = animate(x0, tx, {
            duration: 0.15, ease: [0.32, 0.72, 0, 1],
            onUpdate: (v) => { b.x = v; paint(b) },
          })
        } else {
          b.x = tx
          paint(b)
        }
        return
      }
      const x0 = b.x
      b.anim = animate(x0, tx, {
        ...(soft ? jelly : spring.toggle),
        onUpdate: (v) => { b.x = v; paint(b) },
      })
      return b.anim
    }
    function settle(b) {
      if (reduced()) return
      animate(0, 1, {
        duration: 0.3, ease: 'easeOut',
        onUpdate: (v) => {
          const k = v < 0.4 ? v / 0.4 : 1 - (v - 0.4) / 0.6
          b.sx = 1 + 0.08 * k
          b.sy = 1 - 0.1 * k
          paint(b)
        },
      }).then(() => { b.sx = 1; b.sy = 1; paint(b) })
    }
    function currentIndex() {
      const i = tabs.findIndex((t) =>
        t.getAttribute('aria-selected') === 'true' || t.getAttribute('aria-pressed') === 'true')
      return Math.max(0, i)
    }
    let current = currentIndex()
    const isTablist = gn.getAttribute('role') === 'tablist' || gn.querySelector('[role="tablist"]') !== null
    const panels = isTablist
      ? tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')))
      : []

    function setTab(i, instant) {
      if (i === current && !instant) return
      current = i
      geo = measure()
      tabs.forEach((t, j) => {
        if (t.hasAttribute('aria-selected')) {
          t.setAttribute('aria-selected', String(j === i))
          t.tabIndex = j === i ? 0 : -1
        }
        if (t.hasAttribute('aria-pressed')) {
          t.setAttribute('aria-pressed', String(j === i))
        }
      })
      panels.forEach((p, j) => { if (p) p.hidden = j !== i })
      if (!geo[i]) return
      const tx = geo[i].x
      const w = geo[i].w
      main.style.width = `${w}px`
      tail.style.width = `${w}px`
      const flight = slide(beads[0], tx, false, instant)
      slide(beads[1], tx, true, instant)
      if (flight && flight.then) flight.then(() => settle(beads[0]))
    }

    tabs.forEach((t, i) => t.addEventListener('click', () => setTab(i)))
    gn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const dir = e.key === 'ArrowRight' ? 1 : -1
        const next = Math.min(tabs.length - 1, Math.max(0, current + dir))
        setTab(next)
        tabs[next].focus()
      }
    })
    // 触屏切换与字号加载改变几何：直接到位不播动画
    window.addEventListener('proto-touch', () => setTab(current, true))
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTab(current, true))

    main.style.width = `${geo[current] ? geo[current].w : 0}px`
    tail.style.width = `${geo[current] ? geo[current].w : 0}px`
    beads.forEach((b) => { b.x = geo[current] ? geo[current].x : 0; paint(b) })
    gn._gnSetTab = setTab
  }

  /* ── menu-morph：手机端菜单钮。bind(btn, menu) 一对 ─────── */
  function initMenuMorph(btn, menu, { onSelect = null } = {}) {
    const { animate, stagger } = window.Motion
    const items = $$('.mm-item', menu)
    let open = false
    let animating = false

    async function show() {
      open = true
      btn.setAttribute('aria-expanded', 'true')
      btn.setAttribute('aria-label', '收起导航菜单')
      menu.hidden = false
      if (reduced()) { await M.enter(menu, 'fade'); return }
      M.enter(menu, 'menu')
      animate(items, { opacity: [0, 1], y: [6, 0] }, { duration: 0.22, ease: M.ease.enter, delay: stagger(0.03, { startDelay: 0.04 }) })
    }
    async function hide() {
      open = false
      btn.setAttribute('aria-expanded', 'false')
      btn.setAttribute('aria-label', '展开导航菜单')
      if (reduced()) await M.exit(menu, 'fade')
      else {
        animate(items, { opacity: [1, 0] }, { duration: 0.1, ease: 'easeOut' })
        await M.exit(menu, 'menu')
      }
      menu.hidden = true
      items.forEach((it) => (it.style.opacity = ''))
    }
    async function toggle() {
      if (animating) return
      animating = true
      if (open) await hide()
      else await show()
      animating = false
    }
    btn.addEventListener('click', toggle)
    document.addEventListener('keydown', (e) => {
      if (!open) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        toggle()
        btn.focus()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const at = items.indexOf(document.activeElement)
        if (at === -1) return
        e.preventDefault()
        const step = e.key === 'ArrowDown' ? 1 : -1
        items[(at + step + items.length) % items.length].focus()
      }
    }, true)
    document.addEventListener('pointerdown', (e) => {
      if (!open || animating) return
      if (!menu.contains(e.target) && !btn.contains(e.target)) toggle()
    })
    items.forEach((it) =>
      it.addEventListener('click', () => {
        if (onSelect) onSelect(it)
        toggle()
      }),
    )
    return { toggle, hide, isOpen: () => open }
  }

  /* ── elastic-search：放大镜 ↔ 胶囊。box 需含 .es-capsule/.es-field input/.es-btn。
     opts.onInput(value) 由页面渲染结果层。 */
  function initElasticSearch(box, { onInput = null, onSubmit = null, placeholder = '搜索' } = {}) {
    const { animate } = window.Motion
    const capsule = $('.es-capsule', box)
    const field = $('.es-field', box)
    const input = $('input', field)
    const btn = $('.es-btn', box)
    const { dur, ease } = M

    const icSearch = icon('search', 'ic-search')
    const icX = icon('x', 'ic-x')
    btn.append(icSearch, icX)

    const COLLAPSED = 36 / 264
    let open = false
    let animating = false

    function swapIcons(toOpen, instant) {
      const show = toOpen ? icX : icSearch
      const hide = toOpen ? icSearch : icX
      if (instant) {
        show.style.opacity = '1'
        show.style.transform = ''
        hide.style.opacity = '0'
        hide.style.transform = `rotate(${toOpen ? '90deg' : '-90deg'}) scale(0.6)`
        return
      }
      animate(show, { opacity: [0, 1], rotate: [toOpen ? 90 : -90, 0], scale: [0.6, 1] }, { duration: dur.base, ease: ease.enter })
      animate(hide, { opacity: [1, 0], rotate: [0, toOpen ? -90 : 90], scale: [1, 0.6] }, { duration: dur.fast, ease: ease.exit })
    }

    async function expand() {
      animating = true
      open = true
      box.dataset.open = ''
      btn.setAttribute('aria-expanded', 'true')
      btn.setAttribute('aria-label', '收起搜索')
      input.removeAttribute('tabindex')
      if (reduced()) {
        capsule.style.transform = 'scaleX(1)'
        capsule.style.opacity = '1'
        field.style.opacity = '1'
        swapIcons(true, true)
        input.focus()
        animating = false
        return
      }
      swapIcons(true, false)
      // 弹簧 fire-and-forget：motion v14 的 spring promise 要等物理静止才解决，
      // 编排一律用视觉时长等待（ui-component 验收实证的陷阱）
      animate(capsule, { scaleX: [COLLAPSED, 1], opacity: [0, 1] }, { ...spring.toggle, opacity: { duration: dur.fast, ease: 'easeOut' } })
      animate(field, { opacity: [0, 1], x: [6, 0] }, { duration: dur.base, ease: ease.enter, delay: 0.08 })
      await wait(300)
      animating = false
      input.focus()
    }

    async function collapse() {
      animating = true
      open = false
      delete box.dataset.open
      btn.setAttribute('aria-expanded', 'false')
      btn.setAttribute('aria-label', '搜索')
      input.setAttribute('tabindex', '-1')
      input.blur()
      if (reduced()) {
        capsule.style.transform = `scaleX(${COLLAPSED})`
        capsule.style.opacity = '0'
        field.style.opacity = '0'
        swapIcons(false, true)
        animating = false
        return
      }
      swapIcons(false, false)
      animate(field, { opacity: 0, x: 6 }, { duration: dur.fast, ease: ease.exit })
      await animate(capsule, { scaleX: COLLAPSED, opacity: 0 }, { duration: dur.fast, ease: ease.exit, opacity: { duration: dur.fast * 0.6, ease: 'easeIn' } })
      animating = false
    }

    btn.addEventListener('click', () => {
      if (animating) return
      if (open) collapse()
      else expand()
    })
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !animating) {
        e.stopPropagation()
        collapse().then(() => btn.focus())
      } else if (e.key === 'Enter' && onSubmit) {
        onSubmit(input.value)
      }
    })
    if (onInput) input.addEventListener('input', () => onInput(input.value))
    return { expand, collapse, isOpen: () => open, input }
  }

  /* ── slide-confirm：滑到底才成交。与参考实现同逻辑，
     增加 opts.onConfirm 回调（编排演完后调）与禁用态。 */
  function initSlideConfirm(track, { onConfirm = null, disabled = null } = {}) {
    const { animate } = window.Motion
    const thumb = track.querySelector('.slide-thumb')
    const fill = track.querySelector('.slide-fill')
    const hint = track.querySelector('.slide-hint')
    const chev = thumb.querySelector('.chev')
    const check = thumb.querySelector('.check')
    const kind = track.dataset.kind || 'danger'
    const hintText = track.dataset.hint
    const doneText = track.dataset.doneHint

    const state = document.createElement('span')
    state.className = 'slide-state'
    state.setAttribute('aria-live', 'polite')
    track.parentElement.append(state)

    let p = 0
    let dragging = false
    let confirmed = false
    let busy = false

    const travel = () => track.clientWidth - thumb.offsetWidth - 6

    function paint(v) {
      p = v
      animate(thumb, { x: v * travel() }, { duration: 0 })
      fill.style.transform = `scaleX(${v})`
      chev.style.opacity = String(Math.max(0, 1 - v * 1.6))
      check.style.opacity = String(Math.max(0, (v - 0.35) / 0.6))
      hint.style.opacity = String(Math.max(0, 1 - v * 2.2))
      thumb.setAttribute('aria-valuenow', String(Math.min(100, Math.round(v * 100))))
    }

    function isDisabled() {
      return (disabled && disabled()) || track.getAttribute('aria-disabled') === 'true'
    }

    let startX = 0, startP = 0
    thumb.addEventListener('pointerdown', (e) => {
      if (confirmed || busy || isDisabled()) return
      dragging = true
      startX = e.clientX
      startP = p
      thumb.setPointerCapture(e.pointerId)
    })
    thumb.addEventListener('pointermove', (e) => {
      if (!dragging) return
      const dx = e.clientX - startX
      const t = travel()
      const next = Math.max(0, Math.min((t + 8) / t, startP + dx / t))
      paint(next)
    })
    function release(e) {
      if (!dragging) return
      dragging = false
      try { thumb.releasePointerCapture(e.pointerId) } catch {}
      if (p >= 0.98) { confirmIt(); return }
      snapBack()
    }
    thumb.addEventListener('pointerup', release)
    thumb.addEventListener('pointercancel', release)

    function snapBack() {
      if (reduced()) { paint(0); return }
      busy = true
      const from = p
      animate(from, 0, { ...snap, onUpdate: (v) => paint(v) }).then(() => { busy = false })
    }

    async function confirmIt() {
      if (confirmed || busy) return
      busy = true
      confirmed = true
      thumb.setAttribute('aria-valuetext', '已确认')
      if (reduced()) {
        paint(1)
        finish()
        busy = false
        if (onConfirm) onConfirm()
        return
      }
      const from = p
      animate(from, 1, { ...snap, onUpdate: (v) => paint(v) })
      await wait(280)
      finish()
      animate(thumb, { scaleX: 1.22, scaleY: 0.78 }, { duration: 0.09, ease: 'easeOut' }).then(() => {
        animate(thumb, { scaleX: 1, scaleY: 1 }, jelly)
      })
      animate(check, { scale: [0.4, 1] }, spring.pop)
      await animate(track, { x: [0, 1.5, -1.5, 1, -1, 0] }, { duration: 0.26, ease: 'easeInOut' })
      busy = false
      if (onConfirm) onConfirm()
    }

    function finish() {
      track.classList.add('done')
      if (kind === 'brand') track.classList.add('brand-done')
      hint.textContent = doneText
      hint.style.opacity = '1'
      state.textContent = doneText
      thumb.style.pointerEvents = 'none'
    }

    thumb.addEventListener('keydown', (e) => {
      if (confirmed || busy || isDisabled()) return
      const step = 0.08
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault()
        paint(Math.min(1, p + step))
        if (p >= 0.98) confirmIt()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault()
        paint(Math.max(0, p - step))
      } else if (e.key === 'End') {
        e.preventDefault()
        paint(1)
        confirmIt()
      } else if (e.key === 'Home') {
        e.preventDefault()
        paint(0)
      }
    })
    let enterHold = null
    thumb.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || confirmed || busy || e.repeat || isDisabled()) return
      if (reduced()) return
      enterHold = { raf: 0, start: performance.now(), from: p }
      const tick = () => {
        if (!enterHold) return
        const held = performance.now() - enterHold.start
        paint(Math.min(1, enterHold.from + held / 700))
        if (p >= 1) {
          stopHold()
          confirmIt()
          return
        }
        enterHold.raf = requestAnimationFrame(tick)
      }
      enterHold.raf = requestAnimationFrame(tick)
    })
    thumb.addEventListener('keyup', (e) => {
      if (e.key === 'Enter') stopHold(true)
    })
    function stopHold(revert) {
      if (!enterHold) return
      cancelAnimationFrame(enterHold.raf)
      enterHold = null
      if (revert && !confirmed && p < 1) snapBack()
    }
    track.addEventListener('click', (e) => {
      if (confirmed || busy || dragging || isDisabled()) return
      if (e.target === thumb || thumb.contains(e.target)) return
      if (reduced()) return
      busy = true
      animate(p, 0.5, { duration: 0.2, ease: 'easeOut', onUpdate: (v) => paint(v) }).then(() => {
        busy = false
        snapBack()
      })
    })

    return {
      reset() {
        confirmed = false
        busy = false
        stopHold()
        track.classList.remove('done', 'brand-done')
        hint.textContent = hintText
        state.textContent = ''
        thumb.style.pointerEvents = ''
        thumb.setAttribute('aria-valuetext', '未确认')
        paint(0)
      },
      isConfirmed: () => confirmed,
    }
  }

  /* ── elastic-switch：甩过去的开关。init(el) el 是 button[role=switch].el-sw ── */
  function initElasticSwitch(sw, { onChange = null } = {}) {
    const { animate } = window.Motion
    const thumb = sw.querySelector('.thumb')
    function travel() {
      return sw.clientWidth - thumb.offsetWidth - (thumb.offsetTop - 0) * 2
    }
    let on = sw.getAttribute('aria-checked') === 'true'
    let x = on ? travel() : 0
    let dragging = false
    let xAnim = null
    let squashAnim = null

    const setChecked = (v, fire = true) => {
      const changed = on !== v
      on = v
      sw.setAttribute('aria-checked', String(v))
      if (changed && fire && onChange) onChange(v)
    }
    thumb.style.transform = `translateX(${x}px)`

    function seize() {
      if (xAnim) { xAnim.stop(); xAnim = null }
      if (squashAnim) { squashAnim.stop(); squashAnim = null }
      const m = new DOMMatrix(getComputedStyle(thumb).transform)
      x = m.m41
      thumb.style.transform = `translateX(${x}px)`
      thumb.style.transformOrigin = ''
    }
    function squish(dir) {
      if (reduced()) return
      const origin = dir > 0 ? 'left center' : 'right center'
      thumb.style.transformOrigin = origin
      squashAnim = animate(
        thumb,
        { scaleX: [1, 1.42, 1, 0.82, 1], scaleY: [1, 0.76, 1, 1.14, 1] },
        { duration: 0.5, ease: [0.32, 0.72, 0, 1], times: [0, 0.3, 0.62, 0.8, 1] },
      )
      squashAnim.then(() => { squashAnim = null; thumb.style.transformOrigin = '' })
    }
    function flip(to) {
      const target = to ? travel() : 0
      setChecked(to)
      if (reduced()) {
        x = target
        thumb.style.transform = `translateX(${target}px)`
        return
      }
      seize()
      squish(to ? 1 : -1)
      xAnim = animate(thumb, { x: [x, target] }, spring.toggle)
      xAnim.then(() => { xAnim = null; x = target })
    }
    let startX = 0, startPos = 0, moved = false, vx = 0, lastX = 0, lastT = 0
    sw.addEventListener('pointerdown', (e) => {
      seize()
      dragging = true
      moved = false
      startX = e.clientX
      startPos = x
      lastX = e.clientX
      lastT = performance.now()
      vx = 0
      sw.setPointerCapture(e.pointerId)
    })
    sw.addEventListener('pointermove', (e) => {
      if (!dragging) return
      const T = travel()
      const dx = e.clientX - startX
      if (Math.abs(dx) > 3) {
        moved = true
        sw.classList.add('grabbing')
      }
      if (!moved) return
      const next = Math.max(-3, Math.min(T + 3, startPos + dx))
      x = next
      const now = performance.now()
      const dt = now - lastT
      if (dt > 0) {
        vx = vx * 0.7 + ((e.clientX - lastX) / dt) * 0.3
        lastX = e.clientX
        lastT = now
      }
      const stretch = reduced() ? 1 : 1 + Math.min(0.45, Math.abs(vx) * 0.28)
      thumb.style.transform = `translateX(${x}px) scaleX(${stretch}) scaleY(${2 - stretch})`
    })
    sw.addEventListener('pointerup', (e) => {
      if (!dragging) return
      dragging = false
      sw.classList.remove('grabbing')
      try { sw.releasePointerCapture(e.pointerId) } catch {}
      if (!moved) { flip(!on); return }
      const T = travel()
      const fling = Math.abs(vx) > 0.35
      const to = fling ? vx > 0 : x > T / 2
      const target = to ? T : 0
      setChecked(to)
      if (reduced()) {
        x = target
        thumb.style.transform = `translateX(${target}px)`
        return
      }
      thumb.style.transform = `translateX(${x}px)`
      squish(to ? 1 : -1)
      xAnim = animate(thumb, { x: [x, target] }, jelly)
      xAnim.then(() => { xAnim = null; x = target })
    })
    sw.addEventListener('pointercancel', () => {
      dragging = false
      sw.classList.remove('grabbing')
      flip(on)
    })
    sw.addEventListener('click', (e) => {
      if (e.detail === 0) flip(!on)
    })
    window.addEventListener('proto-touch', () => {
      x = on ? travel() : 0
      thumb.style.transform = `translateX(${x}px)`
    })
    return {
      set(v) { flip(v) },
      get: () => on,
    }
  }

  /* ── usage-heat：四分位节奏热力。
     initHeat(grid, { detail, series, fmtTip })：series 是 16×7=112 个数值（旧→新），
     fmtTip(i, v, date) 自定义提示；dims 三维度外部接入（每天/每周/累计在页面侧切换 series）。 */
  function initHeat(grid, { detail = null, series, fmtTip, weeks = 16 } = {}) {
    grid.textContent = ''
    const total = weeks * 7
    const today = new Date()
    const lastDow = (today.getDay() + 6) % 7
    const first = new Date(today)
    first.setDate(today.getDate() - (total - 1))
    const lead = (first.getDay() + 6) % 7
    const trail = 6 - lastDow
    const frag = document.createDocumentFragment()
    for (let i = 0; i < lead; i += 1) {
      const sp = document.createElement('i')
      sp.className = 'uh-cell uh-spacer'
      sp.setAttribute('aria-hidden', 'true')
      frag.append(sp)
    }
    for (let i = 0; i < total; i += 1) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'uh-cell'
      frag.append(b)
    }
    for (let i = 0; i < trail; i += 1) {
      const sp = document.createElement('i')
      sp.className = 'uh-cell uh-spacer'
      sp.setAttribute('aria-hidden', 'true')
      frag.append(sp)
    }
    grid.append(frag)
    const cells = $$('.uh-cell', grid).filter((c) => !c.classList.contains('uh-spacer'))

    const dateOf = (i) => {
      const d = new Date(today)
      d.setDate(d.getDate() - (cells.length - 1 - i))
      return d
    }
    const thisYear = String(today.getFullYear())
    const dateLabel = (d) => {
      const yy = String(d.getFullYear())
      const md = `${d.getMonth() + 1}/${d.getDate()}`
      return yy === thisYear ? md : `${yy}/${md}`
    }

    // 按秩四分位刷色：lv0 只留给接近零的日子
    function paintLevels(vals, tipFn) {
      const sorted = [...vals].sort((a, b) => a - b)
      const peak = sorted[sorted.length - 1] || 1
      cells.forEach((c, i) => {
        const v = vals[i]
        const ratio = v / peak
        const rank = sorted.indexOf(v)
        const lv = ratio <= 0.005 ? 0 : Math.min(4, 1 + Math.floor((rank / vals.length) * 4))
        c.classList.remove('lv0', 'lv1', 'lv2', 'lv3', 'lv4')
        if (lv > 0) c.classList.add(`lv${lv}`)
        const tip = tipFn(i, v)
        c.dataset.tip = tip
        c.setAttribute('aria-label', tip)
      })
    }

    const weekTotals = []
    for (let w = 0; w < weeks; w += 1) {
      let sum = 0
      for (let d = 0; d < 7; d += 1) sum += series[w * 7 + d] || 0
      weekTotals.push(sum)
    }
    const cumulative = []
    series.reduce((acc, v, i) => { cumulative[i] = acc + v; return acc + v }, 0)

    const defaultTip = (i, v) => `${dateLabel(dateOf(i))} · ${v.toFixed(1)}`
    const DIMS = {
      day: {
        series,
        tip: fmtTip || defaultTip,
      },
      week: {
        series: series.map((v, i) => weekTotals[Math.floor(i / 7)]),
        tip: (i, v) => {
          const d = dateOf(i)
          const monday = new Date(d)
          monday.setDate(d.getDate() - ((d.getDay() + 6) % 7))
          return `${dateLabel(monday)} 起这一周 · ${(fmtTip ? v.toFixed(1) + '（周总量）' : v.toFixed(1))}`
        },
      },
      total: {
        series: cumulative,
        tip: (i, v) => `截至 ${dateLabel(dateOf(i))} 累计 ${v.toFixed(1)}`,
      },
    }

    const idleText = detail ? detail.textContent : ''
    function applyDim(next) {
      const d = DIMS[next] || DIMS.day
      paintLevels(d.series, d.tip)
      if (detail) detail.textContent = idleText
      cells.forEach((c) => c.classList.remove('sel'))
    }
    cells.forEach((c, i) => {
      c.addEventListener('click', () => {
        const wasSel = c.classList.contains('sel')
        cells.forEach((x) => x.classList.remove('sel'))
        if (wasSel) {
          if (detail) detail.textContent = idleText
          return
        }
        c.classList.add('sel')
        if (detail) detail.textContent = c.dataset.tip
      })
    })
    cells.forEach((c, i) => {
      c.style.transitionDelay = `${Math.floor(i / 7) * 14}ms`
      if (i % 7 < 2) c.classList.add('tip-flip')
    })
    applyDim('day')
    requestAnimationFrame(() => requestAnimationFrame(() => {
      grid.classList.add('revealed')
      setTimeout(() => cells.forEach((c) => { c.style.transitionDelay = '' }), (weeks - 1) * 14 + 600)
    }))
    setTimeout(() => grid.classList.add('revealed'), 900)
    return { applyDim }
  }

  /* ── chart-tabs：三视图变形图表。initChartTabs(card, config)
     config: { labels, bar, trend, tableMeta, title, formatVal, headers:[日期,值,meta] }
     与参考实现同逻辑，参数化数据；view 切换用 .ct-seg 内部分段（不换 gooey-nav 的裁决例外）。 */
  function initChartTabs(card, config) {
    const { animate } = window.Motion
    const seg = $('.ct-seg', card)
    const zone = $('.ct-zone', card)
    const plot = $('.ct-plot', card)
    const xAxis = $('.ct-x-axis', card)
    const lineLayer = $('.ct-line-layer', card)
    const trendLine = $('polyline', lineLayer)
    const tabs = $$('button', seg)
    const NS = 'http://www.w3.org/2000/svg'

    const LABELS = config.labels
    const DATA = { bar: config.bar, table: config.bar, trend: config.trend }
    const MAX = config.max || Math.max(...config.bar, ...config.trend) * 1.08
    const fmt = config.formatVal || ((v) => String(Math.round(v)))

    const cols = []
    LABELS.forEach((label) => {
      const col = document.createElement('div')
      col.className = 'ct-col'
      const val = document.createElement('span')
      val.className = 'ct-val'
      val.textContent = '0'
      const bar = document.createElement('i')
      bar.className = 'ct-bar'
      col.append(val, bar)
      plot.append(col)
      const tick = document.createElement('span')
      tick.textContent = label
      xAxis.append(tick)
      cols.push({ col, val, bar })
    })

    // 转置表格（div + ARIA 角色，与参考实现同构）
    const chartTitle = config.title || '用量'
    const tableWrap = document.createElement('div')
    tableWrap.className = 'ct-table'
    tableWrap.setAttribute('role', 'table')
    tableWrap.setAttribute('aria-label', chartTitle)
    tableWrap.inert = true
    const thead = document.createElement('div')
    thead.className = 'ct-thead'
    thead.setAttribute('role', 'rowgroup')
    const headRow = document.createElement('div')
    headRow.className = 'ct-thead-row'
    headRow.setAttribute('role', 'row')
    const hd = document.createElement('span'); hd.className = 'ct-h-d'; hd.setAttribute('role', 'columnheader'); hd.textContent = config.headers[0]
    const hv = document.createElement('span'); hv.className = 'ct-h-v'; hv.setAttribute('role', 'columnheader'); hv.textContent = config.headers[1]
    const hsp = document.createElement('span'); hsp.className = 'ct-sp'; hsp.setAttribute('aria-hidden', 'true')
    const hm = document.createElement('span'); hm.className = 'ct-h-m'; hm.setAttribute('role', 'columnheader'); hm.textContent = config.headers[2] || ''
    headRow.append(hd, hv, hsp, hm)
    thead.append(headRow)
    tableWrap.append(thead)
    const scroll = document.createElement('div')
    scroll.className = 'ct-scroll'
    scroll.setAttribute('role', 'rowgroup')
    const rows = []
    for (let i = LABELS.length - 1; i >= 0; i -= 1) {
      const row = document.createElement('div')
      row.className = 'ct-row'
      row.setAttribute('role', 'row')
      const b = document.createElement('b'); b.setAttribute('role', 'rowheader'); b.textContent = LABELS[i]
      const v = document.createElement('span'); v.className = 'ct-v'; v.setAttribute('role', 'cell'); v.textContent = fmt(DATA.table[i])
      const sp = document.createElement('span'); sp.className = 'ct-sp'; sp.setAttribute('aria-hidden', 'true')
      const m = document.createElement('span'); m.className = 'ct-m'; m.setAttribute('role', 'cell'); m.textContent = config.tableMeta[i] || ''
      row.append(b, v, sp, m)
      scroll.append(row)
      rows.push(row)
    }
    tableWrap.append(scroll)
    zone.append(tableWrap)

    function animateRows(entering) {
      rows.forEach((row, i) => {
        if (reduced()) return
        if (entering) animate(row, { opacity: [0, 1], y: [5, 0] }, { duration: 0.22, ease: [0.16, 1, 0.3, 1], delay: 0.08 + i * 0.018 })
        else animate(row, { opacity: 0, y: 5 }, { duration: 0.13, ease: 'easeIn' })
      })
    }

    let view = 'bar'
    let gen = 0
    let dots = []

    function rollNum(el, to) {
      const from = Number.parseFloat(el.textContent) || 0
      if (reduced()) { el.textContent = fmt(to); return }
      animate(from, to, { duration: 0.32, ease: [0.32, 0.72, 0, 1], onUpdate: (v) => (el.textContent = fmt(v)) })
    }

    function layoutTrend() {
      const zr = zone.getBoundingClientRect()
      lineLayer.setAttribute('viewBox', `0 0 ${zr.width} ${zr.height}`)
      const data = DATA.trend
      const pts = cols.map((c, i) => {
        const r = c.bar.getBoundingClientRect()
        const x = r.left + r.width / 2 - zr.left
        const y = zr.height - (data[i] / MAX) * zr.height
        return [x, Math.max(5, y)]
      })
      // 画线动画靠 dasharray：总长按点数近似
      trendLine.setAttribute('points', pts.map((p) => p.join(',')).join(' '))
      return pts
    }
    function clearDots() {
      dots.forEach((d) => d.remove())
      dots = []
    }
    function showTrend() {
      const pts = layoutTrend()
      clearDots()
      // dashoffset 动画用 pathLength=1 归一
      trendLine.setAttribute('pathLength', '1')
      if (reduced()) {
        trendLine.style.opacity = '1'
        trendLine.setAttribute('stroke-dasharray', '1')
        trendLine.setAttribute('stroke-dashoffset', '0')
        pts.forEach((pt) => {
          const dot = document.createElementNS(NS, 'circle')
          dot.setAttribute('cx', String(pt[0])); dot.setAttribute('cy', String(pt[1])); dot.setAttribute('r', '2.5')
          lineLayer.append(dot)
          dots.push(dot)
        })
        return
      }
      trendLine.style.opacity = '1'
      trendLine.setAttribute('stroke-dasharray', '1')
      trendLine.setAttribute('stroke-dashoffset', '1')
      animate(1, 0, {
        duration: 0.45, delay: 0.16, ease: [0.32, 0.72, 0, 1],
        onUpdate: (v) => trendLine.setAttribute('stroke-dashoffset', String(v)),
      })
      pts.forEach((pt, i) => {
        const dot = document.createElementNS(NS, 'circle')
        dot.setAttribute('cx', String(pt[0])); dot.setAttribute('cy', String(pt[1])); dot.setAttribute('r', '2.5')
        dot.style.opacity = '0'
        lineLayer.append(dot)
        dots.push(dot)
        animate(dot, { opacity: [0, 1] }, { duration: 0.15, delay: 0.16 + (i / (pts.length - 1)) * 0.4 })
      })
    }
    function hideTrend() {
      const myGen = gen
      if (reduced()) {
        trendLine.style.opacity = '0'
        trendLine.setAttribute('stroke-dashoffset', '1')
        clearDots()
        return
      }
      animate(trendLine, { opacity: 0 }, { duration: 0.13, ease: 'easeIn' }).then(() => {
        if (myGen === gen && view !== 'trend') trendLine.setAttribute('stroke-dashoffset', '1')
      })
      const old = dots
      dots = []
      old.forEach((d) => animate(d, { opacity: 0 }, { duration: 0.1 }).then(() => d.remove()))
    }

    async function applyView(next) {
      if (next === view) return
      view = next
      card.dataset.view = next
      const myGen = ++gen
      const tab = tabs.find((t) => t.dataset.view === next)
      zone.setAttribute('aria-label', `${chartTitle} · ${tab ? tab.textContent : ''}`)
      if (next !== 'trend') hideTrend()
      const data = DATA[next]
      const isTable = next === 'table'
      cols.forEach((c, i) => {
        const target = isTable ? 0.035 : data[i] / MAX
        if (reduced()) {
          c.bar.style.transform = `scaleY(${target})`
          c.val.style.opacity = '0'
          c.val.textContent = fmt(data[i])
          return
        }
        animate(c.bar, { scaleY: target }, { ...spring.toggle, delay: i * 0.03 })
        rollNum(c.val, data[i])
        animate(c.val, { opacity: 0, y: 5 }, { duration: 0.13, ease: 'easeIn' })
      })
      animateRows(isTable)
      tableWrap.inert = !isTable
      if (next === 'trend') {
        if (reduced()) showTrend()
        else {
          await wait(230)
          if (myGen === gen && view === 'trend') showTrend()
        }
      }
    }

    function select(tab) {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)))
      applyView(tab.dataset.view)
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab))
      tab.addEventListener('keydown', (e) => {
        let j = -1
        if (e.key === 'ArrowRight') j = (i + 1) % tabs.length
        else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length
        if (j >= 0) {
          e.preventDefault()
          tabs[j].focus()
          select(tabs[j])
        }
      })
    })

    // 内部分段的滑动选中块（不换 gooey-nav 是裁决例外）：initSeg 同源逻辑
    M.initSeg(seg)
    window.addEventListener('proto-touch', () => {
      requestAnimationFrame(() => {
        const thumb = seg.querySelector('.seg-thumb')
        const on = seg.querySelector('button[aria-selected="true"]')
        if (!thumb || !on || !on.offsetWidth) return
        thumb.style.transition = 'none'
        thumb.style.width = `${on.offsetWidth}px`
        thumb.style.transform = `translateX(${on.offsetLeft}px)`
      })
    })

    // 初始：柱状视图柱子依次长出
    card.dataset.view = 'bar'
    if (reduced()) {
      cols.forEach((c, i) => {
        c.bar.style.transform = `scaleY(${DATA.bar[i] / MAX})`
        c.val.textContent = fmt(DATA.bar[i])
      })
    } else {
      cols.forEach((c, i) => {
        rollNum(c.val, DATA.bar[i])
        animate(c.bar, { scaleY: DATA.bar[i] / MAX }, { ...spring.toggle, delay: 0.05 + i * 0.04 })
      })
    }
    return { select }
  }

  /* ── swim-pagination。initPager(wrap, { count, onPage })
     wrap 含 .pg-pages（内嵌 .pg-ind + N 个 .pg-num 由这里生成）与前后箭头按钮 */
  function initPager(wrap, { count, onPage = null, start = 0 } = {}) {
    const { animate } = window.Motion
    const pagesWrap = $('.pg-pages', wrap)
    pagesWrap.textContent = ''
    const ind = document.createElement('i')
    ind.className = 'pg-ind'
    pagesWrap.append(ind)
    const nums = []
    for (let i = 0; i < count; i += 1) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'pg-num'
      b.textContent = String(i + 1)
      b.setAttribute('aria-label', `第 ${i + 1} 页`)
      pagesWrap.append(b)
      nums.push(b)
    }
    const prev = $('.pg-arrow.prev', wrap)
    const next = $('.pg-arrow.next', wrap)
    if (prev && !prev.childElementCount) prev.append(icon('chevron-left'))
    if (next && !next.childElementCount) next.append(icon('chevron-right'))

    let cur = Math.min(start, count - 1)
    function placeInd() {
      ind.style.transform = `translateX(${nums[cur].offsetLeft}px)`
    }
    // 初始就位等一帧（字体加载影响宽度）
    requestAnimationFrame(placeInd)
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeInd)

    function sync() {
      nums.forEach((n, i) => {
        if (i === cur) n.setAttribute('aria-current', 'page')
        else n.removeAttribute('aria-current')
      })
      if (prev) prev.disabled = cur === 0
      if (next) next.disabled = cur === nums.length - 1
    }
    function go(to) {
      if (to === cur || to < 0 || to >= nums.length) return
      const from = cur
      cur = to
      const dir = to > from ? 1 : -1
      const start = nums[from].offsetLeft
      const target = nums[to].offsetLeft
      sync()
      if (reduced()) {
        ind.style.transform = `translateX(${target}px)`
      } else {
        animate(ind, { x: [start, target] }, spring.toggle)
        animate(ind, { y: [0, 5, 0] }, { duration: 0.42, ease: 'easeInOut', times: [0, 0.5, 1] })
        animate(ind, { scaleX: [1, 1.3, 1], scaleY: [1, 0.82, 1] }, { duration: 0.42, ease: 'easeInOut', times: [0, 0.45, 1] })
        const lo = Math.min(from, to)
        const hi = Math.max(from, to)
        const passed = nums.slice(lo + 1, hi)
        passed.forEach((n, k) => {
          animate(n, { x: [0, dir * 3, 0] }, { duration: 0.4, ease: [0.32, 0.72, 0, 1], times: [0, 0.45, 1], delay: 0.05 + k * 0.05 })
        })
      }
      if (onPage) onPage(to)
    }
    nums.forEach((n, i) => n.addEventListener('click', () => go(i)))
    if (prev) prev.addEventListener('click', () => go(cur - 1))
    if (next) next.addEventListener('click', () => go(cur + 1))
    window.addEventListener('proto-touch', placeInd)
    sync()
    return { go, current: () => cur }
  }

  /* ── ring-menu：行内扇环快捷操作。
     mountRing(row, items) — items: [{ icon, label, danger, angle, onClick }]
     与参考实现同逻辑；角度缺省按数量均布 20..160 下半环。 */
  function mountRing(row, itemDefs) {
    const { animate } = window.Motion
    const anchor = document.createElement('span')
    anchor.className = 'ring-anchor'
    const trigger = document.createElement('button')
    trigger.className = 'ring-trigger'
    trigger.type = 'button'
    trigger.setAttribute('aria-expanded', 'false')
    trigger.setAttribute('aria-haspopup', 'menu')
    trigger.setAttribute('aria-label', '快捷操作')
    trigger.append(icon('plus'))
    const menu = document.createElement('span')
    menu.className = 'ring-menu'
    menu.setAttribute('role', 'menu')
    menu.setAttribute('aria-label', '快捷操作')
    const spread = itemDefs.length > 1 ? 140 / (itemDefs.length - 1) : 0
    itemDefs.forEach((def, i) => {
      const b = document.createElement('button')
      b.className = 'ring-item'
      b.type = 'button'
      b.setAttribute('role', 'menuitem')
      b.dataset.angle = String(def.angle ?? 20 + spread * i)
      b.setAttribute('aria-label', def.label)
      b.tabIndex = -1
      b.append(icon(def.icon))
      const tip = document.createElement('span')
      tip.className = 'ring-tip'
      tip.setAttribute('aria-hidden', 'true')
      tip.textContent = def.label
      b.append(tip)
      menu.append(b)
    })
    anchor.append(trigger, menu)
    row.append(anchor)

    const RADIUS = 62
    const NEEDED = 120
    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
    const items = $$('.ring-item', anchor).map((el) => ({
      el,
      angle: Number(el.dataset.angle),
      p: 0,
      ctrl: null,
    }))

    let open = false
    let flipUp = false
    let openT = 0
    let closeT = 0
    let suppressReturn = false

    function measureFlip() {
      const host = row.closest('[data-ring-bounds]')
      const bounds = host ? host.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
      const tr = trigger.getBoundingClientRect()
      const lackBelow = tr.bottom + NEEDED > bounds.bottom
      const roomAbove = tr.top - NEEDED > bounds.top
      return lackBelow && roomAbove
    }
    function place(item) {
      const sign = flipUp ? -1 : 1
      const p = item.p
      const deg = -90 + (sign * item.angle + 90) * p
      const rad = RADIUS * Math.max(0, p)
      const a = (deg * Math.PI) / 180
      const x = Math.cos(a) * rad
      const y = Math.sin(a) * rad
      const s = 0.5 + 0.5 * clamp01(p)
      item.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(3)})`
      item.el.style.opacity = String(Math.min(1, Math.max(0, p) * 2.2))
    }
    function drive(item, to, opts) {
      if (item.ctrl) item.ctrl.stop()
      item.ctrl = animate(item.p, to, {
        ...opts,
        onUpdate: (v) => { item.p = v; place(item) },
      })
    }
    function show() {
      open = true
      flipUp = measureFlip()
      items.forEach((item) => item.el.classList.toggle('tip-above', flipUp))
      anchor.classList.add('open')
      row.classList.add('ring-open')
      trigger.setAttribute('aria-expanded', 'true')
      items.forEach((item, i) => {
        if (reduced()) {
          item.p = 1
          place(item)
          if (item.ctrl) item.ctrl.stop()
          item.ctrl = animate(item.el, { opacity: [0, 1] }, { duration: 0.15, delay: i * 0.02 })
        } else {
          drive(item, 1, { ...spring.toggle, delay: i * 0.025 })
        }
      })
    }
    function hide() {
      if (!open) return
      open = false
      trigger.setAttribute('aria-expanded', 'false')
      items.forEach((item, i) => {
        if (reduced()) {
          if (item.ctrl) item.ctrl.stop()
          item.ctrl = animate(item.el, { opacity: 0 }, { duration: 0.12 })
          item.ctrl.then(() => {
            if (!open) { item.p = 0; place(item) }
          })
        } else {
          const reverseDelay = (items.length - 1 - i) * 0.02
          drive(item, 0, { duration: 0.18, ease: [0.4, 0, 1, 1], delay: reverseDelay })
        }
      })
      wait(420).then(() => {
        if (!open) {
          anchor.classList.remove('open')
          row.classList.remove('ring-open')
        }
      })
      const inMenu = menu.contains(document.activeElement)
      if (inMenu && !suppressReturn) trigger.focus()
      suppressReturn = false
    }
    trigger.addEventListener('click', (e) => {
      if (open) hide()
      else {
        show()
        if (e.detail === 0 && items[0]) items[0].el.focus()
      }
    })
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (!open) show()
        items[e.key === 'ArrowUp' ? items.length - 1 : 0].el.focus()
      }
    })
    items.forEach((item, i) => {
      item.el.addEventListener('keydown', (e) => {
        let j = -1
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % items.length
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + items.length) % items.length
        else if (e.key === 'Home') j = 0
        else if (e.key === 'End') j = items.length - 1
        if (j >= 0) {
          e.preventDefault()
          items[j].el.focus()
        } else if (e.key === 'Tab') {
          suppressReturn = true
          hide()
        }
      })
    })
    items.forEach((item, i) => {
      item.el.addEventListener('click', () => {
        const def = itemDefs[i]
        item.el.classList.add('hit')
        setTimeout(() => item.el.classList.remove('hit'), 600)
        hide()
        if (def.onClick) def.onClick()
      })
    })
    // 悬浮意图开合（触屏关闭：点击开合）
    anchor.addEventListener('pointerover', (e) => {
      if (touchMode()) return
      if (anchor.contains(e.relatedTarget)) return
      clearTimeout(closeT)
      closeT = 0
      if (!open && !openT) openT = setTimeout(() => { openT = 0; show() }, 140)
    })
    anchor.addEventListener('pointerout', (e) => {
      if (touchMode()) return
      if (anchor.contains(e.relatedTarget)) return
      if (openT) { clearTimeout(openT); openT = 0 }
      if (open && !closeT) closeT = setTimeout(() => { closeT = 0; hide() }, 260)
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && open) hide()
    })
    document.addEventListener('pointerdown', (e) => {
      if (open && !anchor.contains(e.target)) hide()
    })
    window.addEventListener('proto-touch', () => {
      clearTimeout(openT); openT = 0
      clearTimeout(closeT); closeT = 0
      hide()
    })
    items.forEach((item) => place(item))
    return { show, hide }
  }

  /* ── bell-notify：铃铛 + 未读徽标。
     initBell(btn, { body, clapper, badge, onClick, mode }) mode: 'clear' 点击清零 | 'link' 点击只触发 onClick */
  function initBell(btn, { body, clapper, badge, onClick = null, mode = 'clear' } = {}) {
    const { animate } = window.Motion
    let unread = 0
    function updateLabel() {
      btn.setAttribute('aria-label', unread > 0 ? `通知，${unread} 条未读消息` : '通知，没有未读消息')
    }
    async function swing() {
      await animate(body, { rotate: 14 }, { duration: 0.09, ease: 'easeOut' })
      animate(body, { rotate: 0 }, { type: 'spring', visualDuration: 1.1, bounce: 0.62 })
      animate(clapper, { rotate: -8 }, { duration: 0.1, delay: 0.05, ease: 'easeOut' }).then(() =>
        animate(clapper, { rotate: 0 }, { type: 'spring', visualDuration: 1.2, bounce: 0.72 }),
      )
    }
    function showBadge(first) {
      badge.textContent = String(unread)
      if (reduced()) { badge.style.transform = 'scale(1)'; return }
      if (first) animate(badge, { scale: [0, 1] }, spring.pop)
      else animate(badge, { scale: [1, 1.22, 1] }, { duration: 0.28, ease: 'easeOut' })
    }
    function ring(n = 1) {
      const first = unread === 0
      unread += n
      updateLabel()
      showBadge(first)
      if (!reduced()) swing()
    }
    function clearAll() {
      if (unread === 0) {
        if (!reduced()) animate(body, { rotate: [0, 7, 0] }, { duration: 0.4, ease: 'easeInOut' })
        return
      }
      unread = 0
      updateLabel()
      if (reduced()) badge.style.transform = 'scale(0)'
      else {
        animate(badge, { scale: 0 }, { duration: 0.16, ease: 'easeIn' })
        animate(body, { rotate: [0, -6, 0] }, { duration: 0.42, ease: 'easeInOut' })
      }
    }
    btn.addEventListener('click', () => {
      if (mode === 'clear') clearAll()
      if (onClick) onClick()
    })
    updateLabel()
    return { ring, clearAll, count: () => unread, set(n) { unread = n; updateLabel(); if (n > 0) showBadge(true); else badge.style.transform = 'scale(0)' } }
  }

  /* ── number-reel：机械滚轮数字。
     makeReel(valueEl, { digits, initial, suffix }) → { set(n), roll() }
     与参考实现同逻辑：每位一条三圈数字带，进位级联 60ms。 */
  function makeReel(valueEl, { digits = 4, initial = 0, aria = null } = {}) {
    const { animate, motionValue } = window.Motion
    const ROW = 28 // 与 proto.css .reel-strip span 行高锁死，不可参数化
    valueEl.textContent = ''
    let balance = 0
    const pos = []
    const strips = []
    function makeStrip() {
      const strip = document.createElement('span')
      strip.className = 'reel-strip'
      strip.setAttribute('aria-hidden', 'true')
      for (let r = 0; r < 3; r++) {
        for (let d = 0; d < 10; d++) {
          const cell = document.createElement('span')
          cell.textContent = String(d)
          strip.append(cell)
        }
      }
      return strip
    }
    function digitAt(n, i) {
      return Math.floor(n / 10 ** i) % 10
    }
    for (let fromRight = 0; fromRight < digits; fromRight++) {
      const box = document.createElement('span')
      box.className = 'reel-digit'
      const strip = makeStrip()
      box.append(strip)
      valueEl.insertBefore(box, valueEl.firstChild)
      strips.unshift(strip)
      pos.unshift(10)
    }
    const srText = document.createElement('span')
    srText.className = 'vh'
    valueEl.append(srText)
    function updateAria() {
      srText.textContent = aria ? aria(balance) : String(balance)
    }
    const mvs = []
    const anims = []
    for (let s = 0; s < digits; s++) {
      const mv = motionValue(pos[s])
      mv.on('change', (v) => {
        strips[s].style.transform = `translateY(${(-v * ROW).toFixed(2)}px)`
      })
      mvs.push(mv)
      anims.push(null)
      strips[s].style.transform = `translateY(${-pos[s] * ROW}px)`
    }
    function normalize(s) {
      if (pos[s] >= 20) pos[s] -= 10
      else if (pos[s] < 10) pos[s] += 10
      mvs[s].set(pos[s])
    }
    function render(target, dir) {
      updateAria()
      for (let s = 0; s < digits; s++) {
        const fromRight = digits - 1 - s
        const now = ((pos[s] % 10) + 10) % 10
        const want = digitAt(target, fromRight)
        if (now === want) continue
        if (reduced()) {
          if (anims[s]) anims[s].stop()
          pos[s] = 10 + want
          mvs[s].set(pos[s])
          continue
        }
        const steps = (want - now + 10) % 10
        const dist = dir > 0 ? steps : steps - 10
        const to = pos[s] + dist
        pos[s] = to
        const delay = fromRight * 0.06
        if (anims[s]) anims[s].stop()
        anims[s] = animate(mvs[s], to, { ...spring.toggle, delay })
        anims[s].then(() => {
          if (pos[s] === to) normalize(s)
        })
      }
    }
    function set(n) {
      const target = Math.max(0, Math.min(10 ** digits - 1, Math.round(n)))
      if (target === balance) { updateAria(); return }
      const dir = target > balance ? 1 : -1
      balance = target
      render(target, dir)
    }
    /** 入场滚动：全位归零再滚到 initial（只滚一次的裁决由调用方保证） */
    function roll() {
      balance = initial
      for (let s = 0; s < digits; s++) {
        if (anims[s]) anims[s].stop()
        pos[s] = 10
        mvs[s].set(pos[s])
      }
      render(initial, 1)
    }
    updateAria()
    return { set, roll, value: () => balance }
  }

  /* ── touch-ripple：行内涟漪。rippleRow(row) 绑定一行（.tr-row） */
  function rippleRow(row) {
    const { animate } = window.Motion
    let rippling = false
    function rippleAt(px, py) {
      if (reduced() || rippling) return
      rippling = true
      const r = row.getBoundingClientRect()
      const x = px ?? r.width / 2
      const y = py ?? r.height / 2
      const reach = Math.max(
        Math.hypot(x, y), Math.hypot(r.width - x, y),
        Math.hypot(x, r.height - y), Math.hypot(r.width - x, r.height - y),
      )
      const size = Math.ceil(reach * 2)
      const dot = document.createElement('i')
      dot.className = 'ripple'
      dot.style.width = dot.style.height = `${size}px`
      dot.style.left = `${x - size / 2}px`
      dot.style.top = `${y - size / 2}px`
      row.append(dot)
      animate(dot, { scale: [0.02, 1] }, { duration: 0.45, ease: 'easeOut' }).then(() =>
        animate(dot, { opacity: [1, 0] }, { duration: 0.18, ease: 'easeOut' }).then(() => {
          dot.remove()
          rippling = false
        }),
      )
    }
    row.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return
      const r = row.getBoundingClientRect()
      rippleAt(e.clientX ? e.clientX - r.left : null, e.clientY ? e.clientY - r.top : null)
    })
    row.addEventListener('click', (e) => {
      if (e.detail === 0) rippleAt(null, null)
    })
  }

  /* ── tiered-button：台阶分档按钮。
     initTiered(btn, { tiers, onPick, start }) tiers: [{label, value, display}]
     点击升档、长按 600ms 归最低档——与参考实现同逻辑。 */
  function initTiered(btn, { tiers, onPick = null, start = 0 } = {}) {
    const { animate } = window.Motion
    const amount = $('.amount', btn)
    const steps = $$('.step', btn)
    const holdfill = $('.holdfill', btn)
    const live = document.createElement('span')
    live.className = 'vh'
    live.setAttribute('aria-live', 'polite')
    btn.append(live)

    let tier = start
    let holdTimer = 0
    let holdFired = false
    let holdAnim = null

    function labelFor() {
      return `当前${tiers[tier].label}，点击升档，长按回到最低档`
    }
    function fillSteps(n) {
      steps.forEach((step, i) => {
        const on = i < n
        const delay = reduced() ? 0 : i * 0.04
        setTimeout(() => {
          step.classList.toggle('on', on)
          if (!reduced()) animate(step, { scaleY: [0.55, 1] }, spring.toggle)
        }, delay * 1000)
      })
    }
    let rollSeq = 0
    async function rollAmount(to, up) {
      const seq = ++rollSeq
      live.textContent = `${tiers[tier].label} ${tiers[to].value}`
      if (reduced()) {
        amount.textContent = tiers[to].display
        return
      }
      const dir = up ? -1 : 1
      await animate(amount, { y: [0, dir * 9], opacity: [1, 0] }, { duration: 0.12, ease: [0.4, 0, 1, 1] })
      if (seq !== rollSeq) return
      amount.textContent = tiers[to].display
      animate(amount, { y: [dir * -9, 0], opacity: [0, 1] }, { duration: 0.18, ease: [0.16, 1, 0.3, 1] })
    }
    function nudge(up) {
      if (reduced()) return
      animate(btn, { y: [0, up ? -2 : 1.5, 0] }, { duration: 0.3, ease: [0.32, 0.72, 0, 1], times: [0, 0.45, 1] })
    }
    function setTier(to, up, fire = true) {
      tier = to
      btn.setAttribute('aria-label', labelFor())
      fillSteps(to + 1)
      rollAmount(to, up)
      nudge(up)
      if (fire && onPick) onPick(to, tiers[to])
    }
    function cycle() {
      const up = tier < tiers.length - 1
      setTier(up ? tier + 1 : 0, up)
    }
    function resetToLow() {
      if (tier === 0) {
        if (!reduced()) {
          steps.forEach((step, i) => {
            setTimeout(() => animate(step, { scaleY: [1, 0.5, 1] }, { duration: 0.22, ease: 'easeOut' }), i * 40)
          })
        }
        return
      }
      setTier(0, false)
    }
    function startHold(e) {
      if (e.button !== undefined && e.button !== 0) return
      holdFired = false
      if (!reduced()) {
        holdAnim = animate(holdfill, { scaleX: [holdfill._p || 0, 1] }, { duration: 0.6, ease: 'linear', onUpdate: (v) => (holdfill._p = v) })
      }
      holdTimer = setTimeout(() => {
        holdFired = true
        holdTimer = 0
        if (holdAnim) holdAnim.stop()
        holdfill._p = 0
        holdfill.style.transform = 'scaleX(0)'
        resetToLow()
      }, 600)
    }
    function cancelHold() {
      if (holdTimer) {
        clearTimeout(holdTimer)
        holdTimer = 0
      }
      if (holdAnim) {
        holdAnim.stop()
        holdAnim = null
        const from = holdfill._p || 0
        holdfill._p = 0
        if (!reduced() && from > 0) animate(holdfill, { scaleX: [from, 0] }, { duration: 0.15, onUpdate: (v) => (holdfill._p = v) })
        else holdfill.style.transform = 'scaleX(0)'
      }
    }
    btn.addEventListener('pointerdown', startHold)
    btn.addEventListener('pointerup', cancelHold)
    btn.addEventListener('pointercancel', cancelHold)
    btn.addEventListener('pointerleave', cancelHold)
    btn.addEventListener('click', () => {
      if (holdFired) { holdFired = false; return }
      cycle()
    })
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); cycle() }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setTier(tier > 0 ? tier - 1 : 0, false) }
    })
    // 初始就位
    amount.textContent = tiers[start].display
    fillSteps(start + 1)
    btn.setAttribute('aria-label', labelFor())
    return {
      set(i) { setTier(i, true, false) },
      current: () => tier,
    }
  }

  /* ── 初始化：主题/触屏/图标/goo 在 DOMContentLoaded 时自动就位 ── */
  function boot() {
    applyTheme()
    applyTouch()
    ensureGoo()
    hydrateIcons()
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }

  return {
    $, $$, reduced, icon, html, hydrateIcons, wait, nextFrame,
    spring, jelly, snap, stiff, M,
    setTheme, applyTheme, touchMode,
    loadState, saveState, resetState,
    mountDemoPill, toast,
    openOverlay, closeOverlay, closeTopOverlay,
    makeRouter, syncNav,
    initGooeyNav, initMenuMorph, initElasticSearch, initSlideConfirm,
    initElasticSwitch, initHeat, initChartTabs, initPager, mountRing,
    initBell, makeReel, rippleRow, initTiered,
  }
})()
