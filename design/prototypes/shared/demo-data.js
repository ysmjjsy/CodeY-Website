// 演示宇宙：四条流程共用的业务数据与演示状态。
// 叙事主线：goya 的钱包从 ¥96 起步（买不起 ¥128 标准档 → 触发余额不足分支）；
// 充值 ¥200 实付 ¥194 到 ¥296？不对——实付 ¥194 到账 ¥200：96+200=¥296。
// 购买 ¥128 后剩 ¥168。数字链：96 → 296 → 168。
window.DEMO = (() => {
  const PROTO = window.PROTO

  /* ── 状态：跨页共享，file:// 下 localStorage 可能禁用（proto 已退内存） ── */
  const DEFAULT_STATE = {
    realname: 'none', // none | pending | verified
    balance: 96,
    recharges: [], // { id, amount, paid, bonus, time }
    sku: 'std', // 用户在交易票里选的档
    purchased: false, // 是否已购 #12
    purchaseTime: null,
    keys: [], // 流程里新建的 key
    packages: [], // 已购包实例（purchase 成功后写入）
    onboarded: false, // onboarding 是否走到完成
    keyRevealed: {}, // keyId → true 表示已展示过完整密钥
    notifications: 0,
    offline: false, // mobile-remote 演示离线开关
    consents: { risk: false, noRefund: false, honest: false },
    usageMuted: false,
    paired: false, // mobile-remote 是否已配对
    deviceName: '', // 本机在遥控体系里的名字
    outbox: [], // { id, kind, text, time }
    decisions: {}, // approvalKey → 'allowed' | 'rejected' | 'desktop'
    qa: {}, // 答问 id → 选项 id
  }
  function load() {
    // file:// 下所有原型页共享同一 localStorage 源：旧版本页面存的状态可能缺新字段，
    // 以 DEFAULT_STATE 为底合并，保证任何时期的存档都能启动（演示 schema 演进保护）
    const base = JSON.parse(JSON.stringify(DEFAULT_STATE))
    const stored = PROTO.loadState()
    if (stored && typeof stored === 'object') Object.assign(base, stored)
    return base
  }
  function save(state) {
    PROTO.saveState(state)
  }
  function update(mutate) {
    const s = load()
    mutate(s)
    save(s)
    return s
  }

  /* ── 市场列表：#12 文本畅享包是叙事主角，其余构成货架 ── */
  const PACKAGES = [
    {
      id: 12, name: '文本畅享包', seller: '渠道老王', certified: true,
      blurb: 'gpt-5.2 与 claude-opus 全家桶，平台价八折，长任务省心',
      models: ['gpt-5.2', 'claude-opus-5-5', '+6'], group: 'pkg:12',
      multiplier: '平台价 80%', tokensWan: 500, price: 128, days: 90,
      skus: [
        { id: 'std', name: '标准档', tokensWan: 500, price: 128, days: 90 },
        { id: 'pro', name: '进阶档', tokensWan: 1200, price: 268, days: 90 },
      ],
      sold: 2831, rating: 4.9, hot: true,
    },
    {
      id: 31, name: '代码急救包', seller: '深海计算', certified: true,
      blurb: '主打 claude-opus 长上下文重构，附 gpt-5.2 兜底',
      models: ['claude-opus-5-5', 'gpt-5.2'], group: 'pkg:31',
      multiplier: '平台价 85%', tokensWan: 300, price: 96, days: 30, sold: 912, rating: 4.7,
    },
    {
      id: 8, name: '轻量体验包', seller: '新星坊', certified: false,
      blurb: '入门尝鲜，gpt-5-mini 不限速小额体验',
      models: ['gpt-5-mini', '+2'], group: 'pkg:8',
      multiplier: '平台价 95%', tokensWan: 80, price: 19, days: 30, sold: 6204, rating: 4.5,
    },
    {
      id: 45, name: '视觉创作包', seller: '像素仓库', certified: true,
      blurb: '图像生成专项，seedream 与 gpt-image 双引擎',
      models: ['seedream-4', 'gpt-image-1'], group: 'pkg:45',
      multiplier: '平台价 88%', tokensWan: 150, price: 66, days: 60, sold: 1207, rating: 4.8,
    },
    {
      id: 19, name: '深度研究包', seller: '渠道老王', certified: true,
      blurb: 'o3 与 gemini-3-pro 推理双雄，检索分析重负载',
      models: ['o3', 'gemini-3-pro', '+1'], group: 'pkg:19',
      multiplier: '平台价 82%', tokensWan: 600, price: 228, days: 90, sold: 486, rating: 4.9,
    },
    {
      id: 27, name: '长夜写作包', seller: '文枢社', certified: false,
      blurb: 'claude-opus 长篇写作专线，夜间低谷价',
      models: ['claude-opus-5-5'], group: 'pkg:27',
      multiplier: '平台价 78%', tokensWan: 400, price: 108, days: 45, sold: 774, rating: 4.6,
    },
    {
      id: 52, name: '音视频转写包', seller: '深海计算', certified: true,
      blurb: 'whisper 与 gemini 音频理解，按分钟计量',
      models: ['whisper-1', 'gemini-3-flash'], group: 'pkg:52',
      multiplier: '平台价 90%', tokensWan: 120, price: 45, days: 60, sold: 358, rating: 4.4,
    },
    {
      id: 66, name: '全家桶月卡', seller: '像素仓库', certified: true,
      blurb: '18 个主流模型一价全包，重度用户首选',
      models: ['gpt-5.2', 'claude-opus-5-5', 'gemini-3-pro', '+15'], group: 'pkg:66',
      multiplier: '平台价 75%', tokensWan: 2000, price: 598, days: 30, sold: 193, rating: 4.8, hot: true,
    },
    {
      id: 71, name: '嵌入向量包', seller: '新星坊', certified: false,
      blurb: 'text-embedding 系列批量入库专用',
      models: ['text-embedding-4', '+2'], group: 'pkg:71',
      multiplier: '平台价 92%', tokensWan: 500, price: 38, days: 90, sold: 542, rating: 4.3,
    },
    {
      id: 83, name: '智能体开发包', seller: '渠道老王', certified: true,
      blurb: '面向 CodeY 用户，工具调用倍率优化',
      models: ['gpt-5.2', 'claude-opus-5-5', '+4'], group: 'pkg:83',
      multiplier: '平台价 80%', tokensWan: 800, price: 218, days: 90, sold: 689, rating: 4.9, hot: true,
    },
    {
      id: 90, name: '备用兜底包', seller: '文枢社', certified: false,
      blurb: '多渠道冗余，主渠道波动时自动切换',
      models: ['gpt-5-mini', '+5'], group: 'pkg:90',
      multiplier: '平台价 96%', tokensWan: 200, price: 52, days: 180, sold: 431, rating: 4.2,
    },
    {
      id: 97, name: '推理冲刺包', seller: '深海计算', certified: true,
      blurb: 'o3-pro 深度推理短冲刺，72 小时有效',
      models: ['o3-pro'], group: 'pkg:97',
      multiplier: '平台价 86%', tokensWan: 60, price: 88, days: 3, sold: 156, rating: 4.7,
    },
    {
      id: 104, name: '长文档分析包', seller: '文枢社', certified: true,
      blurb: '百万级上下文精读，合同论文财报通吃',
      models: ['gemini-3-pro', 'claude-opus-5-5'], group: 'pkg:104',
      multiplier: '平台价 84%', tokensWan: 900, price: 198, days: 60, sold: 264, rating: 4.8,
    },
    {
      id: 118, name: '客服机器人包', seller: '新星坊', certified: false,
      blurb: '高并发小模型池，问答场景成本最优',
      models: ['gpt-5-mini', '+3'], group: 'pkg:118',
      multiplier: '平台价 90%', tokensWan: 300, price: 42, days: 90, sold: 1102, rating: 4.3,
    },
    {
      id: 125, name: '翻译专线包', seller: '像素仓库', certified: true,
      blurb: '七语互译专项，术语一致性调优',
      models: ['gpt-5.2', 'gemini-3-flash'], group: 'pkg:125',
      multiplier: '平台价 87%', tokensWan: 260, price: 58, days: 90, sold: 388, rating: 4.6,
    },
    {
      id: 133, name: '数据清洗包', seller: '深海计算', certified: true,
      blurb: '结构化抽取与清洗批量管线专用',
      models: ['gpt-5-mini', '+2'], group: 'pkg:133',
      multiplier: '平台价 93%', tokensWan: 800, price: 76, days: 120, sold: 197, rating: 4.5,
    },
    {
      id: 140, name: '安全审计包', seller: '渠道老王', certified: true,
      blurb: '代码审计与漏洞分析，opus 深度推理专线',
      models: ['claude-opus-5-5', 'gpt-5.2'], group: 'pkg:140',
      multiplier: '平台价 85%', tokensWan: 450, price: 168, days: 90, sold: 143, rating: 4.9,
    },
    {
      id: 156, name: '教学辅导包', seller: '文枢社', certified: false,
      blurb: '解题讲题场景，耐心模式系统提示预置',
      models: ['gpt-5.2', '+2'], group: 'pkg:156',
      multiplier: '平台价 95%', tokensWan: 100, price: 25, days: 30, sold: 856, rating: 4.1,
    },
  ]

  /* ── 密钥：种子一把默认密钥（像用了几天的真实账户），流程中新建的追加 ── */
  const SEED_KEYS = [
    {
      id: 'seed-1', name: '默认密钥', source: 'seed',
      masked: 'sk-····················Kx9f',
      full: 'sk-cg7f2a91be04d6c8f1a3b5e7d9c0Kx9f',
      group: 'default', groupLabel: '默认分组', unlimited: false,
      quotaUsedWan: 12.4, quotaTotalWan: 50, createdAgo: '6 天前',
    },
  ]

  /* ── 控制台用量：确定性伪随机（验收可复现），16×7 天 ── */
  function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const rnd = mulberry32(20261201)
  const HEAT_SERIES = Array.from({ length: 112 }, (_, i) => {
    const dow = i % 7
    const weekend = dow === 5 || dow === 6 ? 0.35 : 1
    const wave = 0.55 + 0.45 * Math.sin(i / 9.5)
    const noise = rnd()
    const v = 2.2 * wave * weekend + noise * 3.4
    return Math.round(v * 10) / 10 // 万 tokens/天
  })
  const WEEK_LABELS = ['11/24', '11/25', '11/26', '11/27', '11/28', '11/29', '11/30']
  const CHART_7D = {
    labels: WEEK_LABELS,
    bar: [3.1, 4.8, 2.6, 5.9, 4.2, 1.8, 2.9],
    trend: [2.8, 4.1, 3.3, 5.2, 4.6, 2.4, 3.5],
    tableMeta: ['gpt-5.2 为主', 'opus 长任务×2', '低谷日', '峰值 · 重构冲刺', 'opus 长任务×1', '周末', '周末'],
  }
  const CHART_FLOW = {
    labels: WEEK_LABELS,
    bar: [1.2, 2.6, 1.1, 3.4, 2.2, 0.8, 1.5],
    trend: [1.5, 2.2, 1.6, 3.0, 2.5, 1.1, 1.8],
    tableMeta: ['claude-opus', 'claude-opus', 'gpt-5.2', 'claude-opus', 'gemini-3-pro', 'gpt-5.2', 'gpt-5.2'],
  }
  const CHART_USERS = {
    labels: WEEK_LABELS,
    bar: [1, 2, 1, 3, 2, 1, 1],
    trend: [1, 1, 2, 2, 3, 1, 2],
    tableMeta: ['仅自己', '同事体验', '仅自己', '团队评审', '同事体验', '周末', '仅自己'],
  }

  /* ── 日志：连续表式，含错误行与退行 ── */
  const LOGS = [
    { time: '21:04:12', model: 'gpt-5.2', tokens: 1842, cost: 0.42, status: 'ok', key: '默认密钥', latency: '1.2s' },
    { time: '20:58:47', model: 'claude-opus-5-5', tokens: 12480, cost: 3.86, status: 'ok', key: '默认密钥', latency: '8.4s' },
    { time: '20:52:03', model: 'claude-opus-5-5', tokens: 0, cost: 0, status: 'error', key: '默认密钥', latency: '—', err: '上游渠道 502，已自动切换备用渠道重试成功（不计费）' },
    { time: '20:47:31', model: 'gpt-5.2', tokens: 3260, cost: 0.78, status: 'ok', key: '默认密钥', latency: '1.8s' },
    { time: '19:33:55', model: 'gemini-3-pro', tokens: 8924, cost: 1.64, status: 'ok', key: '默认密钥', latency: '4.1s' },
    { time: '18:12:20', model: 'claude-opus-5-5', tokens: 15320, cost: 4.74, status: 'refund', key: '默认密钥', latency: '12.6s', err: '内容审核拦截，按规则全额退还 ¥4.74' },
    { time: '16:40:09', model: 'gpt-5.2', tokens: 986, cost: 0.21, status: 'ok', key: '默认密钥', latency: '0.9s' },
    { time: '15:26:44', model: 'gpt-5.2', tokens: 2214, cost: 0.5, status: 'ok', key: '默认密钥', latency: '1.4s' },
    { time: '14:05:18', model: 'whisper-1', tokens: 6400, cost: 0.96, status: 'ok', key: '默认密钥', latency: '6.2s' },
    { time: '11:48:02', model: 'claude-opus-5-5', tokens: 9104, cost: 2.82, status: 'ok', key: '默认密钥', latency: '7.3s' },
  ]

  /* ── mobile-remote 演示宇宙 ── */
  const REMOTE = {
    device: { name: 'goya 的 MacBook Pro', os: 'macOS 26.1', version: 'CodeY 0.9.4', pairedAgo: '3 天前' },
    timeline: [
      { kind: 'msg', who: 'bot', text: '我整理一下今天的改动：核心在三处——会话恢复的断线重连、审批卡的键盘导航，还有日志面板的虚拟滚动。', time: '20:41' },
      { kind: 'msg', who: 'bot', text: '重连这块有个取舍要问你。', time: '20:42' },
      {
        kind: 'question', time: '20:42',
        title: '断线重连后的未完成工具调用怎么处理？',
        body: '重连时如果上一个工具调用没跑完，桌面上看到的输入参数可能已经不是最新状态。',
        options: [
          { id: 'retry', label: '自动重试一次', desc: '多数情况能自愈；写操作可能重复执行' },
          { id: 'ask', label: '每次都问我', desc: '最安全；重连频繁时打扰多' },
          { id: 'abort', label: '直接作废', desc: '状态最干净；长任务要手动重来' },
        ],
      },
      { kind: 'msg', who: 'user', text: '自动重试一次，但写操作除外。', time: '20:47' },
      { kind: 'msg', who: 'bot', text: '明白，按这个写。写完我跑一遍测试。', time: '20:48' },
      {
        kind: 'approval', tier: 'auto', time: '21:02', status: 'pending',
        title: '安装 npm 依赖 sharp', body: 'npm install sharp — 图像处理库，日志面板缩略图用。', facts: [['命令', 'npm install sharp'], ['目录', '~/Repo/CodeY'], ['网络', 'registry.npmjs.org']],
      },
      {
        kind: 'approval', tier: 'pay', time: '21:05', status: 'pending',
        title: 'Token 余额不足，自动充值 ¥50', body: '当前余额低于 ¥10 阈值，按你设置的自动充值规则触发。', facts: [['金额', '¥50.00'], ['实付', '¥48.50（满 50 减 1.5）'], ['支付方式', '余额代扣']],
      },
    ],
  }

  /* ── onboarding 演示 ── */
  const ONBOARD = {
    starters: [
      { icon: 'square-terminal', text: '用 curl 测试一下我的密钥能不能通' },
      { icon: 'bot', text: 'CodeY 桌面端怎么接入这个站？' },
      { icon: 'receipt-text', text: '我的 Token 包和余额是怎么扣费的？' },
    ],
    reply: '收到。这条回复是演示环境的模拟流式输出：真实环境里，你的消息会经过平台路由到所选模型。Playground 使用会话鉴权，不需要 API 密钥；要在外面用，去「API 密钥」创建一把，按文档把 base_url 指向本平台即可。',
  }

  /* ── 格式化助手 ── */
  const fmt = {
    money(n) { return `¥${Number(n).toFixed(2)}` },
    wan(n) { return n >= 1 ? `${Number(n).toFixed(1)} 万` : `${Math.round(n * 10000)}` },
    tokensWan(w) { return `${w} 万 tokens` },
    nowTime() {
      const d = new Date()
      const p = (x) => String(x).padStart(2, '0')
      return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
    },
    today() {
      const d = new Date()
      return `${d.getMonth() + 1} 月 ${d.getDate()} 日`
    },
  }

  return {
    DEFAULT_STATE, load, save, update,
    PACKAGES, SEED_KEYS, HEAT_SERIES, CHART_7D, CHART_FLOW, CHART_USERS,
    LOGS, REMOTE, ONBOARD, fmt, mulberry32,
  }
})()
