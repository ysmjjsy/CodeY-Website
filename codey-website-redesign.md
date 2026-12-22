# CodeY-Website「关于 CodeY」重设计方案

> 状态：方案稿，未改代码。
> 日期：2026-12-21
> 范围：产品页 `/products/codey`、文档页 `/docs/codey`、导航/关于页产品卡、页脚 CTA、i18n 文案。

## 1. 为什么必须重做

截图中的表述与当前 CodeY 已明显错位：

- 产品页仍写「一个把任务做完并交付结果的 AI 工作伙伴」，详情页仍把 CodeY 写成“接目标/文件/项目 → 本地做完 → 一条时间线”。
- 导航与关于页写「本地优先的 AI 工作伙伴」，把产品压缩成单机工具。
- 文档页写「桌面端把任务发给同机 daemon，daemon 才干活」；当前真实架构是 Tauri 进程内的 `AgentRuntime`。
- 产品页写「sandbox / workspace boundary / network policy 把你选的范围框住」；当前命令、后台进程、插件宿主等已收敛为统一 effect gate，并非所有执行都处在 OS 沙箱中。
- 产品页写「模板市场 / 通过 CodeY Cloud 发布」「Code intelligence 本地可重建索引」「圆桌由 host 总结」「通过 CodeGuys 网关调模型」；这些都不是当前事实或需降级为未来/可选能力。

新版应把 CodeY 从“一个本地任务执行器”改写为：

**CodeY 是一组会记住上下文、可被委派、能交付文件的持久 Bot；你在同一条对话里分配工作、审批关键动作，并在多个 Bot、线程与设备之间继续推进。**

## 2. 事实基线：哪些当前为真，哪些不能再写

### 2.1 当前产品事实

- CodeY 是 Tauri 2 + React 19 + 精简 Rust 内核的**进程内多 Bot 持久伙伴桌面应用**；不是“桌面客户端 + 本地 daemon”的旧分层。
- 核心对象叫 **Bot**（持久身份、角色、模型配置、权限、记忆范围、会话历史）；线程是会话记录的持久所有者；每个 Bot 有一个 `direct` 线程。
- 用户输入转为持久 run；会话记录是唯一的真相源；任务可跨重启续跑，支持后台交接、子代理、委派、群聊与定时任务。
- 权限以统一 effect gate 控制；审批卡显示什么，授权宽度就是什么；危险动作不被常驻规则覆盖；一方拒绝会断开对应授权链。
- 插件是双半结构（受监督的 TS 宿主 + React 客户端槽 + 内核能力 seam）；有官方/本地/包安装、哈希绑定的同意流程、官方目录与浏览器/Office/连接器/渠道适配器等内置包。
- 交付物与资源库共享统一 artifact stage：文档、表格、代码、图片、媒体、PDF 等可在同一画布查看和编辑；只有 product artifact 进入 Outputs 与资源库，render artifact 只是执行证据。
- 认知层分为 memory / mind / soul：记忆是事实，mind 是沉淀的判断，soul 是影响语气与气质但不作为硬规则的软偏置。
- 协作包含群聊、委派、子代理、配对设备、LAN peer studio、relay；relay 只转发、不存业务内容；配对后设备协议是端到端加密信封。
- 登录是可选的：本地模型、官方模型、自带接口三条路径并存；官方模型与手机 relay 才需要登录。
- 视觉语言来自 CodeY logo：黑、米白、青蓝；深色留暖、浅色去黄；圆的、软的、安静的；青蓝只做点缀；Bot 的气泡/头像承载颜色；橙色的唯一语义是“在等你”；审批卡是会话里唯一浮起来的东西。
- 产品术语用 **Bot / thread / conversation / run / turn / approval / permission rule / scheduled task / group conversation / paired device / plugin / connection**，不要用“agent platform”“daemon SDK”“grant”“cron job”等旧词。

### 2.2 官网上的过时/不可承诺表述

| 现有表述 | 问题 | 处理 |
| --- | --- | --- |
| 本地优先的 AI 工作伙伴 | 只剩单机标签，漏掉多 Bot、协作、交付 | 改为短定位，不强调 local-first |
| 把任务做完并交付结果 | 太泛，像通用 AI 工作室 | 加入“持久 Bot / 同一会话 / 审批 / 交付物” |
| CodeY 在网关上跑，模型来自 CodeGuys | 官方模型经 CodeY-Website 登录与 device API token；本地与自定义 provider 独立 | 改成“三种模型来源，账号非必需” |
| 桌面端把任务交给同机 daemon | 当前 runtime 在进程内 | 删除；不写内部部署形态 |
| sandbox / network policy 框住一切 | 执行以 effect gate 为主，非全量 OS 沙箱 | 改成“每个关键动作先过审批，授权与事实一致” |
| 模板市场 / CodeY Cloud 发布 | 当前是内置插件目录，不是公开市场服务 | 改成“官方插件目录 / 可扩展连接”；若市场页面将上线，另作为 Website 功能单独写 |
| 圆桌由 host 总结 | 群聊是受约束的多 Bot 讨论，无固定总结 host | 改成“受约束的多 Bot 讨论，顺序响应/弃权/转接” |
| 可重建本地代码索引 | 无此独立产品事实 | 删除，或并入 FTS 搜索/资源库语境 |
| 录会议 + 转写 | 官方目录未包含该插件 | 删除，改为具体已存在的 Office/浏览器/连接器等 |
| TS/Python/Rust 客户端 SDK 接同一 daemon | 当前没有通用 daemon SDK | 删除；改为“配对设备与 peer studio” |
| macOS/Windows/Linux “ships for all three” | 打包存在，但非宿主硬件验收仍是开放债务 | 改为“面向三大桌面平台；下载页以实际发布产物为准” |

