/* CodeGuys redesign prototype — shared interactions (not production code). */
;(function () {
  'use strict'

  /* ---------- Theme ---------- */
  var STORAGE_KEY = 'cg-redesign-theme'
  var root = document.documentElement

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch (error) {
      /* storage may be unavailable in private mode */
    }
  }

  try {
    var saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') {
      root.setAttribute('data-theme', saved)
    }
  } catch (error) {
    /* ignore */
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
      applyTheme(next)
    })
  })

  /* ---------- Exchange scene route cycling ---------- */
  var packet = document.getElementById('packet-main')
  var routePaths = Array.prototype.slice.call(
    document.querySelectorAll('.signal-path[data-route]')
  )
  var routeCoords = [
    'M85 75 266 129 316 142',
    'M55 182 247 162 314 151',
    'M98 284 275 196 324 165'
  ]
  var readout = document.querySelector('.scene-readout > span:nth-child(2)')
  var readoutNames = [
    'CLAUDE SONNET 4.5 / CONNECTED',
    'GPT-5.2 / CONNECTED',
    'DEEPSEEK V4.1 / CONNECTED'
  ]

  if (routePaths.length > 0 && packet) {
    var activeRoute = 0
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduced) {
      setInterval(function () {
        activeRoute = (activeRoute + 1) % routePaths.length
        routePaths.forEach(function (path, index) {
          path.classList.toggle('is-active', index === activeRoute)
        })
        packet.setAttribute('path', routeCoords[activeRoute])
        try {
          packet.beginElement()
        } catch (error) {
          /* SMIL may be unsupported */
        }
        if (readout) readout.textContent = readoutNames[activeRoute]
      }, 3600)
    }
  }

  /* ---------- Segmented controls ---------- */
  document.querySelectorAll('.segmented').forEach(function (group) {
    group.addEventListener('click', function (event) {
      var button = event.target.closest('button')
      if (!button || !group.contains(button)) return
      group.querySelectorAll('button').forEach(function (item) {
        item.classList.toggle('active', item === button)
      })
    })
  })

  /* ---------- Market / pricing filtering ---------- */
  var chips = Array.prototype.slice.call(
    document.querySelectorAll('[data-filter]')
  )
  var search = document.querySelector('[data-filter-search]')
  var items = Array.prototype.slice.call(
    document.querySelectorAll('[data-filter-item]')
  )
  var countLabel = document.querySelector('[data-filter-count]')
  var activeFilter = 'all'

  function applyFilters() {
    var query = (search && search.value ? search.value : '').trim().toLowerCase()
    var visible = 0
    items.forEach(function (item) {
      var tags = (item.getAttribute('data-tags') || '').split(' ')
      var inCategory = activeFilter === 'all' || tags.indexOf(activeFilter) >= 0
      var inQuery = !query || item.textContent.toLowerCase().indexOf(query) >= 0
      var show = inCategory && inQuery
      item.hidden = !show
      if (show) visible += 1
    })
    if (countLabel) countLabel.textContent = String(visible)
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      activeFilter = chip.getAttribute('data-filter')
      chips.forEach(function (item) {
        item.classList.toggle('active', item === chip)
      })
      applyFilters()
    })
  })
  if (search) {
    search.addEventListener('input', applyFilters)
  }
  if (items.length > 0) {
    applyFilters()
  }

  /* ---------- Prototype page nav highlight ---------- */
  var current = window.location.pathname.split('/').pop() || 'index.html'
  document.querySelectorAll('.proto-nav a').forEach(function (link) {
    var target = link.getAttribute('href')
    if (target === current) link.classList.add('active')
  })
})()
