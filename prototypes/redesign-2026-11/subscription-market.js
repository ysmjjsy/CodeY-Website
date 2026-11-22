/* CodeGuys redesign prototype — subscription + token market interactions. */
;(function () {
  'use strict'

  /* ---------- Shared helpers ---------- */
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[character]
    })
  }

  function cny(value) {
    return '¥ ' + Number(value).toLocaleString('zh-CN')
  }

  function cny2(value) {
    return (
      '¥ ' +
      Number(value).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    )
  }

  function cnyRange(min, max) {
    return '¥ ' + (min === max ? min : min + '–' + max)
  }

  function rangeText(min, max, suffix) {
    return min === max ? min + suffix : min + '–' + max + suffix
  }

  function readoutRow(label, value, className) {
    return (
      '<div class="readout-row"><dt>' +
      label +
      '</dt><dd' +
      (className ? ' class="' + className + '"' : '') +
      '>' +
      value +
      '</dd></div>'
    )
  }

  function checkIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>'
  }

  function warningIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17.5h.01"/></svg>'
  }

  var BRAND_LABELS = {
    claude: 'Claude',
    gpt: 'GPT',
    gemini: 'Gemini',
    deepseek: 'DeepSeek',
    qwen: 'Qwen',
    open: '开源 / 其他',
  }

  function brandOf(model) {
    var name = String(model).toLowerCase()
    if (name.indexOf('claude') === 0) return 'claude'
    if (name.indexOf('gpt') === 0) return 'gpt'
    if (name.indexOf('gemini') === 0) return 'gemini'
    if (name.indexOf('deepseek') === 0) return 'deepseek'
    if (name.indexOf('qwen') === 0) return 'qwen'
    return 'open'
  }

  function brandLabel(key) {
    return BRAND_LABELS[key] || key
  }

  function fromPrice(pkg) {
    return Math.min.apply(
      null,
      pkg.skus.map(function (sku) {
        return sku.price
      })
    )
  }

  function minCredit(pkg) {
    return Math.min.apply(
      null,
      pkg.skus.map(function (sku) {
        return sku.credit
      })
    )
  }

  function maxCredit(pkg) {
    return Math.max.apply(
      null,
      pkg.skus.map(function (sku) {
        return sku.credit
      })
    )
  }

  function minDays(pkg) {
    return Math.min.apply(
      null,
      pkg.skus.map(function (sku) {
        return sku.days
      })
    )
  }

  function maxDays(pkg) {
    return Math.max.apply(
      null,
      pkg.skus.map(function (sku) {
        return sku.days
      })
    )
  }

  /* ---------- Subscription page ---------- */
  var subscriptionPlans = [
    {
      id: 'starter',
      code: 'STARTER',
      name: '入门版',
      subtitle: '个人开发与轻量调用',
      price: 49,
      days: 30,
      quota: 55,
      reset: '不重置',
      limit: '每人 1 次',
      featured: false,
    },
    {
      id: 'builder',
      code: 'BUILDER',
      name: '进阶版',
      subtitle: '日常开发与小项目',
      price: 199,
      days: 30,
      quota: 240,
      reset: '每月重置',
      limit: '每人 2 次',
      featured: true,
    },
    {
      id: 'studio',
      code: 'STUDIO',
      name: '团队版',
      subtitle: '团队与长周期项目',
      price: 499,
      days: 90,
      quota: 620,
      reset: '不重置',
      limit: '每人 1 次',
      featured: false,
    },
  ]

  var planState = { count: 3 }

  function initSubscription() {
    var grid = document.getElementById('plan-grid')
    if (!grid) return

    var compareBody = document.getElementById('compare-body')
    var purchaseDialog = document.getElementById('purchase-dialog')
    var purchaseBody = document.getElementById('purchase-body')
    var purchaseFoot = document.getElementById('purchase-foot')
    var purchaseTitle = document.getElementById('purchase-title')
    var purchaseSub = document.getElementById('purchase-sub')
    var purchasePlan = null

    function readPlanCount() {
      var params = new URLSearchParams(window.location.search)
      var value = Number(params.get('plans'))
      return value === 1 || value === 2 || value === 3 ? value : 3
    }

    function writePlanCount(count) {
      var url = new URL(window.location.href)
      if (count === 3) url.searchParams.delete('plans')
      else url.searchParams.set('plans', String(count))
      try {
        window.history.replaceState({}, '', url)
      } catch (error) {
        /* history may be unavailable on file:// */
      }
    }

    function activePlans() {
      if (planState.count === 1) return [subscriptionPlans[1]]
      return subscriptionPlans.slice(0, planState.count)
    }

    function planCardHtml(plan) {
      var featured = plan.featured ? ' is-featured' : ''
      var badge = plan.featured
        ? '<span class="tag tag-brand">推荐</span>'
        : ''
      var perDay = (plan.price / plan.days).toFixed(2)
      return (
        '<article class="plan-card' +
        featured +
        '">' +
        '<div class="plan-main">' +
        '<div class="plan-kicker"><span>PLAN ' +
        plan.code +
        '</span>' +
        badge +
        '</div>' +
        '<div><h3 class="plan-name">' +
        plan.name +
        '</h3><p class="plan-sub">' +
        plan.subtitle +
        '</p></div>' +
        '<div class="plan-price">' +
        '<span class="currency">¥</span>' +
        '<strong>' +
        plan.price +
        '</strong>' +
        '<span class="per">/ ' +
        plan.days +
        ' 天<span>≈ ¥ ' +
        perDay +
        ' / 天</span></span>' +
        '</div>' +
        '</div>' +
        '<div class="plan-side">' +
        '<dl class="plan-readout">' +
        readoutRow('计费周期', plan.days + ' 天') +
        readoutRow('包含额度', cny(plan.quota)) +
        readoutRow('额度重置', plan.reset) +
        readoutRow('每人限购', plan.limit) +
        '</dl>' +
        '<div class="plan-actions">' +
        '<button class="btn btn-primary btn-block" type="button" data-buy-plan="' +
        plan.id +
        '">选择方案 <span aria-hidden="true">→</span></button>' +
        '<span class="plan-note">余额或在线支付</span>' +
        '</div>' +
        '</div>' +
        '</article>'
      )
    }

    function compareRowHtml(plan) {
      return (
        '<tr>' +
        '<td class="plan-cell"><strong>' +
        plan.name +
        '</strong><span>' +
        plan.code +
        '</span></td>' +
        '<td class="num">' +
        cny(plan.price) +
        '</td>' +
        '<td class="num">' +
        plan.days +
        ' 天</td>' +
        '<td class="num">' +
        cny(plan.quota) +
        '</td>' +
        '<td>' +
        plan.reset +
        '</td>' +
        '<td>' +
        plan.limit +
        '</td>' +
        '<td><button class="btn btn-outline btn-sm" type="button" data-buy-plan="' +
        plan.id +
        '">选择</button></td>' +
        '</tr>'
      )
    }

    function renderPlans() {
      var plans = activePlans()
      grid.setAttribute('data-count', String(plans.length))
      grid.innerHTML = plans.map(planCardHtml).join('')
      compareBody.innerHTML = plans.map(compareRowHtml).join('')
      document.querySelectorAll('[data-plan-stat-count]').forEach(function (el) {
        el.textContent = String(plans.length)
      })
      document.querySelectorAll('[data-plan-count]').forEach(function (button) {
        var active =
          Number(button.getAttribute('data-plan-count')) === planState.count
        button.classList.toggle('active', active)
        button.setAttribute('aria-pressed', String(active))
      })
    }

    function purchaseHtml(plan) {
      var balance = 1280
      var remaining = Math.max(balance - plan.price, 0)
      return (
        '<div class="purchase-grid">' +
        '<div><div class="purchase-summary">' +
        '<div class="ledger-panel-head"><span>ORDER SUMMARY</span><span>' +
        plan.code +
        '</span></div>' +
        '<div class="purchase-plan-name">' +
        plan.name +
        '</div>' +
        '<p class="purchase-plan-sub">' +
        plan.subtitle +
        '</p>' +
        '<dl class="readout">' +
        readoutRow('计费周期', plan.days + ' 天') +
        readoutRow('包含额度', cny(plan.quota)) +
        readoutRow('额度重置', plan.reset) +
        readoutRow('每人限购', plan.limit) +
        '</dl>' +
        '<div class="purchase-total"><div><small>应付金额</small><strong>' +
        cny(plan.price) +
        '</strong></div><span class="tag tag-live">CNY</span></div>' +
        '</div></div>' +
        '<div>' +
        '<p class="payment-title">支付方式</p>' +
        '<div class="payment-options">' +
        '<label class="pay-option"><input type="radio" name="payment" value="balance" checked>' +
        '<span class="pay-option-body"><strong>平台余额</strong><span>当前余额 ' +
        cny2(balance) +
        ' · 支付后剩余 ' +
        cny2(remaining) +
        '</span></span><span class="tag tag-soft">即时</span></label>' +
        '<label class="pay-option"><input type="radio" name="payment" value="online">' +
        '<span class="pay-option-body"><strong>在线支付</strong><span>支付宝 / 微信支付 · 跳转第三方完成付款</span></span></label>' +
        '</div>' +
        '<p class="payment-note">额度入账后可在控制台查看扣减记录。</p>' +
        '</div>' +
        '</div>'
      )
    }

    function openPurchase(plan) {
      purchasePlan = plan
      purchaseTitle.textContent = '确认订阅'
      purchaseSub.textContent = '额度将在支付后立即入账'
      purchaseBody.innerHTML = purchaseHtml(plan)
      purchaseFoot.hidden = false
      var confirm = purchaseFoot.querySelector('[data-confirm-purchase]')
      if (confirm) confirm.textContent = '余额支付 · ' + cny(plan.price)
      purchaseDialog.showModal()
    }

    function confirmPurchase() {
      if (!purchasePlan) return
      var checked = purchaseBody.querySelector(
        'input[name="payment"]:checked'
      )
      var payment =
        checked && checked.value === 'online' ? '在线支付' : '平台余额'
      var plan = purchasePlan
      purchaseTitle.textContent = '订阅已开通'
      purchaseSub.textContent = '额度已进入订阅账本'
      purchaseBody.innerHTML =
        '<div class="dialog-success">' +
        '<span class="success-mark" aria-hidden="true">✓</span>' +
        '<p class="label plain">SUBSCRIPTION ACTIVE</p>' +
        '<h3>订阅已开通</h3>' +
        '<p class="success-sub">' +
        plan.name +
        ' · ' +
        plan.days +
        ' 天</p>' +
        '<dl class="readout success-readout">' +
        readoutRow('入账额度', cny(plan.quota)) +
        readoutRow('有效期', plan.days + ' 天') +
        readoutRow('订单号', 'SUB-20261119-0042') +
        readoutRow('支付方式', payment) +
        '</dl>' +
        '<div class="dialog-success-actions">' +
        '<a class="btn btn-primary" href="console.html">查看我的订阅</a>' +
        '<button class="btn btn-outline" type="button" data-close-purchase>完成</button>' +
        '</div>' +
        '</div>'
      purchaseFoot.hidden = true
      var done = purchaseBody.querySelector('[data-close-purchase]')
      if (done) done.focus()
    }

    purchaseBody.addEventListener('change', function (event) {
      var input = event.target
      if (!input.matches('input[name="payment"]')) return
      var confirm = purchaseFoot.querySelector('[data-confirm-purchase]')
      if (!confirm || !purchasePlan) return
      confirm.textContent =
        (input.value === 'balance' ? '余额支付' : '在线支付') +
        ' · ' +
        cny(purchasePlan.price)
    })

    purchaseDialog.addEventListener('close', function () {
      if (purchaseDialog.open) return
      purchasePlan = null
      purchaseFoot.hidden = false
      purchaseBody.innerHTML = ''
    })

    purchaseDialog.addEventListener('click', function (event) {
      if (event.target === purchaseDialog) purchaseDialog.close()
    })

    document.addEventListener('click', function (event) {
      var target = event.target

      var close = target.closest('[data-close-purchase]')
      if (close) {
        purchaseDialog.close()
        return
      }

      var confirm = target.closest('[data-confirm-purchase]')
      if (confirm) {
        confirmPurchase()
        return
      }

      var planButton = target.closest('[data-buy-plan]')
      if (planButton) {
        var plan = subscriptionPlans.find(function (item) {
          return item.id === planButton.getAttribute('data-buy-plan')
        })
        if (plan) openPurchase(plan)
        return
      }

      var demo = target.closest('[data-plan-count]')
      if (demo) {
        planState.count = Number(demo.getAttribute('data-plan-count'))
        writePlanCount(planState.count)
        renderPlans()
      }
    })

    planState.count = readPlanCount()
    renderPlans()
  }

  /* ---------- Token market page ---------- */
  var packages = [
    {
      id: 'claude-reasoning',
      title: 'Claude 推理月包',
      subtitle: '长上下文推理与代码审查',
      seller: 'Nebula Labs',
      verified: true,
      degraded: false,
      mark: 'CL',
      description: 'claude-sonnet-4.5 与 claude-opus-4.1 组合额度。',
      models: [
        { name: 'claude-sonnet-4.5', multiplier: 0.8 },
        { name: 'claude-opus-4.1', multiplier: 0.9 },
      ],
      skus: [
        { key: 'basic', title: '体验版', price: 49, credit: 60, days: 30 },
        { key: 'standard', title: '标准版', price: 199, credit: 250, days: 30 },
        { key: 'pro', title: '进阶版', price: 499, credit: 650, days: 60 },
      ],
    },
    {
      id: 'gpt-multimodal',
      title: 'GPT 多模态包',
      subtitle: '文本 + 图像混合调用',
      seller: 'Atlas Studio',
      verified: true,
      degraded: false,
      mark: 'GP',
      description: 'gpt-5.2 与 gpt-image 组合额度。',
      models: [
        { name: 'gpt-5.2', multiplier: 0.9 },
        { name: 'gpt-image', multiplier: 1 },
      ],
      skus: [
        { key: 'basic', title: '体验版', price: 99, credit: 120, days: 30 },
        { key: 'standard', title: '标准版', price: 349, credit: 450, days: 60 },
      ],
    },
    {
      id: 'deepseek-value',
      title: 'DeepSeek 高性价比包',
      subtitle: '日常问答与批量处理',
      seller: 'River AI',
      verified: true,
      degraded: false,
      mark: 'DS',
      description: 'deepseek-v4.1-flash 批量额度，按 token 计费。',
      models: [{ name: 'deepseek-v4.1-flash', multiplier: 0.75 }],
      skus: [
        { key: 'basic', title: '体验版', price: 19, credit: 25, days: 30 },
        { key: 'standard', title: '标准版', price: 59, credit: 80, days: 90 },
      ],
    },
    {
      id: 'qwen-code',
      title: 'Qwen 代码包',
      subtitle: '中文代码生成与补全',
      seller: 'CloudNine',
      verified: true,
      degraded: false,
      mark: 'QW',
      description: 'qwen3.8-coder 专用额度。',
      models: [{ name: 'qwen3.8-coder', multiplier: 0.8 }],
      skus: [
        { key: 'basic', title: '体验版', price: 39, credit: 50, days: 30 },
        { key: 'standard', title: '标准版', price: 89, credit: 120, days: 60 },
      ],
    },
    {
      id: 'gemini-long',
      title: 'Gemini 长上下文包',
      subtitle: '百万级上下文批处理',
      seller: 'Lumen Data',
      verified: true,
      degraded: false,
      mark: 'GM',
      description: 'gemini-3-pro 长上下文额度。',
      models: [{ name: 'gemini-3-pro', multiplier: 0.85 }],
      skus: [
        { key: 'basic', title: '体验版', price: 129, credit: 160, days: 45 },
        { key: 'standard', title: '标准版', price: 259, credit: 330, days: 90 },
      ],
    },
    {
      id: 'open-source-mix',
      title: '开源模型合集包',
      subtitle: 'Llama + Mistral 组合',
      seller: 'OpenForge',
      verified: true,
      degraded: true,
      mark: 'OF',
      description: 'llama-4.1 与 mistral-large 组合额度，部分模型降级。',
      models: [
        { name: 'llama-4.1', multiplier: 0.7 },
        { name: 'mistral-large', multiplier: 0.7 },
      ],
      skus: [
        { key: 'basic', title: '体验版', price: 29, credit: 40, days: 30 },
      ],
    },
    {
      id: 'gpt-mini',
      title: 'GPT-5 mini 轻量包',
      subtitle: '低延迟日常调用',
      seller: 'Indie Compute',
      verified: false,
      degraded: false,
      mark: 'IC',
      description: 'gpt-5-mini 轻量额度。',
      models: [{ name: 'gpt-5-mini', multiplier: 0.95 }],
      skus: [
        { key: 'basic', title: '体验版', price: 15, credit: 20, days: 30 },
        { key: 'standard', title: '标准版', price: 45, credit: 60, days: 30 },
      ],
    },
  ]

  var PRICE_OPTIONS = [
    { key: 'all', label: '全部价格' },
    { key: 'under50', label: '¥ 50 以下' },
    { key: '50to200', label: '¥ 50 – 200' },
    { key: 'over200', label: '¥ 200 以上' },
  ]

  var VALIDITY_OPTIONS = [
    { key: 'all', label: '全部有效期' },
    { key: '30', label: '30 天以上' },
    { key: '60', label: '60 天以上' },
    { key: '90', label: '90 天以上' },
  ]

  var BRAND_OPTIONS = [
    { key: 'claude', label: 'Claude' },
    { key: 'gpt', label: 'GPT' },
    { key: 'gemini', label: 'Gemini' },
    { key: 'deepseek', label: 'DeepSeek' },
    { key: 'qwen', label: 'Qwen' },
    { key: 'open', label: '开源 / 其他' },
  ]

  function initMarket() {
    var grid = document.getElementById('market-grid')
    if (!grid) return

    var ledger = document.getElementById('market-ledger')
    var ledgerBody = document.getElementById('market-ledger-body')
    var empty = document.getElementById('market-empty')
    var activeFilters = document.getElementById('active-filters')
    var filterDialog = document.getElementById('filter-dialog')
    var tradeDialog = document.getElementById('trade-dialog')
    var tradeBody = document.getElementById('trade-body')
    var tradeTitle = document.getElementById('trade-title')
    var tradeSub = document.getElementById('trade-sub')
    var currentTrade = null

    var state = {
      query: '',
      models: new Set(),
      price: 'all',
      validity: 'all',
      verifiedOnly: false,
      sort: 'newest',
      view: 'grid',
      demoCount: readDemoCount(),
    }

    function readDemoCount() {
      var params = new URLSearchParams(window.location.search)
      var value = Number(params.get('packages'))
      return value === 1 || value === 2 || value === 7 ? value : 7
    }

    function writeDemoCount(count) {
      var url = new URL(window.location.href)
      if (count === 7) url.searchParams.delete('packages')
      else url.searchParams.set('packages', String(count))
      try {
        window.history.replaceState({}, '', url)
      } catch (error) {
        /* history may be unavailable on file:// */
      }
    }

    function basePackages() {
      return state.demoCount < packages.length
        ? packages.slice(0, state.demoCount)
        : packages.slice()
    }

    function filteredPackages() {
      var list = basePackages()
      var query = state.query.trim().toLowerCase()

      if (query) {
        list = list.filter(function (pkg) {
          var haystack = [
            pkg.title,
            pkg.subtitle,
            pkg.description,
            pkg.seller,
            pkg.models
              .map(function (model) {
                return model.name
              })
              .join(' '),
          ]
            .join(' ')
            .toLowerCase()
          return haystack.indexOf(query) >= 0
        })
      }

      if (state.models.size > 0) {
        list = list.filter(function (pkg) {
          return pkg.models.some(function (model) {
            return state.models.has(brandOf(model.name))
          })
        })
      }

      if (state.price !== 'all') {
        list = list.filter(function (pkg) {
          var price = fromPrice(pkg)
          if (state.price === 'under50') return price < 50
          if (state.price === '50to200') return price >= 50 && price < 200
          if (state.price === 'over200') return price >= 200
          return true
        })
      }

      if (state.validity !== 'all') {
        list = list.filter(function (pkg) {
          return maxDays(pkg) >= Number(state.validity)
        })
      }

      if (state.verifiedOnly) {
        list = list.filter(function (pkg) {
          return pkg.verified
        })
      }

      if (state.sort === 'price') {
        list.sort(function (a, b) {
          return fromPrice(a) - fromPrice(b)
        })
      } else if (state.sort === 'credit') {
        list.sort(function (a, b) {
          return maxCredit(b) - maxCredit(a)
        })
      }

      return list
    }

    function packageCardHtml(pkg) {
      var badge = pkg.degraded
        ? '<span class="tag tag-warning">部分降级</span>'
        : pkg.verified
          ? '<span class="tag tag-verified"><span class="dot"></span>已认证</span>'
          : '<span class="tag">未认证</span>'
      var models = pkg.models
        .map(function (model) {
          return (
            '<div class="model-alloc"><span class="model-name">' +
            model.name +
            '</span><span class="model-mult">×' +
            model.multiplier +
            '</span></div>'
          )
        })
        .join('')
      return (
        '<article class="market-card">' +
        '<div class="market-card-top">' +
        '<span class="seller-mark">' +
        pkg.mark +
        '</span>' +
        '<div class="market-card-title"><strong>' +
        pkg.title +
        '</strong><span>' +
        pkg.subtitle +
        '</span></div>' +
        badge +
        '</div>' +
        '<p class="market-card-desc">' +
        pkg.description +
        '</p>' +
        '<div class="model-allocs">' +
        models +
        '</div>' +
        '<dl class="market-readout">' +
        '<div><dt>起价</dt><dd>' +
        cny(fromPrice(pkg)) +
        '</dd></div>' +
        '<div><dt>包含额度</dt><dd>' +
        cnyRange(minCredit(pkg), maxCredit(pkg)) +
        '</dd></div>' +
        '<div><dt>有效期</dt><dd>' +
        rangeText(minDays(pkg), maxDays(pkg), ' 天') +
        '</dd></div>' +
        '</dl>' +
        '<div class="market-card-foot">' +
        '<span class="seller">' +
        (pkg.verified ? checkIcon() : '') +
        '<span>' +
        pkg.seller +
        '</span></span>' +
        '<button class="btn btn-outline btn-sm" type="button" data-open-package="' +
        pkg.id +
        '">查看 →</button>' +
        '</div>' +
        '</article>'
      )
    }

    function ledgerRowHtml(pkg) {
      return (
        '<tr data-open-package="' +
        pkg.id +
        '">' +
        '<td><div class="pkg-cell"><span class="seller-mark">' +
        pkg.mark +
        '</span><div><strong>' +
        pkg.title +
        '</strong><span>' +
        pkg.subtitle +
        '</span></div></div></td>' +
        '<td><span class="seller-inline">' +
        (pkg.verified ? checkIcon() : '') +
        pkg.seller +
        '</span></td>' +
        '<td class="model-cell">' +
        pkg.models
          .map(function (model) {
            return model.name
          })
          .join('<br>') +
        '</td>' +
        '<td class="num">' +
        cny(fromPrice(pkg)) +
        '</td>' +
        '<td class="num">' +
        cnyRange(minCredit(pkg), maxCredit(pkg)) +
        '</td>' +
        '<td class="num">' +
        rangeText(minDays(pkg), maxDays(pkg), ' 天') +
        '</td>' +
        '<td class="row-action"><button class="btn btn-outline btn-sm" type="button" data-open-package="' +
        pkg.id +
        '">查看</button></td>' +
        '</tr>'
      )
    }

    function filterControlsHtml(index) {
      var base = basePackages()
      var brandHtml = BRAND_OPTIONS.map(function (brand) {
        var count = base.filter(function (pkg) {
          return pkg.models.some(function (model) {
            return brandOf(model.name) === brand.key
          })
        }).length
        var checked = state.models.has(brand.key)
        var disabled = count === 0 && !checked
        return (
          '<label class="filter-option"><input type="checkbox" data-facet="model" value="' +
          brand.key +
          '" data-focus-key="model-' +
          index +
          '-' +
          brand.key +
          '"' +
          (checked ? ' checked' : '') +
          (disabled ? ' disabled' : '') +
          '><span>' +
          brand.label +
          '</span><span class="count">' +
          count +
          '</span></label>'
        )
      }).join('')

      var priceHtml = PRICE_OPTIONS.map(function (option) {
        return (
          '<label class="filter-option"><input type="radio" name="price-' +
          index +
          '" data-facet="price" value="' +
          option.key +
          '" data-focus-key="price-' +
          index +
          '-' +
          option.key +
          '"' +
          (state.price === option.key ? ' checked' : '') +
          '><span>' +
          option.label +
          '</span></label>'
        )
      }).join('')

      var validityHtml = VALIDITY_OPTIONS.map(function (option) {
        return (
          '<label class="filter-option"><input type="radio" name="validity-' +
          index +
          '" data-facet="validity" value="' +
          option.key +
          '" data-focus-key="validity-' +
          index +
          '-' +
          option.key +
          '"' +
          (state.validity === option.key ? ' checked' : '') +
          '><span>' +
          option.label +
          '</span></label>'
        )
      }).join('')

      var verifiedCount = base.filter(function (pkg) {
        return pkg.verified
      }).length

      return (
        '<div class="filter-search"><div class="search">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input class="input" type="search" placeholder="搜索包、模型或卖家…" value="' +
        escapeHtml(state.query) +
        '" data-search-input data-focus-key="search-' +
        index +
        '" aria-label="搜索 Token 包">' +
        '</div></div>' +
        '<div class="filter-group"><h3>模型</h3>' +
        brandHtml +
        '</div>' +
        '<div class="filter-group"><h3>起价</h3>' +
        priceHtml +
        '</div>' +
        '<div class="filter-group"><h3>有效期</h3>' +
        validityHtml +
        '</div>' +
        '<div class="filter-group"><h3>卖家</h3>' +
        '<label class="filter-option"><input type="checkbox" data-facet="verified" data-focus-key="verified-' +
        index +
        '"' +
        (state.verifiedOnly ? ' checked' : '') +
        '><span>仅显示已认证卖家</span><span class="count">' +
        verifiedCount +
        '</span></label>' +
        '</div>' +
        '<div class="filter-reset"><button class="btn btn-outline btn-sm btn-block" type="button" data-reset-filters>清除筛选</button></div>'
      )
    }

    function renderFilterControls(preferredKey) {
      document.querySelectorAll('[data-filter-controls]').forEach(function (container) {
        var index = container.getAttribute('data-controls-index') || '0'
        container.innerHTML = filterControlsHtml(index)
      })
      if (preferredKey) {
        var target = document.querySelector(
          '[data-focus-key="' + preferredKey + '"]'
        )
        if (target) target.focus()
      }
    }

    function priceLabel(key) {
      var option = PRICE_OPTIONS.find(function (item) {
        return item.key === key
      })
      return option ? option.label : key
    }

    function renderActiveFilters() {
      var chips = []
      if (state.query.trim()) {
        chips.push({ key: 'query', label: '搜索 “' + state.query.trim() + '”' })
      }
      state.models.forEach(function (key) {
        chips.push({ key: 'model:' + key, label: brandLabel(key) })
      })
      if (state.price !== 'all') {
        chips.push({ key: 'price', label: priceLabel(state.price) })
      }
      if (state.validity !== 'all') {
        chips.push({
          key: 'validity',
          label: '有效期 ≥ ' + state.validity + ' 天',
        })
      }
      if (state.verifiedOnly) {
        chips.push({ key: 'verified', label: '仅已认证' })
      }

      activeFilters.hidden = chips.length === 0
      activeFilters.innerHTML = chips
        .map(function (chip) {
          return (
            '<span class="active-filter"><span>' +
            escapeHtml(chip.label) +
            '</span><button type="button" data-remove-filter="' +
            chip.key +
            '" aria-label="移除筛选：' +
            escapeHtml(chip.label) +
            '">×</button></span>'
          )
        })
        .join('')
    }

    function renderMarket() {
      var base = basePackages()
      var list = filteredPackages()
      var total = list.length

      document.querySelectorAll('[data-result-count]').forEach(function (el) {
        el.textContent = String(total)
      })
      document.querySelectorAll('[data-filter-result-count]').forEach(function (el) {
        el.textContent = String(total)
      })
      document.querySelectorAll('[data-total]').forEach(function (el) {
        el.textContent = String(total)
      })
      document.querySelectorAll('[data-empty-total]').forEach(function (el) {
        el.textContent = String(base.length)
      })
      var range = document.querySelector('[data-range]')
      if (range) range.textContent = total ? '1–' + total : '0'

      var uniqueModels = new Set()
      var multipliers = []
      base.forEach(function (pkg) {
        pkg.models.forEach(function (model) {
          uniqueModels.add(model.name)
          multipliers.push(model.multiplier)
        })
      })
      var bestDiscount = multipliers.length
        ? Math.floor(Math.min.apply(null, multipliers) * 10)
        : 0

      document.querySelectorAll('[data-market-stat="listings"]').forEach(function (el) {
        el.textContent = String(base.length)
      })
      document.querySelectorAll('[data-market-stat="verified"]').forEach(function (el) {
        el.textContent = String(
          base.filter(function (pkg) {
            return pkg.verified
          }).length
        )
      })
      document.querySelectorAll('[data-market-stat="models"]').forEach(function (el) {
        el.textContent = String(uniqueModels.size)
      })
      document.querySelectorAll('[data-market-stat="discount"]').forEach(function (el) {
        el.textContent = String(bestDiscount)
      })
      document.querySelectorAll('[data-market-listings]').forEach(function (el) {
        el.textContent = String(base.length)
      })
      document.querySelectorAll('[data-market-sellers]').forEach(function (el) {
        el.textContent = String(
          base.filter(function (pkg) {
            return pkg.verified
          }).length
        )
      })

      grid.setAttribute('data-count', String(Math.min(Math.max(total, 1), 3)))
      grid.innerHTML = list.map(packageCardHtml).join('')
      ledgerBody.innerHTML = list.map(ledgerRowHtml).join('')

      var showEmpty = total === 0
      grid.hidden = showEmpty || state.view !== 'grid'
      ledger.hidden = showEmpty || state.view !== 'ledger'
      empty.hidden = !showEmpty

      renderActiveFilters()

      document.querySelectorAll('[data-view]').forEach(function (button) {
        var active = button.getAttribute('data-view') === state.view
        button.classList.toggle('active', active)
        button.setAttribute('aria-pressed', String(active))
      })
      document.querySelectorAll('[data-sort]').forEach(function (button) {
        var active = button.getAttribute('data-sort') === state.sort
        button.classList.toggle('active', active)
        button.setAttribute('aria-pressed', String(active))
      })
      document.querySelectorAll('[data-package-demo]').forEach(function (button) {
        var active =
          Number(button.getAttribute('data-package-demo')) === state.demoCount
        button.classList.toggle('active', active)
        button.setAttribute('aria-pressed', String(active))
      })

      var activeCount = 0
      if (state.query.trim()) activeCount += 1
      activeCount += state.models.size
      if (state.price !== 'all') activeCount += 1
      if (state.validity !== 'all') activeCount += 1
      if (state.verifiedOnly) activeCount += 1
      document.querySelectorAll('[data-filter-badge]').forEach(function (el) {
        el.hidden = activeCount === 0
        el.textContent = String(activeCount)
      })
    }

    function rerenderControlsAndResults(preferredKey) {
      renderFilterControls(preferredKey)
      renderMarket()
    }

    function preferredSearchKey() {
      if (filterDialog.open) return 'search-1'
      return 'search-0'
    }

    function resetMarketState() {
      state.query = ''
      state.models.clear()
      state.price = 'all'
      state.validity = 'all'
      state.verifiedOnly = false
    }

    function resetMarketFilters(preferredKey) {
      resetMarketState()
      rerenderControlsAndResults(preferredKey)
      if (!preferredKey) {
        if (window.matchMedia('(max-width: 1100px)').matches) {
          var openButton = document.querySelector('[data-open-filters]')
          if (openButton) openButton.focus()
        } else {
          var search = document.querySelector('[data-focus-key="search-0"]')
          if (search) search.focus()
        }
      }
    }

    function removeFilter(key) {
      if (key === 'query') state.query = ''
      else if (key.indexOf('model:') === 0) state.models.delete(key.slice(6))
      else if (key === 'price') state.price = 'all'
      else if (key === 'validity') state.validity = 'all'
      else if (key === 'verified') state.verifiedOnly = false
      else return
      rerenderControlsAndResults(preferredSearchKey())
    }

    function skuOptionHtml(sku, selectedKey) {
      return (
        '<label class="sku-option">' +
        '<input type="radio" name="trade-sku" value="' +
        sku.key +
        '"' +
        (sku.key === selectedKey ? ' checked' : '') +
        '>' +
        '<span class="sku-option-body"><strong>' +
        sku.title +
        '</strong><span>额度 ' +
        cny(sku.credit) +
        ' · ' +
        sku.days +
        ' 天</span></span>' +
        '<span class="sku-price">' +
        cny(sku.price) +
        '</span></label>'
      )
    }

    function tradeHtml(pkg, sku) {
      var risk = pkg.degraded
        ? '<div class="risk-banner">' +
          warningIcon() +
          '<span>部分模型降级，其余模型仍可调用。</span></div>'
        : ''
      var riskCheck = pkg.degraded
        ? '<label class="risk-check"><input type="checkbox" data-risk-check> 我已了解部分模型降级。</label>'
        : ''

      return (
        '<div class="trade-grid">' +
        '<div class="trade-left">' +
        '<section class="trade-section"><h3>适用模型</h3><div class="trade-model-table">' +
        '<div class="trade-model-row is-head"><span>模型</span><span>计费倍率</span></div>' +
        pkg.models
          .map(function (model) {
            return (
              '<div class="trade-model-row"><span>' +
              model.name +
              '</span><span class="mult">×' +
              model.multiplier +
              '</span></div>'
            )
          })
          .join('') +
        '</div></section>' +
        '<section class="trade-section"><h3>交易信息</h3><dl class="readout trade-terms">' +
        readoutRow('入账额度', '<span data-trade-credit>' + cny(sku.credit) + '</span>') +
        readoutRow('有效期', '<span data-trade-validity>' + sku.days + ' 天</span>') +
        readoutRow('结算方式', '平台托管') +
        '</dl></section>' +
        risk +
        '</div>' +
        '<div class="trade-right"><div class="trade-ticket">' +
        '<div class="trade-ticket-head"><span>购买票据 / ORDER</span><span>' +
        pkg.id.toUpperCase() +
        '</span></div>' +
        '<div class="trade-ticket-body">' +
        '<div class="verify-banner">' +
        checkIcon() +
        '<span>已实名认证 · 可购买</span></div>' +
        '<div class="sku-list">' +
        pkg.skus
          .map(function (item) {
            return skuOptionHtml(item, sku.key)
          })
          .join('') +
        '</div>' +
        '<div class="trade-total"><div><small>应付金额</small><strong data-trade-total>' +
        cny(sku.price) +
        '</strong></div><span class="tag tag-live">余额支付</span></div>' +
        riskCheck +
        '<button class="btn btn-primary btn-block" type="button" data-buy-package="' +
        pkg.id +
        '"' +
        (pkg.degraded ? ' disabled' : '') +
        ' data-buy-label>余额支付 · ' +
        cny(sku.price) +
        '</button>' +
        '<p class="plan-note">购买后额度即时入账，独立记账。</p>' +
        '</div></div></div>' +
        '</div>'
      )
    }

    function openTradeDialog(id) {
      var pkg = packages.find(function (item) {
        return item.id === id
      })
      if (!pkg) return
      var sku = pkg.skus[0]
      currentTrade = { pkg: pkg, skuKey: sku.key }
      tradeTitle.textContent = pkg.title
      tradeSub.textContent =
        pkg.seller +
        ' · ' +
        (pkg.verified ? '已认证卖家' : '未认证卖家') +
        ' · ' +
        (pkg.degraded ? '部分模型降级' : '正常在售')
      tradeBody.innerHTML = tradeHtml(pkg, sku)
      tradeDialog.showModal()
    }

    function updateTradeSelection(key) {
      if (!currentTrade) return
      var sku = currentTrade.pkg.skus.find(function (item) {
        return item.key === key
      })
      if (!sku) return
      currentTrade.skuKey = key
      var total = tradeBody.querySelector('[data-trade-total]')
      var validity = tradeBody.querySelector('[data-trade-validity]')
      var credit = tradeBody.querySelector('[data-trade-credit]')
      var buy = tradeBody.querySelector('[data-buy-package]')
      if (total) total.textContent = cny(sku.price)
      if (validity) validity.textContent = sku.days + ' 天'
      if (credit) credit.textContent = cny(sku.credit)
      if (buy) buy.textContent = '余额支付 · ' + cny(sku.price)
    }

    function buyCurrentPackage() {
      if (!currentTrade) return
      var pkg = currentTrade.pkg
      var sku = pkg.skus.find(function (item) {
        return item.key === currentTrade.skuKey
      })
      if (!sku) return
      tradeTitle.textContent = '购买成功'
      tradeSub.textContent = '额度已进入包内账本'
      tradeBody.innerHTML =
        '<div class="dialog-success">' +
        '<span class="success-mark" aria-hidden="true">✓</span>' +
        '<p class="label plain">ORDER FILLED</p>' +
        '<h3>购买成功</h3>' +
        '<p class="success-sub">' +
        pkg.title +
        ' · ' +
        sku.title +
        '</p>' +
        '<dl class="readout success-readout">' +
        readoutRow('入账额度', cny(sku.credit)) +
        readoutRow('有效期', sku.days + ' 天') +
        readoutRow('订单号', 'PKG-20261119-0186') +
        readoutRow('支付方式', '平台余额') +
        '</dl>' +
        '<div class="dialog-success-actions">' +
        '<a class="btn btn-primary" href="console.html">查看我的额度</a>' +
        '<button class="btn btn-outline" type="button" data-close-trade>完成</button>' +
        '</div>' +
        '</div>'
      var done = tradeBody.querySelector('[data-close-trade]')
      if (done) done.focus()
    }

    document.addEventListener('input', function (event) {
      if (!event.target.matches('[data-search-input]')) return
      state.query = event.target.value
      document.querySelectorAll('[data-search-input]').forEach(function (input) {
        if (input !== event.target) input.value = state.query
      })
      renderMarket()
    })

    document.addEventListener('change', function (event) {
      var target = event.target

      if (target.matches('[data-risk-check]')) {
        var buy = tradeBody.querySelector('[data-buy-package]')
        if (buy) buy.disabled = !target.checked
        return
      }

      if (target.matches('input[name="trade-sku"]')) {
        updateTradeSelection(target.value)
        return
      }

      var facet = target.getAttribute('data-facet')
      if (!facet) return

      if (facet === 'model') {
        if (target.checked) state.models.add(target.value)
        else state.models.delete(target.value)
      } else if (facet === 'price') {
        state.price = target.value
      } else if (facet === 'validity') {
        state.validity = target.value
      } else if (facet === 'verified') {
        state.verifiedOnly = target.checked
      } else {
        return
      }

      rerenderControlsAndResults(target.getAttribute('data-focus-key'))
    })

    document.addEventListener('click', function (event) {
      var target = event.target

      var sort = target.closest('[data-sort]')
      if (sort) {
        state.sort = sort.getAttribute('data-sort')
        renderMarket()
        return
      }

      var view = target.closest('[data-view]')
      if (view) {
        state.view = view.getAttribute('data-view')
        renderMarket()
        return
      }

      var demo = target.closest('[data-package-demo]')
      if (demo) {
        state.demoCount = Number(demo.getAttribute('data-package-demo'))
        writeDemoCount(state.demoCount)
        renderFilterControls()
        renderMarket()
        return
      }

      var openFilters = target.closest('[data-open-filters]')
      if (openFilters) {
        filterDialog.showModal()
        return
      }

      var closeFilters = target.closest('[data-close-filters]')
      if (closeFilters) {
        filterDialog.close()
        return
      }

      var reset = target.closest('[data-reset-filters]')
      if (reset) {
        var container = reset.closest('[data-filter-controls]')
        var index = container
          ? container.getAttribute('data-controls-index')
          : null
        resetMarketFilters(index ? 'search-' + index : null)
        return
      }

      var remove = target.closest('[data-remove-filter]')
      if (remove) {
        removeFilter(remove.getAttribute('data-remove-filter'))
        return
      }

      var suggest = target.closest('[data-suggest-query]')
      if (suggest) {
        resetMarketState()
        state.query = suggest.getAttribute('data-suggest-query')
        rerenderControlsAndResults(preferredSearchKey())
        return
      }

      var openPackage = target.closest('[data-open-package]')
      if (openPackage) {
        openTradeDialog(openPackage.getAttribute('data-open-package'))
        return
      }

      var closeTrade = target.closest('[data-close-trade]')
      if (closeTrade) {
        tradeDialog.close()
        return
      }

      var buy = target.closest('[data-buy-package]')
      if (buy) {
        if (buy.disabled) return
        buyCurrentPackage()
      }
    })

    filterDialog.addEventListener('click', function (event) {
      if (event.target === filterDialog) filterDialog.close()
    })

    tradeDialog.addEventListener('click', function (event) {
      if (event.target === tradeDialog) tradeDialog.close()
    })

    tradeDialog.addEventListener('close', function () {
      if (tradeDialog.open) return
      currentTrade = null
      tradeTitle.textContent = 'Token 包详情'
      tradeSub.textContent = '选择额度并确认交易信息'
      tradeBody.innerHTML = ''
    })

    renderFilterControls()
    renderMarket()
  }

  initSubscription()
  initMarket()
})()