## 3. 内容策略：一条主线，五个触点

### 3.1 统一定位句（英文源，所有 i18n key 用英文）

- Hero headline：`Persistent Bots that carry real work forward`
- 中文：会把工作往前推的持久 Bot 们
- 短卡片：`Persistent AI companions for desktop work`
- 中文：桌面工作台里的持久 AI 伙伴

避免再写 `local-first`、`daemon`、`work partner that finishes the task`。

### 3.2 产品页 `/products/codey` 重新编排

保留当前页面的 Quartz 底、CodeY cyan scope、Reveal/动效系统，但重组信息层级：

1. **Hero**：定位句 + 一句话解释（Bot 记住上下文、在审批边界内做事、交付可打开的文件）+ 主 CTA（下载 / 文档 / 官方插件目录）。
2. **“一次任务，活起来”演示**：保留现有时间线动画，但扩成双泳道：
   - 左：主 Bot 的会话与步骤（读文件、改文件、运行命令、交付文件）。
   - 右：伴生舞台（产出列表/交付物卡片 + 轨迹条目），底部出现“等待审批”的橙色卡。
   - 这样把“会话 + 产出 + 轨迹 + 审批”四件当前产品核心一次讲完。
3. **“不只是执行：Bot 会记、会学、会协作”**：三张无边框软卡：
   - Memory / Mind / Soul：记忆事实、沉淀判断、形成语气气质；用户可查看和修正。
   - Threads & delegation：子代理、委派、群聊、定时任务都落在各自的线程上。
   - Plugins & connections：官方目录、浏览器、Office、连接器、渠道适配器，受同意流程约束。
4. **“你决定边界”**：从“沙箱=一切”改为“审批 + 权限规则 + 可恢复”：
   - 关键动作先审批，卡片显示什么就授权什么。
   - 文件改动有检查点与恢复路径。
   - 配对设备只能审批一次，不能替你设常驻授权。
5. **“跨设备继续”**：配对设备与 peer studio 的真实表达；不要写 relay 存储或通用 SDK。
6. **模型来源**：本地模型 / 官方模型 / 自带接口，三选一；账号非必需。
7. **可复用组件与动效**：
   - 复用 `Reveal`、Tabs、Card、Button、PublicLayout、PublicAmbientGlow。
   - 用现有 `task-step-in` 与 `data-product='codey'` 的 cyan scope。
   - 引入“审批卡唯一浮起、橙色唯一表示等待”的 CodeY 视觉规则。
   - 交付物卡用文档/代码/表格三类小样，不用终端流水账。
   - 所有新文案 `t('English source')`，补齐 7 个 locale 与 `static-keys.ts`。

### 3.3 文档页 `/docs/codey` 改为“先讲是什么，再讲怎么接”

`web/src/features/docs/sections.ts` 的 CodeY 组从 4 节扩到 6 节，文案结构如下：

1. `codey` What CodeY is：持久 Bot + 线程 + 审批 + 交付物 + 模型来源；明确“不是另一套网关，也不是只有本地执行”。
2. `codey-install` Installing CodeY：下载与运行；不要写“同机 daemon”。
3. `codey-models` Connecting models：本地模型 / 官方模型 / 自带接口；账号非必需；不再说必须经 CodeGuys。
4. `codey-runtime` Desktop and runtime：改成 Threads, runs and recovery；讲会话记录、run、检查点、恢复；停止使用 daemon SDK 叙事。
5. `codey-collaboration` Bots working together：子代理/委派/群聊/定时/配对设备。
6. `codey-plugins` Plugins and connections：官方目录、安装与同意、内置包、能力 seam；区分 connection 与 channel account。

其中第 1 节新版正文（英文源 key，中文落地示例）：

> CodeY is a desktop app made of persistent Bots. Each Bot keeps its own conversation, memory, permissions, and deliverables across restarts. You give it work in a thread, approve consequential actions when they appear, and open the finished files in the same workspace. Bots can also work in group conversations, take delegated work, or continue on a paired device.

中文：

