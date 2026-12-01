// flows 流程线框页共用脚本。
// 线框是静态骨架，不依赖 motion 引擎；本文件只管主题滑杆。
;(() => {
  const root = document.documentElement
  const $ = (sel, el = document) => el.querySelector(sel)
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)]

  const THEME_KEY = 'cg-ui-theme'
  let mode = 'system'
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') mode = saved
  } catch (e) { /* file:// 下部分浏览器禁用存储，静默退回 system */ }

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

  const seg = document.getElementById('themeSeg')
  if (seg) {
    seg.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-mode]')
      if (!btn) return
      mode = btn.getAttribute('data-mode')
      try { window.localStorage.setItem(THEME_KEY, mode) } catch (e) { /* 忽略 */ }
      applyTheme()
    })
  }
  if (themeMql.addEventListener) {
    themeMql.addEventListener('change', () => { if (mode === 'system') applyTheme() })
  }
  applyTheme()
})()