> CodeY 是由一组持久 Bot 组成的桌面应用。每个 Bot 都有自己的会话、记忆、权限和交付物，并在重启后继续。你在线程里派活，关键动作出现时再审批；完成的文件就在同一工作台打开。Bot 也能参与群聊、承接委派，或在配对设备上继续。

### 3.4 导航下拉、关于页产品卡、页脚

- 导航下拉 `use-top-nav-links.ts:91-96` 与关于页产品卡 `features/about/index.tsx:114`：把 `A local-first AI work partner` 换成 `Persistent AI companions for desktop work`。
- 文档二级入口 `use-top-nav-links.ts:145` 的 `A product built on CodeGuys.` 换成 `Desktop Bots for real work.`，中文“处理真实工作的桌面 Bot”。
- 页脚产品卡 `components/layout/components/public-site-footer.tsx:73-75` 当前是 `CodeGuys product family`，可保留，但副标题可改为同一短定位，避免三处口径不一致。
- 导航测试 `hooks/__tests__/top-nav-links.test.tsx:96` 同步新 key。

## 4. UX 与视觉规范

- 页面保持 Quartz 中性灰底 + 黑/米白/青蓝品牌色；青蓝只在 `data-product='codey'` 内出现。
- 卡片靠填充和留白区分层级，不靠描边堆砌；大面积网格与圆弧只做背景氛围。
- 交互文案与状态色：橙色只用于“等待你审批”；青蓝只做链接/点缀/进度；Bot 自己的颜色通过头像和少量气泡体现。
- 动效短且状态导向：150ms 退出、220ms 进入、`--ease-enter`；Reveal 一次性出现；`prefers-reduced-motion` 下任务演示直接展示完整状态。
- 移动端：双泳道演示折叠为单列，审批卡固定可见；文档侧栏在窄屏收起为顶部目录。
- 可访问性：时间线用 `<ol>`，步骤状态用文本/aria，不仅靠颜色；审批卡的等待状态有朗读文本；所有新增图片有恰当 alt 或装饰语义。

## 5. 具体改动清单（按文件）

| 文件 | 改动 |
| --- | --- |
| `web/src/features/products/codey.tsx` | 重写 Hero、演示区、能力卡与边界卡；保留动画与产品 scope；删除过时 workspace/capability 数据 |
| `web/src/features/docs/sections.ts` | 重写 CodeY 组 4 节，新增 2 节；保留 CodeGuys 组不动 |
| `web/src/hooks/use-top-nav-links.ts` | 产品下拉、文档入口、市场入口的描述文案 |
| `web/src/features/about/index.tsx` | 产品卡短定位 |
| `web/src/components/layout/components/public-site-footer.tsx` | CodeY CTA 副标题口径统一 |
| `web/src/i18n/locales/{en,zh,zh-TW,fr,ja,ru,vi}.json` | 新增/替换英文源 key 与七语翻译 |
| `web/src/i18n/static-keys.ts` | 登记新增 key；清理不再使用的旧 key |
| `web/src/hooks/__tests__/top-nav-links.test.tsx` | 更新期望的短定位 |
| `web/src/features/products/__tests__/timeline.test.tsx` | 若时间线语义变化，扩展到“会话 + 产出 + 审批”的可见行为 |
| `web/src/styles/*` | 仅在确有新增组件样式时追加；优先复用现有 Quartz 与 Reveal |

## 6. 实施顺序与验收

1. 先改英文源文案与 i18n 七语，跑 `bun run i18n:sync`。
2. 改 data/nav/about/footer 等纯文案触点，更新对应测试。
3. 重写产品页结构，保持 reduced-motion 与移动端可退化。
4. 新增文档 2 节，并检查侧栏/首页目录/路由均可达。
5. 验证：
   - `cd web && bun run typecheck`
   - `bun run lint`
   - `bun run test`（至少覆盖 products/docs/nav 相关测试）
   - `bun run build`
   - 浏览器检查 `/products/codey`、`/docs/codey`、`/about`、顶栏下拉，以及 zh/en 切换和窄屏。
6. 内容验收：全文不再出现 `local-first AI work partner`、`daemon`、`sandbox holds it`、`CodeY Cloud 发布`、`host 总结`、`TS/Python/Rust SDK` 等旧表述。

## 7. 需要用户拍板的开放项

1. **产品页主标题**：推荐 `Persistent Bots that carry real work forward`（中文“会把工作往前推的持久 Bot 们”），备选 `A desktop studio made of persistent Bots`（中文“由持久 Bot 组成的桌面工作室”）。
2. **“CodeY 市场”入口**：当前 Website 已有未提交的市场页面。若近期上线，详情页可以保留“官方插件目录/市场”入口；否则按当前事实只写“内置插件目录”，不承诺发布服务。
3. **多平台表述**：是否只写“面向 macOS / Windows / Linux，以下载页实际产物为准”，还是完全不在首页承诺平台。
