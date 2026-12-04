# CodeY-Website 设计体系

CodeY-Website 所有界面共用的一套设计语言：视觉方向、设计 token、基础组件、微交互、流程线框与交互原型。

## 四个表面的定位（对齐 CodeY 桌面端管线）

| 表面 | 目录 | 职责 |
|---|---|---|
| 设计方向 | `design-direction.md` | 品牌分层、设计原则、色彩/形态/动效秩序的唯一事实源 |
| 整体设计 | `ui-system/` | token、基础组件、响应式语言。`index.html` 标本页为实物验收面 |
| 组件设计 | `ui-component/` | 微交互组件的设计稿与参考实现，每个组件一页（移植自 CodeY 并扩展 Web 专属件） |
| 流程与原型 | `flows/`、`prototypes/` | 完整业务流程线框 / 高保真交互原型，验证后再进 `web/src` |

## 两条硬性规则

1. **双击即开**：所有静态页面使用普通脚本与本地资源，不依赖模块加载、构建工具或外部 SVG 精灵，`file://` 直接打开必须完整渲染。
2. **三端同审**：任何界面决策必须同时在桌面（≥1024px）、平板（768–1023px）、手机（<768px，基准 375px）三个视口验证，浅色与深色各一遍。

## 生产落地边界

`design/` 是只读上游规范。生产代码在 `web/src/` 内以独立实现落地（与 `apps/desktop` 相同的独立分层规则），不得从 `web/` 构建或运行时引用 `design/` 下的任何文件；落地时按规范手工同步。

## 验收记录

### ui-system 标本页 v1 · 2026-12-01

浅色与深色全套十节（色彩文字 / 按钮 / 表单 / 卡片托盘 / 导航三端 / 数据表 / 浮层 / 数据呈现 / 公开站 / 产品域）已逐节过屏验收；三端导航、表格容器查询转卡片、毛玻璃底栏均以框架内模拟验证；`file://` 双击直开验证通过（无模块脚本、无外部精灵）。验收中修掉的三处都已合入标本页：

1. **墨版舞台不反转**：`.product-codey` 改用固定的 `--stage-bg/--stage-text`（不随主题翻转的 `--inverse-*`），并在卡内按钮徽标等内联处同步。教训：反色 token 服务于"对比跳出"（toast/tooltip），产品舞台的身份必须固定。
2. **单行弹性盒必须 `min-width: 0` 到容器**：`.copyline` 作为 flex 列的子项，其 nowrap 内容的 min-content 会把容器顶破；只给内部 `code` 设 `min-width: 0` 不够，容器自身也要 `min-width: 0`（否则页面级横向溢出 11px）。
3. **徽章在列式 flex 里默认拉伸**：hero 眉批胶囊被拉成全宽条，父列加 `align-items: flex-start` 才恢复贴内容。

标本页外壳在窄视口的自身适配未做逐项视口模拟（验收工具视口仿真失败）；三端契约的组件级行为由框架内固定宽度演示覆盖，落地 `web/src` 前的 flows/prototypes 阶段必须补齐真实视口三端同审。

### flows 核心流程线框 v1 · 2026-12-01

建成五条核心流程线框页 + 目录页 `index.html`：purchase（购买，6 屏）、onboarding（接入，6 屏）、console（控制台，5 屏）、reviews（审核，4 屏）、mobile-remote（移动端遥控，5 屏）。每屏统一结构：关键页面的区块级三端视口框（桌面 880 / 平板 700 / 手机 343 并排静态框）+ 状态流转图（flowmap）+ 标注行（CTA / 微交互落点 / 三端差异 / 现状差与目标态裁决）+ 说明卡；骨架用真实组件类名（`.tray`/`.row-card`/`.seg`/`.badge`/`.ticket` 等）与语义 token 表达，颜色零硬编码。各页事实源：`web/src` 真实路由与业务字段（只读引用，未改生产代码），遥控流程以 CodeY 仓 protocol.md / ADR-0018 / effects.md 为据（整条链路为 Stage 2 目标态绿地）。

**验收方式与结果**（CDP 驱动 headless Chrome，逐页 `file://` 直开，非 localhost）：全部 6 页通过——0 控制台错误、0 页面异常、0 资源加载失败；结构断言逐页定制：每屏路由/标注齐全、朱砂 CTA 唯一性（purchase ≤4 枚且仅在交易/充值转化点、console 与 mobile-remote 全页 0 枚、reviews 唯一 1 枚为「绯红非品牌红」反例标注）、`pkg:` 分组锁定事实、滑动确认与同意勾选联动、模型替换 destructive 排最前、吊销后果三连文案、中继不存储/签名不加密诚实声明、发件箱排队语义、diff 对照三色行；手机视口内可点控件 ≥44px 逐页断言（s/xs 小号件 ≥36px）；明暗主题双向切换（背景语义色真实变化）并逐页全高截图存档（验收机 `/tmp/flows-verify/shots/`，脚本 `/tmp/flows-verify/verify.mjs` 可重跑）。

验收中修复的三类缺陷（教训记录）：

1. **手机视口触达不足 44px**：购买页移动端市场筛选 tag 24px、「选档购买」「去支付」按钮 36px。修复为设计承诺而非测试豁免：filter tag 显式 44px；`shared/base.css` 的触达规则从只覆盖 `.vp-stage` 强化到 `.vp-mobile` 全域（教训：线框页内容容器混用 `.vp-stage`/`.vp-scrollbox`，规则必须挂在视口根）；断言同时收窄到 `button.tag`——卡片上纯展示的模型标签是非交互 span，不该按触达件要求。教训：先分清「可点」与「可读」，触达契约只管前者。
2. **业务事实以代理报告为准前先核对**：初版按记忆画了市场类型分段（gooey-nav）与「在售」徽章，对照 `web/src` 真相是市场筛选 = 关键词 + 模型过滤 tag 组、卖家徽章是「认证卖家/部分模型不可用」、同意书版本号已迭代到 v2026-11-18.3、交易票缺同意勾选清单。教训：线框表达目标态可以超越现状，但引用的现状事实必须逐条核对源码，错的事实比没有更糟。
3. **目录页文案与实建内容漂移**：console 卡片初稿写「钱包流水」而实际建成的是审计日志 scope 降级屏——目录描述必须以建成物为准回改。教训：目录页是最后验收的对象，不是先写就忘的脚手架。

遗留与边界：线框是静态并排视口框而非真实视口 resize 仿真——三端差异以并排同审表达，真实容器查询行为已在 ui-component 阶段验收；验证在 Chrome 进行，未跑 Safari/Firefox；交互行为（滑动确认拖拽、gooey 扩散等）不在本阶段验收范围（属 ui-component 已验组件的落点标注）；遥控流程的 `data-product="codey"` 青蓝作用域扩展（从营销页到产品使用面）是线框提出的设计裁决，待用户确认后回写 design-direction。未提交 git——全部改动留在工作区。

### ui-component 组件库 v1 · 2026-12-01

建成 15 个微交互组件页 + 目录页 `index.html`：theme-slider、elastic-switch、gooey-nav、elastic-search、slide-confirm、usage-heat、chart-tabs、swim-pagination、tiered-button、bell-notify、download-ring、number-reel、touch-ripple、menu-morph、ring-menu。每页统一结构：设计稿 + 参考实现 + 三张说明卡（设计稿/落地要点/无障碍与降级），内嵌明暗主题切换与三端容器演示（桌面/平板/手机），颜色只引用 `../ui-system/tokens.css` 的语义 token，prefers-reduced-motion 实时读取降级。全部移植自 CodeY 桌面端组件库并按 Web 场景适配，各页「落地要点」记录了 Web 侧裁决与偏离：审计日志/列表行场景（ring-menu、touch-ripple）、触屏 44px 触达（`[data-touch]` 手机档模拟）、ring-menu 增加悬浮意图开合（140ms 开/260ms 容延关）与贴底翻向上半环、menu-morph 改为手机端导航菜单、number-reel 按裁决实现「入场只滚一次」（IntersectionObserver + 1s 兜底）。

**验收方式与结果**（CDP 驱动 headless Chrome，逐页 `file://` 直开，非 localhost）：全部 16 页通过——0 控制台错误、0 页面异常、0 资源加载失败；关键交互逐项真实断言：slide-confirm 真实指针拖拽到完成翻面、number-reel 入场滚动与 +128 进位级联、ring-menu 扇环散开/底部行翻向上半环/悬浮意图开合、download-ring 下载-暂停-中断-重试状态机、usage-heat 格子生成与点击选中、chart-tabs 三视图切换；明暗主题双向切换（背景语义色真实变化）并逐页截图存档。触屏适配专项验证：切手机档后 elastic-switch 58×34、swim-pagination 页码 40px、ring-menu 触发钮与动作钮 40px 且入口常驻、menu-morph 按钮与菜单项 44px——全部 ≥40px，命中区伪元素外扩凑满 44px 触达。

验收中发现并修复的四缺陷（教训记录）：

1. **字体路径断裂**：`shared/base.css` 位于 `ui-component/shared/`，字体引用写成 `../ui-system/media/` 解析到了不存在的 `ui-component/ui-system/media/`。修复为 `../../ui-system/media/`。教训：CSS 内相对路径相对的是 CSS 文件自身位置，不是引用它的 HTML。
2. **elastic-search 的 spring-await 陷阱**：`await` 弹簧动画在 motion v14 里要等物理静止才兑现（visualDuration 0.25 实际需 1 秒以上），期间 `animating` 锁挡住 Esc 收起。修复：编排一律 `UIK.wait(视觉时长)`，弹簧 fire-and-forget——与桌面端已知陷阱同源。
3. **`.bar` 类名碰撞**：chart-tabs 用裸 `.bar` 命名柱子，撞碎壳层页顶栏（base.css 的 `.bar`）——页面样式后加载覆盖，页头变成吸底的红色窄条。柱子改名 `.ct-bar`。教训：组件页类名一律带组件前缀，绝不裸用短名，先查 `shared/base.css` 已有类。
4. **gooey-nav 选中态文字色只认 aria-selected**：按钮组模式（aria-pressed）的选中文字未染色，浅色主题下深色文字叠在红/墨选中块上不可读。修复：`aria-selected` 与 `aria-pressed` 一并覆盖——任何状态双模式组件都要检查两套属性。

遗留与边界：reduced-motion 降级靠 `UIK.reduced()` 实时读取（媒体查询即时生效），未逐页用仿真媒体逐项回归；三端验证为壳层宽度/触达模拟（`[data-touch]`），非真实移动设备视口，flows/prototypes 阶段补齐真实视口三端同审；验证在 Chrome 进行，未跑 Safari/Firefox；验收截图存于验证机临时目录，如需复查重跑验证脚本即可。未提交 git——全部改动留在工作区。

### prototypes 高保真交互原型 v1 · 2026-12-01

建成四条高保真交互原型 + 目录页 `index.html`：**purchase**（购买全链路：市场浏览→交易票滑动确认→实名认证闸→余额不足去充值→成交→创建包密钥→我的 Token 包，单文件双壳状态机）、**onboarding**（落地页→注册自动登录→Setup guide 三步不按序锁定→一次性密钥揭示→Playground 免密钥首请求）、**console**（总览热力图/用量统计三视图/API 密钥扇环行操作/用量日志与审计降级屏/⌘K 命令面板）、**mobile-remote**（当面配对→会话快照→时间线接力→结构化审批+step-up→离线发件箱，全页 `[data-product="codey"]` 青蓝域）。与线框的本质差异：微交互全部真实可操（slide-confirm 真拖、gooey-nav 真扩散、elastic-search 真展开、chart-tabs 真切换、swim-pagination 真游动、menu-morph 真开合、ring-menu 真散开、usage-heat 真点选、number-reel 真滚、tiered-button 真分档、elastic-switch 真滑），共享同一演示宇宙（钱包 ¥96→充值 ¥200 实付 ¥194→¥296→购包 ¥128→¥168；跨页连续，`file://` 下共享 localStorage 单源，存档以 DEFAULT_STATE 为底合并防 schema 漂移），右下角「演示」胶囊可重置全部状态与强制明暗。

**验收方式与结果**（CDP 驱动 headless Chrome，逐页 `file://` 直开，真实视口仿真 `Emulation.setDeviceMetricsOverride`——桌面 1280×860 / 平板 820×1100 / 手机 375×760@2x+触摸仿真，明暗双向）：矩阵 5 页 × 3 视口 × 2 主题共 30 组合全过——每组断言 0 控制台错误、主题实色（light `rgb(255,255,255)` / dark `rgb(20,20,19)`）、无横向溢出、`data-touch` 镜像正确、壳层换形正确（桌面侧栏/平板窄轨/手机玻璃底栏，公开站胶囊导航手机收起进 menu-morph）；逐组合截图存档（`/tmp/proto-verify/shots/`，验证脚本 `/tmp/proto-verify/verify-all.mjs` 可重跑）。深度交互断言逐项真实通过：**手机端购买全链**——menu-morph 展开、实名闸先拦后放、认证快进通过自动回票、票券 morph 变形为底部抽屉（`flex-end`+抓握手柄+满宽）、余额不足提示+滑动禁用、勾选双同意解锁、模拟支付实付 ¥194 到账、**真实指针拖拽 slide-confirm 到成交**（余额 ¥168 落账）；**onboarding**——number-reel 入场滚动落位 40、认证弹层 gooey 注册/登录切换、验证码 30s 倒计时真实启动；**console**——热力图 112 格+三维度切换、chart-tabs 表格视图真实切换（`data-view`/可见/非 inert）、ring-menu 扇环展开 5 项、⌘K 命令面板真实展开、审计降级横幅原文、手机端点日志行进详情底部抽屉；**mobile-remote**——未配对强制配对屏、配对写状态、时间线答问落账、auto 档审批直接允许、pay 档 step-up 底部抽屉含「回桌面再决定」常驻、离线消息排队入发件箱+「◷ 排队中·入队」回声。触屏触达分层盘点：主操作 44px、小号辅助件 ≥36px（验收先例）逐页断言；有据豁免：热力图格子（数据栅格探查）、crumb 链接（命中区 ::before 外扩）、el-sw 宽槽（58×34 组件阶段验收先例）、demo-pill（开发仪表非产品 UI）。reduced-motion 实测降级：`PROTO.reduced()` 媒体仿真下感知为真、`wait(1000)` 钳到 ≤350ms。**总计 202/202 断言通过。**

验收中发现并修复的缺陷（教训记录）：

1. **swim-pagination 命中区伪元素逃逸**：`[data-touch] .pg-arrow::before`（inset -6px 凑触达）的宿主 `.pg-arrow` 是 static，伪元素改相对 `.pg-pages` 定位，贴右时撑出 6px 页级横向溢出（平板/手机全中）。修复：`.pg-arrow` 加 `position: relative`，参考实现与移植版同步修复并回写组件页注明。教训：**伪元素命中区外扩必须确认宿主自身已定位**——这是 invisible 的，只有量溢出才暴露。
2. **hydrateIcons 丢内联尺寸**：`i[data-i]` 换成 svg 时未迁移 `style`，无 CSS 尺寸约束的图标（余额不足警示三角）涨满容器。修复：替换时迁移 style。教训：图标系统的替换 API 必须保留作者在原位写的全部表达。
3. **页级尺寸覆盖打穿触屏契约**：console 内联 `style="width:28px"`、purchase 页级 `.es-btn` 覆盖、mobile-remote 内联 el-sw/btn-icon 尺寸——后加载/内联优先把触屏 40/44px 承诺压回去。修复：全删，回归组件契约尺寸。教训已回写 elastic-search 组件页：**尺寸定制只能加类变体，不要用内联样式或后置覆盖**。
4. **触屏档 `.gn.s` 小号页签 22px**：参考实现未规定小号变体的触屏尺寸。移植版抬到 36px（小号件验收先例），回写组件页注明。
5. **file:// 共享 localStorage 单源的 schema 漂移**：旧存档缺新字段致 mobile-remote 首跑崩溃。修复：`DEMO.load()` 以 DEFAULT_STATE 为底合并——演示 schema 演进保护，任何时期的存档都能启动。

移植偏离回写（按规则注明在组件页）：gooey-nav 的 tablist 探测放宽为根元素或后代皆可（参考只查后代，role 写根上会走错分支面板不切换）；number-reel 建滚轮前清空宿主静态数字（支持渐进增强）；`.gn.s` 触屏 36px 上抬（前述）。

偏离线框的设计裁决（记录备查）：**手机底栏 5 席**（总览/市场/密钥/Token包/钱包）而非线框的 4 席「我的」聚合——原型无聚合hub屏，按直达高频页裁决；**流向视图桑基图简化为排行条**（页面内已注明生产用桑基）；**票券/详情/支付浮层统一 morph 契约**——桌面居中弹窗、手机底部抽屉同一 DOM（`.scrim.morph`）；**落地页胶囊导航与 Hero 双「开始使用」朱砂按钮**沿用线框裁决（同一动作两入口算同一转化点）；钱包余额不用 number-reel（金额有小数）改用 500ms 计数动画，守住「动效即状态」不违「数据诚实」。

遗留与边界：验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备；三端断点为 1024/768 壳层换形，内容区容器查询行为沿用组件阶段验收；mobile-remote 桌面/平板端为同布局放大呈现（手机优先产品面，非独立桌面信息架构）；验收截图在验证机临时目录，重跑脚本可再生。未提交 git——全部改动留在工作区。

### Electron 整体移除 v1 · 2026-12-01

按 design-direction §9 第 6 条执行的仓库级移除，桌面端由独立的 CodeY Tauri 应用承担，官网只管网页三端。**耦合盘点**（`grep -ri electron` 全仓，排除 node_modules/dist/build）：electron/ 目录 16 个文件（含 main.js/preload.js/build.sh/图标与打包配置）、`.github/workflows/electron-build.yml`、`web/src/features/setup/components/database-step.tsx` 的 `window.electron?.isElectron`/`dataDir` 分支（L74–81、L121–132）、AGENTS.md 第 16/26 行、.gitignore 第 31–32 行、.gitattributes 第 40 行、THIRD-PARTY-LICENSES.md 范围句与 electron 依赖三行、design/design-direction.md §9-6（任务来源条目本身）。**盘点新发现的超出清单项**：THIRD-PARTY-LICENSES.md（任务清单未列）与七语言 locale 文件里 electron 分支专属的孤儿 i18n 键两条（`Data directory:` 与 `Data is stored locally on this device...`，共 14 处）。**不存在耦合的点**（逐项验证为零）：全部 Go 源码、web/package.json 依赖与脚本、其余五个 workflow、Docker/compose、makefile、bin/、docs/、web/AGENTS.md、window.electron 全局类型声明（代码里是内联类型断言，无独立声明文件）、setup 特性测试目录。

**移除内容**：electron/ 目录全删；electron-build.yml 删除（其余 workflow 确认无引用）；database-step.tsx 只保留纯 Web 路径（SQLite 容器持久化警示保留，electron 数据目录两行删除，组件 props 契约不变）；AGENTS.md 两行更新为无 electron 事实；.gitignore/.gitattributes electron 条目删除；THIRD-PARTY-LICENSES.md 去掉 Electron installers/electron/package.json 范围与三行 electron 依赖（cross-env/electron/electron-builder）；七语言 locale 删除孤儿键各两条；design-direction §9-6 划线标记为已完成。**保留**：`web/bun.lock` 的 `electron-to-chromium` 是 browserslist 数据包（与 Electron 框架无关），属必需依赖。

**验收方式与结果**：① `grep -ri electron` 全仓仅剩 design-direction.md 一条划线完成态历史记录（判定为「明确的历史记录说明」，符合验收标准）；② `bun install` —— 1282 installs 无变更，lockfile 一致（本就不需要改，electron 依赖只在已删除的 electron/package.json 里）；③ `bun check -b` 类型检查 1605 文件零错误；④ `bun run test` vitest **272 文件 3001 用例全部通过**；⑤ `bun run build` 生产构建成功（exit 0）；⑥ database-step.tsx 单文件 oxlint exit 0 + oxfmt 格式检查通过；⑦ 七个 locale 文件 JSON 解析全部有效。setup 向导逻辑验证：sqlite/mysql/postgres 三分支警示卡均不再引用已删除变量，SQLite 卡的容器持久化文案为唯一保留内容，`t()` 键均现存于 locale。前端 CI（typecheck + test）无 lint 门，但 `bun run lint` 全仓现存 clerk-full-logo.tsx 与 validation.ts 两处 error——对照 git diff 这两个文件任何会话都未改动，**属 HEAD 既有问题，与本次移除无关**。

遗留与边界：未验证真实浏览器中 setup 向导页面（setup 向导依赖未初始化后端状态，纯前端预览无法到达该页面）；未提交 git——全部改动留在工作区。

### 生产落地批一：设计系统底座替换 v1 · 2026-12-02

`web/src` 的生产落地第一批，只做底座：token 令牌层、布局与导航三端、data-table 软托盘、design:check 门重写——不做公开站内容重设计、不做逐页换肤（属后续批次，但本批不得破坏）。**token 层整体替换**（`src/styles/`）：新建 `tokens.css`（quartz 中性阶、朱砂三层品牌 brand/accent/product + `[data-product="codey"]` 作用域、冷暖分离绯红 danger、明暗双主题、glass/动效/圆角令牌，`--w-sidebar 252px` / `--w-rail 68px` / `--h-touch 44px`）；`theme.css` 重写为纯桥接层（零硬编码颜色，M3 surface 家族整体移除，shadcn `--accent` 语义冲突经 `--accent-fill: var(--fill-1)` 内部映射化解，`--destructive` 指 `--danger-solid` 而非提亮文本色）；`console-design.css` 重写为 data-slot 皮肤层（胶囊按钮、fill-1 无边输入、无边卡片、白浮起激活药丸、quiet 分组标签、墨版分页/toggle/slider、朱砂进度条、浮层玻璃）。新旧两套不并存——`--surface-*` 等 M3 令牌已全仓清零。**布局与导航三端**：新建 `shell.css`（cg- 前缀壳层）；`public-header` 重写（桌面/平板居中玻璃胶囊导航保留下拉子项，手机 menu-morph 汉堡↔×弹簧变形 + 玻璃菜单，无 inert/滚锁/全屏）；控制台顶栏扁平 52px（手机 56px）；新建 `ConsoleBottombar`（5 席按功能开关条件渲染，市场/Token包席位随 `token_package_enabled`）；平板 768–1023 自动收 68px 图标窄轨（不写用户 cookie，离开档位恢复用户偏好）；`DEFAULT_VARIANT` 从 shadcn 遗留 `inset` 改为 `sidebar` 贴边壳。**data-table 软托盘**：新建 `data-table.css`；`DataTableView` 自动变体（≤10 行 row-cards 浮行卡，否则 continuous 发丝线连续表），行卡用 `border-spacing` 供气隙；`data-th` 标签管线（`ColumnMeta.label` 优先，字符串表头兜底）支撑 560px 容器查询卡片转换（`content: attr(data-th)` 伪标签、`data-mobile-hidden` 隐藏、钉住列释放 sticky）；钉住列阴影与底色去 M3 化；移动端 `MobileCardList` 软托盘化。**design:check 门重写**（同接口）：令牌真值（核心原值精确匹配 + 语义角色明暗双主题齐全 + 桥接/皮肤层禁硬编码 hex + M3 遗留全仓扫描）+ 与 `design/ui-system/tokens.css` 的 12 项 spec parity + 壳层契约标记 + 五表面标记 + 表格软托盘标记 + 普查下限（≥60 路由 ≥600 组件，替代脆弱精确数）。i18n 新增 4 键 × 7 语言（Market/Packages/Quick navigation/Site navigation）。新增/更新测试 4 个文件（bottombar 席位与 aria-current、平板窄轨 cookie 行为、表格变体与 data-th、menu-morph 契约）。

**验收方式与结果**：门禁全绿——`bun check -b` 1607 文件零类型错误；`bun run test` 275 文件 3011 用例全过；`bun run build` 生产构建 exit 0；`bun run lint` 全仓零 error（59 条 warning 均在未触及文件，属存量）；`bun run format:check` 全绿（修复一处 HEAD 既有格式违规，无行为变化，8/8 用例过）；`bun run i18n:sync` 干净；`bun run design:check` 通过（780 组件 / 76 路由）。**浏览器实证**（CDP 驱动 headless Chrome，真实后端 + dev server + 真实登录，5 页 × 3 视口 × 2 主题共 30 组合 + menu-morph 交互探针，截图 `/tmp/cdp-verify/shots/`）：胶囊导航桌面/平板可见手机隐藏、玻璃底栏仅手机可见且席位/aria-current 正确、侧栏桌面 252px 展开平板 68px 窄轨、menu-morph 真实开合（aria-expanded + 20px 玻璃模糊）、8 行数据 row-cards 浮行卡 / 16 行 continuous 连续表、窄容器卡片转换在桌面组合内实测（伪标签 `"名称"` 真实渲染、隐藏列生效、钉住列释放）、落地页与定价页内容未破。

验收中发现并修复的缺陷（教训记录）：

1. **`.cg-bb{display:flex}` 击败 `md:hidden`**：shell.css 在 utilities 层且后导入，同优先级覆盖 Tailwind 的 `md:hidden`，桌面端底栏意外可见。修复：组件自管断点 `@media (min-width:768px){display:none}`。教训：**有状态可见性的组件必须自己拥有断点**——hidden 系 Tailwind 工具类会输给任何后导入层的同优先级 display 规则。
2. **shadcn `inset` 变体顶破窄轨宽度**：`variant=inset` 的折叠间距是 `--sidebar-width-icon + spacing(4)` = 84px，且内容区是浮起圆角卡，与贴边壳规范冲突；该变体全仓无 UI 可设置（cookie 管道是只写死状态）。修复：`DEFAULT_VARIANT='sidebar'`。教训：布局默认值要对规范验证，不能信组件库默认。
3. **窄轨泄漏截断文字**：shadcn 折叠态藏标签靠 padding 把文字挤出裁剪盒（8+16+8 > 32px），我改的居中 `p-0` 几何让标签留在盒内露出 1–2 个字符。修复：折叠态显式 `[&>svg~*]:hidden` / `[&>span]:hidden`。教训：**靠 padding 挤出实现的 overflow 裁剪在几何改动下极其脆弱**——显式隐藏才能存活。
4. **窄卡片转换行重叠**：`TableBody` 的 `[&>tr]:h-11` 工具类把行高钉死 44px，display:block 转换后行不再随内容撑高，单元格溢到下一卡片上。修复：容器查询内 `height: auto`。教训：表布局的尺寸工具类在 display 转换后变成固定高度，做卡片转换必须逐项审计尺寸工具类。
5. **locale 快照过期回引已删键**：手工续写的 locale 文件基于 electron 移除前的 HEAD 快照，把两条已被另一会话删除的孤儿键带回了工作区；对照当前 HEAD diff 才发现。教训：共享工作区里基准快照会过期——收尾前必须对**当前** HEAD diff，不能信会话开始时的状态。

偏离与边界：内容页未逐页换肤（批次范围），控制台主按钮暂保持朱砂填充待墨版改调批次（console-design.css 内注明）；手机端沿用既有 `MobileCardList` 组件（已软托盘化），表内容器查询转换面向桌面窄容器场景，两者并存不冲突；平板窄轨的子菜单沿用 shadcn 折叠下拉（非原型的 rail-flyout），视觉一致、精化留后续批次；`layout_variant` cookie 管道保留未拆；用量日志页空库状态下未做含数据的视觉验证（表格基建与密钥页同一套）；验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备；构建产物体积告警为存量问题未变。未提交 git——全部改动留在工作区。

### 生产落地批二：公开站与 Token 包市场 v1 · 2026-12-02

`web/src` 的生产落地第二批：公开站（落地页/模型广场/排行榜/订阅/文档/关于/CodeY 产品页）与 Token 包市场 + 我的 Token 包逐页替换为新设计体系，**Terminal Ledger 时代终结**——`ledger-catalog.css` 与 `token-market.css`（合计 1974 行）引用清零并删除，新旧不并存（git 状态 53 D / 116 文件净 −8145 行）。**公开站**：落地页按 specimen 密度重建（home-landing + terminal-card/billing-receipt/market-preview/providers-section 四件；16px 正文、clamp 展示标题、64–96px 区块留白、每屏至多一个朱砂转化点）；旧 hero/gateway/feature 系 20+ 组件整树删除；模型广场/排行榜/订阅/文档/关于接入 cg-pub 节律与 quiet kicker；CodeY 产品页 `[data-product="codey"]` 青蓝作用域落地（`--product` 家族替换 brand-accent 引用），产品页结构上沿用 2fbf75d 时代重构版（本就生于新 token 层、零旧皮肤依赖），不做 cg-pub 机械转换，差异记录于偏离节。**市场与购买链路**对齐 purchase 原型：新建 `quartz.css`（cg-pub 密度/标签/托盘/软表/市场卡栅/交易票/morph 浮层契约）与 `micro.css`（微交互皮肤层）两个生产移植层；市场浏览零朱砂（卡片购买钮为墨版结构色）、elastic-search 缩放胶囊检索 + 模型筛选 chips + swim 分页；**交易票**（trade-ticket-dialog）：倍率表/选档单选卡/钱包余额/两条逐字 consent/总计朱砂，slide-confirm 支付用 `kind="brand"` 朱砂翻面（购买流程唯一品牌红填充时刻）、≥98% 释放确认/弹簧回退/键盘等价契约逐字移植；**实名认证闸**（realname-gate-dialog）原地插入不路由跳走，审核中托盘同弹窗翻页；购买成功票（额度/有效期回执 + 创建 API 密钥/查看我的 Token 包双出口）；**我的 Token 包**双视角（我创建的/我购买的）+ 权益卡（剩余额度/进度/到期/再购一档/用量明细）；钱包充值 tiered-button 与 number-reel 计数接入既有账户页。微交互组件落地为 React 生产件（`slide-confirm`/`elastic-search`/`gooey-nav`/`swim-pagination`/`number-reel`）。i18n 七语言同步干净（missing 0 / extras 0；ja/ru/zh-TW 存量未译键不变）。

**验收方式与结果**：门禁全绿——`bun check -b` 零类型错误；`bun run test` vitest **272 文件 3005 用例全过**（含新增意向恢复回归用例）；`bun run build` 生产构建 exit 0；`bun run lint` 零 error；`bun run format:check` 1611 文件全绿；`bun run i18n:sync` 干净；`bun run design:check` 通过（754 组件 / 76 路由，五表面标记齐全）。**浏览器实证**（CDP 驱动 headless Chrome，双后端实例共享 sqlite + dev server 代理，截图 `/tmp/cdp-verify2/shots/` 68 张）：静态矩阵 8 场景 × 3 视口 × 明暗（含 authed 补摄），**57 探针零违规**——无横向溢出、无朱砂滥用（转换点外零红）、无 loud kicker；购买全链叙事一次走完：未验证买家点击购买 → 实名闸（表单/同意/提交）→ 安全二次验证（密码 step-up）→ 审核中托盘 → 管理员后台批准 → **回站自动恢复购买意向、交易票自开且意向档位保留** → 双 consent 勾选 → 真实指针拖动 slide-confirm 至确认 → 购买成功票 → 我的 Token 包买家视角「我购买的」权益卡（生效中/剩余 $100/$100/到期）→ 卖家视角「我创建的」已上架卡 → 钱包余额准确扣减（$60 → $50）。移动/平板 authed 场景补摄零溢出。

验收中发现并修复的缺陷（教训记录）：

1. **TSX 侧导入 css 摧毁整个 utilities 层（最严重）**：`quartz.css` 经 4 个 feature TSX 文件 import，Rspack 模块图序使其 `@layer utilities` 块先于 tailwindcss 落定——层序按首次提及固定，`base`（preflight）反落后至 utilities 之后，`*{margin:0}` 以非层叠规则击败全部 margin 工具类，**全仓 mt/mb/mx-auto 计算值归零**、`.cg-pub` 失去自动居中（1440px 视口内容贴左）。探针（overflow/kicker/vermilion）全部测不出，纯截图比对才暴露。修复：css 一律走 `styles/index.css` 单一 @import 链，TSX 导入全部移除。教训：**`@layer` 序即架构——css 的导入路径是层叠契约的一部分，TSX 侧导入 css 等于把层序交给模块图运气**；布局性缺陷必须靠视觉对照，结构探针不够。
2. **购买意向恢复无键化导致热循环**：resume effect 依赖 `beginPurchase`，后者身份随 `checkingVerification` 翻转而变——买家点击购买开门后，effect 每次渲染重入：consume→refetch→重存 intent 循环（实测每秒多次打 verification 接口）、**关门立刻被重开**（闸不可关闭）、且循环的大部分时间里 intent 不在 sessionStorage——审核期间刷新页面即丢单。修复：按 `user.id` 键化，每次挂载每人最多恢复一次。教训：**「consumed once」的效果必须真正 once——effect 的依赖链里有任何不稳定身份，恢复逻辑就会变成自激振荡器**；回归测试守「闸关得上、refetch 停摆、intent 留存供回程」。
3. **fake-ip VPN 下用户渠道 SSRF 无法播种**：本机 DNS 把一切域名解析到 198.18.x.x（保留基准段），用户渠道 base_url 校验一律判私网拒绝；只有公网 IP 字面量（`https://1.1.1.1`）能过审。教训：验证机环境本身会否决业务校验——播种前先证明校验链路的行为，再选能过闸的形态。
4. **双实例共享 sqlite 的密钥不对称**：实名哈希密钥只在写入侧校验（enable 写入时 + 提交时），选项每 ~60s 跨实例同步——不带密钥的实例会采纳 enabled=true 但提交 503。教训：多实例验证 rig 里「看似相同的实例」行为分叉，浏览器流必须固定打到带密钥的实例。
5. **cookie 会话下的 CDP 登出**：`localStorage.clear()` 不能登出（会话在 cookie），切账号必须 `Network.clearBrowserCookies`，否则后续登录静默撞上旧会话。
6. **登录限流是每实例内存计数**：CriticalRateLimit 20 次/20 分钟按实例内存计——harness 反复登录会锁死所用实例 20 分钟；共享 sqlite 的另一实例计数独立可应急切换。补摄脚本被自己的登录锁拒之门外过一次。
7. **验证机 dev server 重启竞态**：编辑触发 rsbuild 重启期间，harness 的 `ERR_CONNECTION_REFUSED` 会让整段矩阵静默失效（截图仍在拍，内容全是错误态）——跑 harness 期间不能改 src，跑完必须看 notes 里的 NAV 错误计数再信结论。
8. **format:check 的写-恢复机制**：check 模式先写格式再恢复快照——mtime 会变、内容不变，「file modified」提示多为虚警；但 Read-before-edit 规则仍按 mtime 生效，收尾阶段的批量格式修复要一次做完再读文件。
9. **`/api/user/verifications/:id/review` 的 :id 是用户 id**：不是认证记录 id；管理端批准买家按用户 id 寻址。

偏离与边界：`/products/codey` 沿用 2fbf75d 重构版的自定义区块结构（hero clamp 36–52px 略低于规范 40–56px 下限、区块用 border-t 分隔而非 cg-pub-section），密度量化指标（16px 正文/1200px 容器/单转化点/青蓝作用域）全部达标，cg-pub 类系密度实现机制而非目标本身，裁决不机械转换；`/about` `/docs` 有意保持阅读宽（mx-auto 变体）非 cg-pub 壳；定价页表/卡切换钮的激活态朱砂来自批一记录在案的「default 变体墨版改调待后续批次」同一延迟，非本批新增；tiered-button 充值档位交互在验证 rig 未启用在线充值（「尚未启用在线充值」空态如实呈现），组件级契约由单测覆盖；验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备；种子数据走 SQL 状态翻转绕过探测管道（SSRF 不可播种，见教训 3），探测分类链路本身未在本批验收范围；harness 的「我购买的」点击用英文正则匹配中文界面失配过一次（验收脚本教训，非产品缺陷——产品内 i18n 键齐）。未提交 git——全部改动留在工作区。

### 生产落地批三：控制台与管理端逐页翻新 v1 · 2026-12-03

`web/src` 的生产落地第三批（收官批）：控制台用户面（概览/密钥/用量明细/钱包/操作记录/账户/playground）与管理面（system-settings 系列/包审核/实名审核/用户/渠道）逐页对齐新设计体系，并落实批一记录在案的「控制台主按钮墨版改调」延期项。**墨版改调**（`console-design.css`）：控制台 default 按钮从朱砂填充改为 `--accent` 墨色结构色（反白文字），显式 `cg-btn-brand` 者除外——朱砂回归「每屏至多一个转化点」克制，探针实测各页 default 按钮计算色 `rgb(5,5,4)` 墨色、brand  census 全矩阵仅钱包页 1 个「支付」转化钮。**概览页对齐 console 原型**：新建微交互 React 生产件三件——`usage-heat.tsx`（近 16 周热力格，读 `quota_data` 按日聚合，rank-quartile 分级着色，每天/每周/累计三视图切换，逐格 tip「日期 · $额度」，空数据优雅零值渲染）、`chart-tabs.tsx`（三视图切换图表，sliding thumb）、`ring-menu.tsx`（行操作扇子菜单，就近 `[data-ring-bounds]` 容器测上翻）；概览接入 `usage-heat-card` 与用量概览三格（近 24 小时消耗/历史使用/请求计数，各带 sparkline），密钥页行操作接入 ring-menu（渠道行操作未接入，记录于偏离节）。**审核流对齐 reviews 线框**：包审核/实名审核破坏性操作前置排序 + 撤销三条后果文案（`review-count.ts` + 组件与用例）；操作记录页 combobox 过滤链路实跑。**i18n 新增 21 键 × 7 语言**（热力图标题/空态/tip、密钥删除确认、通知空态等；俄文案重写修掉自我复制残片，法文 "Date" 同源词不算未译）；七语言同步干净（missing 0 / extras 0；ja 9 / ru 10 / zh 12 条存量未译不变）。

**验收方式与结果**：门禁全绿——`bun check -b` 1597 文件零类型错误；`bun run test` **287 文件 3090 用例全过**；`bun run build` 生产构建 exit 0；`bun run lint` 零 error（59 条 warning 均在未触及文件，属存量）；`bun run format:check` 1635 文件全绿；`bun run i18n:sync` 干净；`bun run design:check` 通过（759 组件 / 76 路由，五表面标记齐全）。**浏览器实证**（CDP 驱动 headless Chrome，dev server 3211 + 双后端实例共享 throwaway sqlite + 真实登录，截图 `/tmp/cdp-verify3/shots/`）：静态矩阵 **14 页 × 3 视口（1440×900 / 834×1112 / 390×844）× 明暗 = 84 组合**，84 探针零横向溢出、朱砂普查干净（唯一 flag 为上游存量 skip-link「跳到主内容」`bg-primary`，报告级不修）；微件实证——概览热力 119 格真实渲染、明暗双主题实际着漆（lv4 格浅色 `rgb(206,46,21)` / 深色 `rgb(210,52,31)`，tip「10/31 · $1.7」）、模型页 chart-tabs、密钥页 ring 触发器 16 个；深度探针 **9/9 全过**（表格变体/sliding thumb/通知铃/审核横幅等）；用量明细页修复播种后真实渲染 4 行含时戳行（矩阵曾记录空态，定性为播种伪缺陷，见教训 1）；**在线充值启用链真实走通**——`payment_compliance` 确认 + PayAddress/EpayId/EpayKey/PayMethods 五项齐备后 `enable_online_topup=true`（Bearer JWT 走通管理 API）；播种后补摄概览/密钥/用量明细/钱包四页 × 3 视口 × 明暗，墨版按钮/玻璃底栏/热量图着漆均实测（`seeded-*.png`）。

验收中发现并修复的缺陷（教训记录）：

1. **「页面空渲染」伪缺陷——播种时间戳不感知本地时区**：用量明细页曾渲染空态而 `/api/log/self` 直查返回 34 行。根因：验收在 CST 凌晨 03:00 进行，前端按「今日 00:00 → 现在+1h」诚实过滤，而合成种子行以「正午为中心」散布——今日行全部落在未来。前端行为完全正确。修复：把今日行改写进已流逝窗口后页面渲染 4 行。教训：**播种「今天」的数据必须落在验收时刻之前，且要么用验收机的本地时区、要么显式换算**——epoch 不自解释，「data 有页面无」先查时间窗口再怀疑前端。
2. **Base UI 的 nativeButton 推断链断裂**：`ComboboxInput` 的触发器经 `InputGroupButton render={<ComboboxTrigger/>}` 渲染——函数组件 render 被推断为非原生 button，审核页 combobox 控制台刷出一屏警告。修复：显式传 `nativeButton` prop，警告归零。教训：**组件库的元素推断只看 render 形状不看最终 DOM——包装链超过一层就必须显式声明元素性质**。
3. **稀疏数据下 rank-quartile 全部塌进最高档**：34 行合成数据的非零热力格全部漆成 lv4——与 `ui-component/usage-heat.html` 参考实现公式逐字一致，属参照忠实而非缺陷。教训：**分位数分级在稀疏数据下退化是设计内行为**，验收时不要当成着色 bug 追。
4. **底栏激活态朱砂是设计而非违规**：`.cg-bb-item[aria-current='page']` 用 `--brand-text` 在 ui-system 与 proto.css 双侧逐字规定——**选中态不是转化点**。stray-vermilion 探针初版无豁免全矩阵误报。教训：**颜色普查探针必须先编码设计判例（选中/图例/品牌色阶豁免），否则会把设计裁决报成缺陷**。
5. **验证 rig 的会话配额与鉴权形态**：fork 用 Bearer JWT（响应体 `access_token`）而非 cookie 会话；`/api/option/payment_compliance` 拒 PAT 只收会话 JWT；会话活跃上限 50（HTTP 409），harness 反复登录撞顶后需 `UPDATE user_sessions SET status='revoked'` 清理。教训：管理面播种前先摸清鉴权形态与资源配额，409/401 的沉默成本远高于一次代码阅读。
6. **深探针的中文界面失配**：`/table/i.test()` 匹配不到「表格」——验收脚本按位置取 `tabs[2]` 兜底。教训：i18n 产品里验收脚本的选择器要么按语义 role/位置，要么按 i18n 键，永不按单一语言文案。
7. **用量数据的双表架构**：热力图读 `quota_data`（按小时聚合），用量明细读 `logs`（type=2）——播种必须两表同步，否则一面有数据一面空白，排查会误入前端。另：relay 流量播种在零渠道验证库不可能（404 model_not_found 即此义），合成 SQL 播种是唯一路径。

偏离与边界：**mobile-remote 遥控面路由不存在**——确认为 Stage 2 绿绿地，按任务裁决如实记录跳过；chat 为参数路由 `/chat/$chatId`（无独立静态页），皮肤面由 playground 场景覆盖；**渠道行操作未接入 ring-menu**（channels 有独立 `data-table-row-actions.tsx` 从未移植，ring-menu 落地范围裁决为仅密钥页）；审核破坏性前置与撤销三条款无失配数据可现场演示（验证库无 mismatch 态），组件级契约由单测覆盖；epay 品牌红裁决为内部一致——每个支付面只品牌化各自的主派发钮（充值单/creem 确认/订阅购买各一）；验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备。**报告级缺陷清单（不修，供后续批次）**：skip-link `bg-primary` 朱砂（上游存量）；billing-history 金额 `text-destructive`；two-fa 旋转器 `border-primary`；model-details-charts 翠绿 `#10b981`；`chart-theme.ts` FALLBACK_BASE 过期 hex；vchart 替换、DataTablePage 转化点、移动端底抽屉审核决策三项 follow-up。未提交 git——全部改动留在工作区。

### 落地后修复：胶囊导航点击死亡 + 导航标题双重翻译 · 2026-12-03

用户报告公开站胶囊导航点击无效。根因：**命中测试层叠**——`.cg-pubnav-wrap` 是绝对定位的覆盖层且在 DOM 中先于顶栏内容行（`relative`），同级定位元素按 DOM 序绘制，内容行容器与 flex-1 占位符把整个胶囊的命中区压在底下，胶囊看得见但点不到。修复：`shell.css` 给 `.cg-pubnav-wrap` 加 `z-index: 1`——wrap 自身 `pointer-events: none` 穿透区照常放行品牌与右侧按钮，只有胶囊在垫层之上接住点击。教训：**覆盖层导航的层叠契约要按命中测试推一遍，不是按绘制推**——pointer-events:none 只决定自己接不接，挡不住别人在你上面接；批一/批二的验收探针测的是「胶囊可见」而非「胶囊可点」，可见性探针对此类缺陷结构性失明。回归测试：`styles/__tests__/shell-capsule-stacking.test.ts` 钉死三件套（z-index + position:absolute、wrap 穿透、胶囊 auto），红绿互证过。

顺带修复两个同域缺陷：**导航标题双重翻译**——`useTopNavLinks` 返回的 title 已是翻译后文案，`public-header.tsx` 又套了一层 `t()`，中文界面下变 `t('主页')` 全键 missing 刷一屏控制台噪音且永远翻译不到；**页脚三键未入 locale**——'CodeGuys product family'/'API docs'/'Quick start' 在代码里 `t()` 但七语言文件都没有（i18n:sync 只比对 en 与其他语言键形，不扫源码使用面，此类缺失结构性漏网）。浏览器实证：胶囊中心命中 A 标签、点击 /market 导航成功、下拉菜单开合与 CodeY 菜单项导航成功、品牌与右侧三按钮命中正常、页脚渲染「API 文档/快速上手」。


### 主页复兴设计稿 v1 · 2026-12-03

`design/prototypes/home-revival.html`（单文件，双击即开）：按用户裁决把主页恢复为重新设计前的七节结构（hero+交换场景 / 网关板块 / 模型市场 / 充值与账单 / 供应方步进 / 开发者 / 收尾+三浮层），组件与样式全部出自新设计系统。四项用户裁决落实：①**真实交互不做演示**——访客点充值弹登录引导闸、已登录走真实充值语义（tiered-button 分档 + slide-confirm brand 轨成交），左下演示身份开关仅评审工具；②**交换场景保构图换语言**——三输入→统一入口→账本构图与包流动画保留，删装饰性格网，hairline 信号线 + 朱砂只给激活路由（轮换）与中枢光晕，回执条改票券行；③**首页内嵌市场恢复完整交互**（筛选/搜索/行点详情），接受与 /market 页重叠；④**三端适配是新工作**——浮层 morph 契约（桌面居中/移动底部抽屉同 DOM）、触屏 44px、市场窄端行变卡片（data-th 前缀）、步进器 2×2。每节附 恢复/调整/新增 三轨设计说明卡。CTA 层级裁决：朱砂只给买方转化（进市场/充值），发布模型改墨黑结构色（与生产 cg-btn-ink 同裁决）。

**验收方式与结果**：CDP 驱动 headless Chrome，file:// 直开（`/tmp/cdp-verify/hr-verify.mjs`）——**行为探针 24/24 全过**：渲染完整性（7 节 7 注 5 节点）、SMIL 包 3 条 + 激活路由轮换、胶囊导航命中测试（死亡点击回归契约）、锚点滚动、筛选收窄、空态显隐、行开详情（价格+按量估算）、访客充值闸、身份切换钱包两态、tiered 换算联动、slide-confirm 真拖动成交（余额 200→400）、步进器联动、复制反馈、桌面/移动零横向溢出、深色激活路由用品牌 token、移动端胶囊收进 menu-morph/表格卡片化/hero 单列/场景标签退化/触屏检测、morph 底部抽屉几何（满宽贴底抓握槽）、浮层打开时演示工具让位、零控制台错误；移动搜索放大镜点开过滤 6→1 实证。截图 `/tmp/cdp-verify/shots/final-*.png` 明暗双态人工复核。

验收中发现并修复的缺陷（教训记录）：

1. **`[hidden]` 被 display:flex 压过**：`.hr-mk-empty` 自带 `display:flex`，UA 样式表的 `[hidden]{display:none}` 优先级相同且排前，空态永驻。修复：显式 `.hr-mk-empty[hidden]{display:none}` 并加回归探针。教训：**自定义 display 的元素，hidden 语义必须显式夺回**——这条 proto.css 的 .scrim 已示范（`.scrim[hidden]`），业务样式里容易漏。
2. **Chrome 把 flex-end 序列化为 flow-end**：morph 断言 `alignItems==='flex-end'` 误报，几何断言（满宽贴底）才是真契约。教训：**对齐断言按序列化后值写宽松的「非默认」判断 + 几何双重证据**，别赌厂商序列化。
3. **reel 行高锁死 28px 不可参数化**（proto.js 契约注释原话）：首版手写 `.reel-digit` 行高覆盖会破坏滚带对齐——字号嵌进既定行高，不改行高。
4. **响应式容器纵横比必须锁死 viewBox**：首版 `aspect-ratio: 700/380` 而 SVG 是 `-100 0 900 380`，letterbox 后节点百分比定位全歪——容器比例 = viewBox 比例才能用「(x+100)/900」换算。
5. **file:// 下 clipboard API 被拒**：navigator.clipboard 抛错，退 execCommand 选区复制才能「双击即开也能复制」。
6. **验证矩阵的 localStorage 污染**：同一浏览器实例跨用例共享 file:// 源的状态（主题/身份/余额），截图叙事被污染——正式拍摄用 evaluateOnNewDocument 清存储开干净局；断言读取状态要读 PROTO.loadState() 而非界面残影。

未提交 git——设计稿与记录留在工作区待评审。

### 主页复兴生产落地 v1 · 2026-12-03

`web/src` 的主页复兴生产实现：按评审通过的设计稿（home-revival.html）把主页恢复为重新设计前的七节结构与交互，组件与样式全部出自新设计系统——**不是设计稿的照搬，是用生产件重述同一结构**。新建 `styles/home-landing.css`（hl- 前缀页面级样式，@layer components，颜色全语义 token）与九件生产组件：`exchange-scene.tsx`（三输入→统一入口→账本构图保留、格网删除；容器纵横比锁死 SVG viewBox 900/380，节点百分比定位与矢量坐标严丝合缝；SMIL animateMotion 输入包 keyed 按激活路由重挂载重启、输出包一次生成、3800ms 轮换、reduced-motion 全静止）、`hero-section.tsx`（NumberReel 模型数与最低输入价事实带）、`gateway-plate.tsx`（静态 SVG 图版）、`market-section.tsx`（取代 market-preview：全量 quotable 目录 cheapest-first 截六行、vendor chips 只列有模型的供应方按模型数排序、ElasticSearch 复用、行点详情、空态清滤）、`billing-section.tsx`（钱包卡登录态真实余额 formatQuotaWithCurrency / 访客引导语 + 示例回执 dl 账目行）、`providers-section.tsx`（四步步进器 aria-pressed 联动 story + 模型页预览卡）、`developer-section.tsx`（TerminalCard 复用，脚注诚实改写为「本部署与在售模型——只需填入你的 API 密钥」）、`closing-section.tsx`、`model-quote-dialog.tsx`（cg-morph 复用，价格格 + 20K/4K 样本成本 + 「充值后调用」全宽转化钮）；`home-landing.tsx` 重写为组合根。market-preview.tsx 与 billing-receipt.tsx 删除。四项用户裁决逐字落实：访客点充值走真实登录引导闸（redirectTo /wallet），已登录进真实 /wallet——**全页零演示数据**；发布模型按钮统一墨版结构色（cg-btn-ink），朱砂只给买方转化。i18n 新增 70 键 × 7 语言（顺手修复 ru.json footer 三键腐坏——遗留上游残片替换为正规译文）。

**验收方式与结果**：门禁全绿——`bun check -b` 1604 文件零类型错误；`bun run test` **3101/3101 用例全过**（含重写后的 landing.test.tsx 15 例：路由 href/访客闸/登录 href/ cheapest-first/筛选收窄/搜索空态清滤/行开浮层样本成本/回执标签/步进联动/发布按钮墨版）；`bun run lint` 零 error；`bun run format:check` 全绿；`bun run i18n:sync` 干净；`bun run build` exit 0；`bun run design:check` 通过。**浏览器实证**（CDP 驱动 headless Chrome，dev server + 网络层 fixture 注入 7 模型 4 供应方——真机目录为空，截图 `/tmp/hl-verify/shots/`）：**24/24 探针全过**——桌面：五节点/单激活路由/三包、统计带四事实、六行 cheapest-first（deepseek-v4→gpt-5.2-mini→cheap-model）、chips 收窄、搜索→空态→清滤恢复、行点 cg-morph 浮层含详情链、访客充值弹真实登录闸、发布钮全墨版、步进联动 story+状态、终端带本部署 origin 与 cheapest 模型、零横向溢出零控制台错误；深色：激活路由品牌朱砂 `rgb(210,52,31)` 实测着漆；移动 390×844：hero 单列、节点标签退化为图章、市场行变卡片表头隐去、步进 2×2 触达 87px、**报价浮层底部抽屉满宽贴底抓握槽**；桌面明暗与移动截图人工复核符合设计稿。

验收中发现并修复的缺陷（教训记录）：

1. **Tailwind v4 的 translate 独立属性陷阱——cg-morph 底部抽屉浮空半截（存量生产 bug，本批根治）**：移动视口报价浮层 rect.bottom 距视口底 210px。根因三层：①Tailwind v4 的 `-translate-x/y-1/2` 写的是独立 `translate` 属性（值为 `var(--tw-translate-x) var(--tw-translate-y)`），不是 transform——quartz.css 的 cg-morph 规则只重置 `transform: none`，位移原样生效；②源里补 `translate: none` 也没用——样式管线（tailwind/lightningcss）把它降级编译成 `transform: translate3d(0,0,0)`，而 transform 复位不了 translate 属性；③赢法是**把工具自己的变量归零**：`--tw-translate-x: 0; --tw-translate-y: 0`，任何编译模式都有效。此缺陷影响所有 cg-morph 浮层（市场页三个在内），属批二引入的存量 bug，本批修复并对全站移动端用户生效。教训：**覆盖 Tailwind v4 位移工具时，重置 transform 是假动作，必须变量归零**；几何断言（getBoundingClientRect）胜 computed-style 断言——定位元素的 top 即使层叠赢家是 auto 也返回解析后像素值。
2. **axios 走 XHR 不走 fetch——fixture 注入 silently 无效**：首版验证脚本 wrap window.fetch 注数据，页面照拿空目录。修复：Puppeteer `page.setRequestInterception(true)` + `page.on('request')` 对 /api/pricing 与 /api/status 应答 fixture JSON。教训：**本仓前端 HTTP 栈是 axios/XHR，网络层 Mock 必须在协议层（CDP 拦截），不在 window.fetch 层**。
3. **format-with-protected-headers 的剥-写-回贴循环一次不收敛**：format:check 反复标记同一批文件而全量 --write 后内容不变。根因：剥头→oxfmt→回贴头的循环在内容位移的文件上非幂等。修法：逐文件手工 Python 循环（剥头→npx oxfmt --write→回贴）直至 format:check exit 0。教训：**收尾阶段的格式修复要跑到 check 真绿为止，一次 --write 不等于收敛**。
4. **测试环境渲染 i18n 文案的语言陷阱**：CDP 验收脚本按英文文案断言全灭——浏览器 UI 按 locale 检测渲染中文（「没有匹配的模型」非 "No matching models"）。教训重申批三记录：验收脚本选择器按语义 role/位置或 i18n 键，按文案则必须双语宽容。
5. **场景与图版的文案碰撞**：'CLAUDE' 同时出现在交换场景节点与网关图版 SVG、'Example record' 同时在 hero 回执与账本头——测试断言用 `within(.hl-stage)` / `within(.hl-ledger)` 作用域收窄解决，非产品缺陷。

偏离与边界：嵌入市场的行点详情浮层与 /pricing/$modelId 详情页并存（用户裁决接受重叠）；示例回执的 20K/4K 样本成本按 cheapest 模型实时计算而非固定数字；hero 统计带「最低输入价」随目录真实数据浮动；验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备；dev server 真实目录为空，fixture 注入只覆盖验收机——生产环境的真实渲染依赖后端真实目录（数据形态已由 pricing API 契约测试覆盖）。未提交 git——全部改动留在工作区。

### 全站上线回归修复 v1 · 2026-12-03

主页复兴落地后的全站验收回归（公开站五页 + 登录/注册 + 控制台 18 路由，桌面 1440 / 平板 834 / 移动 390 三档，CDP 驱动 headless Chrome 逐页探测着漆、几何、溢出与控制台噪音）发现七个上线级缺陷，全部修复并复验。这是**存量缺陷的总清算**——除滚动条发现性外全部先于本批存在，逐页验收才让它们显形。

验收中发现并修复的缺陷（教训记录）：

1. **data-slot 转发覆写——组合触发器的皮肤规则静默失效（根因级）**：17 个 Base UI 触发器原语（tooltip/dropdown/popover/select/dialog 等）硬编码 `data-slot='xxx-trigger'`；当它们以 `render={<Button/>}` 组合 Button 时，原语把 data-slot 作为 prop 转发（data-* 不在类型化 props 里），而 Button 把 `{...props}` 展开在自己的 `data-slot='button'` 之后——触发器槽位赢，`[data-slot='button']` 键控的皮肤规则（胶囊半径、墨版着漆）静默错过，channels 视图切换钮等处朱砂错着。修复：Button 剥掉传入 data-slot、把自己的放在展开之后恒赢；feature 身份属性（data-sidebar 等）不受影响。**教训：组合原语的 data-* 转发是隐式契约——props 展开顺序即层叠语义，身份属性必须最后写**。
2. **表格像素下限通胀——unsized 列的 150px 默认值把表格撑出视口**：`table-layout: auto` 下 colgroup 百分比宽只是比例提示，而 TanStack 给未声明尺寸的列默认 150px，`minWidth` 像素合计在内容自然宽恰好放下时也强制溢出——usage-logs 桌面端末列「详情」被推出视口且无滚动提示（1570px 幻影宽）。修复：非调整型表格不再下发像素 minWidth（`{tableLayout:'auto', width:'100%'}`），resizable 表保留像素预算。**教训：像素下限在 auto 布局里不是提示是命令——内容最小值已经够守门**。
3. **服务端过滤的孤儿 id——工具栏面片静默消失 + 控制台报错**：URL 驱动的过滤状态可以命名没有数据列支撑的服务端键（如 my-channels 的 bound）；TanStack 状态按列 id 键控，`table.getColumn()` 在 dev 对无支撑的 id 报错，工具栏 faceted chip 因此静默丢弃服务端过滤。修复：`useDataTable` 新增 `serverFilterIds`，每个无支撑 id 桥接一个隐藏直通列（不可见、不可排序、no-op accessor）——`getColumn` 可解析、面片渲染、dev 警告安静；`useTableUrlState` 返回声明过的 `serverFilterIds` 供八个特性表接线。
4. **墨版裁决未覆盖公开站——分页朱砂错着**：批三墨版裁决（控制台是工作面、结构动作用墨色）当时只声明 console 域；`.codey-public` 内的 default 变体（分页激活页）仍是朱砂。修复：墨版规则扩 `.codey-public` 与 `body:has()` 镜像；转化时刻用 `cg-btn-brand` 显式回朱砂（主页 hero/closing/钱包两钮）。**教训：颜色裁决的作用域要按域显式枚举——只写 console 就等于默认了其他所有域**。
5. **产品域下载钮朱砂——cyan 作用域内漏网**：products/codey 的下载链接在 `[data-product='codey']` cyan 作用域内仍用 `bg-primary` 朱砂。修复：`bg-(--product)` cyan + `text-(--on-product)`。
6. **滚动发现性——macOS 叠加滚动条只在滚动时现身**：平板宽 usage-logs 内容宽 1072 > 容器 726 属设计接受的横滚回退，但叠加滚动条零宽度零提示，末列隐形搁浅。修复：`cg-dt-scroll` 细滚动条（scrollbar-width: thin + text-1 18% 色拇指，webkit 4px），遵循 micro.css 垂直滚动区的既有重量；splitHeader 滚器带类、unified 经 `.cg-dt [data-slot='table-container']` 命中。
7. **验收脚本的两处假信号**：①`/^1$/` 匹配不到分页钮——按钮文本含 sr-only 前缀（「前往第 1 页」），探针必须按 data-variant 而非裸文案定位；②移动端 `.cg-dt` 不存在不是缺陷——keys/usage-logs 移动端本来就是定制卡列布局（截图实证），容器查询卡片转换只是通用回退。

**复验结果**：门禁全绿——`bun check -b` 1608 文件零类型错误；`bun run lint` 零 error（顺手修 market-section.tsx curly）；`bun run format:check` / `i18n:sync` / `design:check` / `build` 全过；`bun run test` **3112/3112 全过**（新增 9 例回归：button-data-slot 4 例钉死触发器组合契约、table-width 2 例钉死像素下限裁决、column-filter-sanitization 3 例钉死桥接列行为、scroll-region 2 例钉死滚器挂钩；删除 audit viewer 里钉住通胀行为的既有偶然断言——真契约已由 table-width 直接覆盖）。**浏览器复验全过**：channels 切换钮 `rgb(5,5,4)` 墨版 999px 胶囊 + `data-slot:button`；users 桌面端表格贴合零溢出；usage-logs 平板端滚器 thin 滚动条着漆可拖；定价页激活页码墨版；登录提交钮保持朱砂（codey-auth 在墨版域外属设计）；products/codey 下载 cyan `rgb(0,184,230)`；主页 hero/closing/钱包转化钮朱砂、发布模型墨版；my-channels 绑定面片交互 URL 同步；控制台零错误（登录前 401 属预期）。

偏离与边界：验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备；主页 `cg-pub` 自有皮肤体系（登录钮朱砂 6px 半径）经用户验收保留——「一屏一转化」裁决当时声明为 console 域，主页本身是转化漏斗不在其列；平板宽密集日志表的横滚回退是设计接受的降级路径，本次补的是滚动条的发现性而非消灭横滚。未提交 git——全部改动留在工作区。

### 表格视觉裁决:dense 连续表 + 托盘随内容收缩 · 2026-12-03

用户评审 users 页截图指出「白卡浮在灰托盘上不好看」。诊断三根因:①**变体错配**——DataTableView 的 auto 推断(≤10 行即 row-cards)让规范明言「连续表」的 dense 清单(用户/日志/审核)在稀疏页渲染成卡片,且分页末页会闪变体;②**托盘撑满**——DataTablePage fixedHeight 给托盘根 flex-1,稀疏表把灰缸拖到视口底,大片空灰读作未完工;③卡片对比度——n-50 托盘 vs 纯白卡仅一档明度差,0.5px 发线不足以分离。**用户裁决**:dense 表回归规范连续表(挽救卡片美学与 zebra 反转均否决);冷灰阶保持现状不暖化;托盘随内容收缩不再撑满。

**落地**:DataTablePage 新增 `variant` 透传;dense 十表(users/usage-logs/audit/channels/models/deployments/vendors/my-channels/redemptions/task-plugins/pricing)显式 `variant='continuous'`,keys/subscriptions 等真稀疏列表保持 auto(≤10 行卡片是规范本意);托盘根去掉 flex-1 改纯 min-h-0 clamp——稀疏表收在末行、dense 表照常满高内滚+粘性表头。回归测试 `layout/__tests__/tray-layout.test.tsx` 2 例(托盘不再拉 flex-1、显式变体胜过行数推断)。

**实证**(CDP,dev server):users 4 行连续表 trayBottom=lastRowBottom=454 零灰缸;redemptions 1 行同;keys 16 行 >10 阈值自动转连续表,内滚 scrollTop 225 生效、粘性表头偏移 0px;控制台零新增错误。

### 设计审计全量修复 v1 · 2026-12-03

全站静态审计（桌面浅色）后的用户裁决全量落地——按「推荐方案」逐项修复九项。裁决与实现对照：

1. **进度条语义色被皮肤压死（P0 真 bug）**：皮肤 `.codey-console [data-slot='progress-indicator']{background:var(--brand)}` 特异性 (0,2,1) 压过任意变体工具类 `[&_[data-slot=progress-indicator]]:bg-current` (0,1,1)——配额条的 healthy/warning/critical 逻辑一直正确却永不生效，全部渲染朱砂。修复：皮肤规则改 `:where()` 零特异性包裹，品牌色降为默认值，语义覆盖恒赢。教训：**皮肤与工具类交战时，皮肤必须用 :where() 自降身份——特异性战争在 CSS 层不在组件层**。
2. **keys 状态列「已…」截断（P0）**：根因不是列宽参数（minSize 在非调整型表格被忽略），而是 StatusBadge 的 `truncate` 使溢出内容的 min-content 贡献归零——`table-layout: auto` 协商时该列可被压到任意窄。修复：StatusBadge 新增 `truncate` 可选 prop（默认 true 兼容存量）；状态/到期徽章传 `truncate={false}`，文字不可断行不可截，列宽协商自然保住全词——这就是「保文字设最小宽」的内在实现。实证「已启用」48px 全显 scrollW=clientW。
3. **定价筛选芯片三缺陷**：①图标 SVG 自带 `<title>` 使可访问名称重复（"OpenAI OpenAI 2"）——芯片内图标 span 补 `aria-hidden`（标签已是可访问名，图标纯装饰）；②计数 `opacity-70` 把对比度 6.1:1 稀释到 2.6:1——去透明度；③「所有供应商」芯片与分节标题同名——分节改题「Vendors/供应商」。回归测试 filter-chips.test.tsx 3 例钉死。
4. **头像朱砂改中性（双根因）**：①`lib/avatar.ts` 按用户名哈希派生随机饱和 HSL——色环彩票，root 恰好抽到朱红，删除整个哈希机制（用量日志三处直用点同步清理）；②皮肤本身 `avatar-fallback{background:var(--brand-tint)}`——128px 米红巨圆正是此处，改 `--fill-2` 底 `--text-1` 字（亮 5.6:1 / 暗 5.9:1 双达标）。**教训：颜色裁决要搜两条链——数据派生色与皮肤着漆各自独立作案**。
5. **热力图密度改青阶**：micro.css 热度块内 10 处 `var(--brand)` 全改 `var(--chart-2)`（含图例、hover/sel 描边）——密度是数量不是转化，朱砂在节律视图上尖叫。`--chart-2` 主题自适应（亮 cyan-600/暗 cyan-500），实证 lv4 `rgb(1,196,244)`。
6. **火花线语义配对**：`summaryCardTone(key)` 语义映射取代数组位序——钱（todayUsage/usage）朱砂 accent-1、量（requests）青 accent-2，靛色 accent-3 从概览绝迹；helper 落 use-dashboard-config.tsx（组件文件禁出非组件导出——react-refresh lint 抓现行）。回归测试 summary-tones.test.ts 2 例。
7. **圆角统一**：审计原始发现「登录钮 8px」复核为误报（胶囊规则一直在生效）；真实分歧在分段控件——toggle-group 容器 8px 方盒配混角件、视图切换器 10px 盒裹 999px 件。修复：四处分段容器全胶囊化（toggle-group 容器 rounded-full + 融合件端点 rounded-l/r-full、view-mode-toggle、dashboard 两处图表分段）；主页 cg-pub 8px 体系按裁决不动。回归测试 toggle-group.test.tsx 2 例。
8. **主页垂直留白收紧**：`.cg-pub-section` padding-block 移动 64→40px、桌面 80→48px——节间合计留白 160px+ 收至 80/96px（裁决区间 80-120）。契约测试 section-whitespace.test.ts 3 例直接解析 CSS 钉住合计值域。
9. **设置表单 quiet-fill（P0 级一致性 bug）**：`FormControl` 用 `'data-slot':'form-control'` 覆写子组件槽位——控制台皮肤的 `[data-slot='input']` 选择器永远够不着表单字段，系统设置全页输入渲染成带框白卡。修复：FormControl 不再覆写 data-slot（仅两个测试引用该槽且都有 input 回退选择器）；实证设置页输入 slot=input、透明边框、fill-1 底 12px 半径。

**验收方式与结果**：门禁全绿——`bun check -b` 1615 文件零类型错误；`bun run test` **3127/3127 全过**（新增 12 例回归：status-badge-truncation 2、filter-chips 3、user-avatar 2、summary-tones 2、toggle-group 2、form-control-slot 1，加 section-whitespace 3 CSS 契约）；`bun run lint` 零 error；`format:check` / `i18n:sync` / `design:check` / `build` 全过。**浏览器实证**（CDP 驱动 headless Chrome，明暗双态）：keys 页进度条 `rgb(95,203,115)` 绿色语义生效、状态徽章全词、头像中性灰；定价芯片 aria-hidden/opacity 1/分节「供应商」/分段胶囊 999px；概览热力图 lv4 cyan、火花线 朱朱青 无靛；设置输入 quiet-fill；主页节距 96px；零控制台错误。五页浅色截图人工复核（final-keys/pricing/dashboard/settings/home.png）。

偏离与边界：审计范围是桌面浅色静态 pass——深色、移动、交互态、空/错/载态未审计；playground 与 market 空态重设计按裁决缓议（独立设计项目）；非 keys 表的状态徽章未批量加 truncate=false（裁决范围外，视觉风险自担）；验证在 headless Chrome 进行，未跑 Safari/Firefox/真实设备。未提交 git——全部改动留在工作区。

### 主页动效编排 v1 · 2026-12-04

用户点名的九项官网效果经设计分析后全量落地（先设计讨论、用户拍板「按推荐方案」）。设计核心:**九效果不是九个并列功能,按争夺的资源分四组编排**——进场序列(开场/渐显/遮罩)、滚动编排(视差/横滚/叙事)、常驻框架(吸顶/悬停)、持续氛围(跑马灯);滚动驱动权配给制,同屏动画 ≤2 组,持续运动源只有跑马灯一个,全部按石英令牌(220-420ms、enter 曲线)调音。逐项落地与裁决:

1. **开场动画 = hero 阶梯进场**(否决全屏 splash——回头客不该每次被拦):kicker 0 → 标题两行遮罩揭幕 70/150(overflow 裁剪框+内部升起) → lead 230 → 双钮 310 → 邀请行 380 → 统计带 460 → 场景 300ms 错峰;交换场景 SMIL 包流新增 `packetDelayMs` 延迟挂载(首演不藏在进场底下)。
2. **吸顶导航 = 冷凝不隐藏**(否决自动隐藏——目录型产品,滚动意图是阅读):滚过 120px 胶囊 44→38px、发线加深+弥散影;52px 栏体不动(命中面纪律),transition 合并进 `.cg-pubnav` 基座规则。
3. **滚动渐显 = 通用 `Reveal` 组件**:`useInViewOnce` 自实现(margin -15%、once、无 IO 环境视为已在视口)——**七节标题/控件/内容分组阶梯 60-120ms**;once 语义实证:快进跳过的内容留在 0,真看才显;交互物渐显是位置式,控件永不卸载。步进器四步按序 50ms 级联。
4. **悬停菜单 = Base UI 原生 openOnHover**:150ms 驻留开/200ms 宽限关,点击/键盘/触屏语义零改动(悬浮是纯增量)——手写 hover 意图层半途放弃,primitive 自带契约更完整。
5. **跑马灯 = vendor 名录带**:内容裁决唯一诚实选项是真实供应方名录(假回执流违反零演示纪律);按模型数排序与市场 chips 同规,36s 线性循环、双份轨道无缝、悬停/聚焦即停(WCAG 2.2.2)、边缘渐隐遮罩;**<8 条退化为静态居中行**(循环填空是破绽不是氛围);读屏只读 sr-only 摘要一份。
6. **微视差**(否决多层剧场):hero 场景列 500px 滚动滞后 30px、公共氛围辉光 0.2 速率漂移——只动氛围层与场景件,内容永不脱离阅读框;触屏/reduced-motion 全关。
7. **横向滚动 → 否决滚动劫持**,并入滚动叙事块(见 9);原生吸附滑轨留作后续市场精选轨的候选形态。
8. **遮罩展开**:标题行 overflow 揭幕(开场)+ 收尾节墨圆 `clip-path: circle(0→120%)` 600ms——**全页唯一戏剧性配额花在转化时刻**;整节反色,发布钮翻转 `cg-btn-ink-inverse`(新增 quartz 变体)。
9. **滚动叙事 = 网关板块单块钉住**(否决全页叙事——市场节是工具不是故事):桌面 280svh 行程 + 原生 `position:sticky` 吸顶(不是 JS 劫持),三条输入路径按阅读序 0.04-0.52 区间依次 `pathLength` 绘出、账本输出 0.56-0.86 收尾——顺序即故事;移动/reduced-motion 渲染静态全绘板块,零钉住零叙事税。`useScroll` 与绘制变换收进仅叙事态挂载的 `NarrativePin`(reduced 环境下 ref 水合竞态实证教训)。

**验收方式与结果**:门禁全绿——`bun check -b` 1622 文件零类型错误;`bun run test` 全量过(新增 21 例回归:reveal 2、vendor-marquee 5、gateway-plate 2、public-header 冷凝/点击 2、home-motion-contracts 10 CSS 契约);lint 零 error;format/i18n:sync(新键『Model providers on sale』七语言)/design:check/build 全过。**浏览器实证**(CDP 驱动 headless Chrome,fixture 注入 9 vendor/18 模型,明暗双态+移动 390):**17/17 探针**——hero 进场终态 opacity/transform 归位、遮罩行 2 条、包流延迟挂载 3 条、跑马灯双轨+动画+悬停暂停、悬浮菜单受信 pointermove 开合、顶部 44px/滚动 38px 冷凝、钉住 pinTop 0 + 输入满绘/输出渐进 0.17/末段满绘、渐显 before 0 after 1(once 语义)、墨圆 circle(120%) + h2 奶油色反转、桌面/移动零横向溢出零控制台错误、移动无钉住结构纯静态板块。截图 light-top/light-narrative/light-closing/dark-closing/dark-hero 人工复核。

验收中发现并修复的缺陷(教训记录):

1. **负 z-index 墨盘沉底——`z-index:-1` 没有父级层叠上下文就是隐形**:首版墨盘 circle(120%) 计算值全对但视觉零着墨——父无 stacking context 时伪元素沉到 body 不透明背景之下。修复:`.hl-closing` 加 `isolation: isolate`。教训:**负 z 层叠前先问父级有没有自己的层叠上下文;计算值全对 ≠ 像素着漆,截图复核不可替代**。
2. **分层级联打败特异性——页面层覆写静默输给 utilities 层**:发布钮翻转规则写在 home-landing.css(@layer components),`cg-btn-ink` 基座在 quartz.css(@layer utilities)——(0,3,1) 输给 (0,1,2),层序优先于特异性。修复:新增 `cg-btn-ink-inverse` 变体入 quartz 同层、组件按 inked 条件切换类。教训:**跨层覆写是假动作——同层变体或显式层序才是答案**(继 :where 降特异之后第二条层叠战争定律)。
3. **Reveal 无 IO 环境假隐藏**:jsdom 无 IntersectionObserver,inView 永续 false 时 initial={false} 把首帧钉在 opacity 0——降级反而比不降级更糟。修复:无 IO 环境与 reduced-motion 同路,直出纯 div。教训:**降级链每一环都要有自己的测试,不能只在 happy path 验证 happy path**。
4. **useScroll ref 水合竞态**:reduced-motion 分支里 useScroll 初始化后组件卸载,motion 抛 "Target ref is defined but not hydrated" 未捕获异常。修复:scroll 钩子与变换收进仅叙事态挂载的子组件——**条件 hooks 的正确形态是条件挂载,不是注释里的警告**。
5. **西里尔字符经工具调用传输层丢失**:i18n 俄语值两次写入为空格串——echo/heredoc 路径剥非 ASCII 不可控。修法:base64 编码写入 + 码点断言验证。教训:**非 ASCII 内容写文件必须走编码通道(base64)或 Write 工具,写完按码点验收**。
6. **探针两犯作用域陷阱**:SVG path 计数收入 Check 图标(6 vs 4)、移动探针断言钉住结构存在而非缺席——断言选择器必须带类作用域,缺席态也是契约。教训重申:测试断言按语义 role/类作用域,不按文档序第一个匹配。

偏离与边界:交换场景轮换保持 3800ms 定时器(hero 内钉住无意义,叙事块用网关图版代替——设计稿原话「交换场景改滚动驱动」按素材在场原则落位网关图版);fr/vi/ja 译文为机器初译未审校;「精选模型」原生横滑轨未做(裁决为后续候选,非本期范围);验证在 headless Chrome 进行,未跑 Safari/Firefox/真实设备;触屏 parallax 关闭按 pointer:coarse 探测,平板键鼠混合环境取 coarse。未提交 git——全部改动留在工作区。

#### 网关图版视觉重设计 · 2026-12-04(同日,用户裁决「太丑,没有美感」后返工)

首版图版是组织架构图式的失败:六个等权圆角胶囊 + 直线折线 + 9px 全大写标签——无层级、无品牌、无美感。重设计按 frontend-design 流程先定稿:**图版是仪器不是组织架构图,层级即故事**。

- **叙事主角**:「/v1」端点是全图唯一实心墨块(88×48 圆角矩形,奶油反色文字,title 级 15px 字号)——供应商退成名字(10.5px 正体,Claude/OpenAI/DeepSeek 右对齐贴线),账本退成无框结构。暗色态自动反转为奶油块墨字(--accent/--on-accent 令牌自带)。
- **流而非折线**:三条输入改三次贝塞尔汇入(直线只配组织架构图),笔触 text-1@24% 1.4px;**汇出流 2px 加重——并流后的流量物理上更重**。
- **账本 = 无框线条堆**:四行圆头线长短不一(真账目就不整齐),**最新一行朱色——会计的红墨水,全图唯一朱砂配额**;先前帧里的芯片框全部拆除。
- **叙事绘序修正**:账本说明文字并入 ledger 组的淡入——给尚未落笔的条目贴标签破坏绘序故事。
- 朱点改 cx 207(贴墨块内缘),账本行距 10px 收紧,说明文字靠近行堆。

**验收**:16/16 回归全绿(gateway-plate 新增层级行为断言:正体供应商名表列/唯一墨块/账本四行一朱;home-motion-contracts 新增三例 CSS 契约:墨块 --accent/--on-accent 反转、朱色仅属最新行、汇出 2px 重于输入 1.4px);`bun check -b` 零错;lint/format/i18n:sync(新键「Usage ledger」七语言,码点验收)/design:check 全过。浏览器实证:浅色钉住终态/中段绘序/暗色/移动静态四态截图人工复核,零横向溢出零控制台错误。陷阱记录:预览截图在 Reveal 渐显动画中途会拍到半透明态,**实证截图必须等进场动画沉降后截取,泛白伪影不能当设计缺陷修**。未提交 git。

##### 钉住舞台化 · 2026-12-04(同日第二轮,用户裁决「背景太空,高度太高」)

图版重设计后用户第二轮反馈:钉住期间板块只是白墙中央的小卡片——pin 100svh 视口 vs 板块 ~240px,上下全是死白;280svh 行程后半段是无内容死滚。三轮探索被否:巨版 logo 水印(透明度一低就像矩形补丁/污渍,logo 需要的是形而不是块)、放大卡片(1728 实证:板块变大只暴露内容撑不满)。**定案:拆卡、满幅、台阶纹**——pin 期间不再是「白墙上漂卡片」,整个视口就是场景:

- **无卡舞台**:`.hl-plate` 卡片退场,叙事态改 `.hl-stage`——标题居顶作为场景说明,图版 92vw 满幅横贯(负 margin 抵消内容列内边距,pin 上 overflow:clip 兜住),三条溪流起点移到 x=0 从**画外**汇入(汇聚是作用于场景的力,不是卡片里的图)。静态态(移动/reduced)保留卡片与卡内起点,两套几何常量分离。
- **台阶死线**:品牌像素阶梯提炼成周期波砖(五降三升,每跳整 15 单位,周期边界与内部跳跃不可分辨,横向无缝平铺)——`staircase-tile.svg` 经 mask-composite 叠上向渐隐,96px 高贴视口底,语义正是**账本在地上沉积**;随叙事进度 ±24px 慢速漂移。
- **垂直节奏重算**:pin 钉死 `height: 100svh`(原 min-height 让 padding 把 pin 撑高 120px 变成死带);行程 280svh→200svh(后半程死滚消除);图版 margin-block:auto 在文案与死线间自由居中,任何视口高度下三段(标题/巨图/地面)呼吸均衡。
- 1728×1117 大屏实证构图成立;暗色奶油节点为全场唯一亮物;移动 375 实证静态板块完好零溢出。

**验收**:3154/3154 全量绿;新增三例舞台契约测试(满幅 bleed/pin 钉死 100svh/台阶纹渐变平铺合成)加原有三例图版层级契约;lint/typecheck/format/i18n/design:check 全过;明暗双态+移动截图人工复核,零控制台错误。新陷阱记录:**SVG width:100% 在无宽度中间包装里循环依赖**——svg 无内在宽度时 100% 解析失败回退 300px 默认宽,包装必须带定宽;**mask-composite 双层语法** webkit 用 source-in/标准用 intersect,两属性都要写;视口仿真在每次 location.reload 后可能被面板重置,大屏实证要在导航后重新设置。未提交 git。

###### 类名碰撞事故与舞台收敛 · 2026-12-04(同日第三轮,用户实证「顶部和中间都坏了」)

**事故**:叙事舞台命名 `.hl-stage` 撞上交换场景面板早已占用的同名类——双向污染:hero 场景面板被叠上 `min-height:100svh`+居中+padding,鼓成一个视口高的空灰盒,stats 统计带被挤出一屏之外(图1);叙事舞台自身也吃进面板样式。教训:**hl- 前缀防的是跨文件碰撞,同文件内两个组件同名才是漏网之鱼——新类命名前先 rg 全仓**。叙事舞台改名 `.hl-nstage`,事故修复(hero 429px/场景 367px/stats 紧随),并新增契约测试断言 `.hl-nstage` 区块内不得裸写 `.hl-stage {`。

**收敛**:修复过程中尝试了满幅出血构图(图版绝对定位横跨视口),1728 实证二连败——svg 放大后与居中文案必然相撞、供应商标签被裁出画外。撤回:图版回到文档流、宽度 min(92vw,1500px)。**出血是错误乐器,舞台构图靠三个节拍成立:顶部题注、中央仪器、底部地线**。同时发现的布局真因:flex 子元素带负 margin 时自身宽度在 margin 内侧计算,出血在 flex 流里结构上不可能(撤回后无实际影响,存档备查)。

最终验收:3158/3158 全量绿(+4 舞台契约),lint/typecheck/format/i18n/design:check 全过;1728 明暗双态 hero/钉住区/移动端截图复核,零控制台错误。未提交 git。

###### 顶栏净空治理 · 2026-12-04(同日第四轮,用户裁决「导航栏和顶部区域没有间距」)

**缺陷本质**:顶栏 fixed 悬浮必然压住下方内容,而净空从来没人负责——公开页长出了四种手工补偿:默认容器 pt-20、legal/model-details 页 pt-24/28、`.cg-pub` 系(home/market/rankings/subscriptions/catalog)**零补偿**(首内容直接压进栏底,移动端栏高 56px 时 h1 视觉藏在栏后 −16px)、about 页零补偿。实测签名:`/pricing` 移动端 `barBottom:56, h1Top:40`。

**裁决:净空是外壳的责任,一次性在根部支付**。`.cg-public-shell` 类挂上 PublicLayout 两个分支,`padding-top: var(--app-header-height)` 一处付清;默认容器撤 pt-20、legal/model-details 撤 pt-24/28 改 pt-10/sm:pt-14(保持其原有视觉总高);锚点scroll-margin-top `calc(token + 8px)`——页内锚点不再被固定栏吃掉(hero「发布到 CodeGuys」#providers 实证落点栏下恰 8px)。hero 首屏框架的 52px 字面量改 token,移动端 56px 压缩第一次被正确计入。

**连环三陷阱(全部实证,层叠战争第三定律)**:
1. 移动端 token 覆盖原写在 shell.css 且作用域 `.codey-console/.codey-public`——**主页外壳按裁决不带 .codey-public,覆盖在唯一最需要它的页面上失效**。
2. 移到 `:root` 后依然静默失效:shell.css 的规则在 `@layer utilities` 内,而 theme.css 的基础定义**无层**——无层规则永远胜过有层规则,与书写顺序无关(分层级联定律的推论:覆盖变量前先查基础定义在第几层)。
3. 移进 theme.css 后仍然无效:两条无层同特异自定义属性按**源码顺序**决胜,覆盖写在前=全宽度死代码。终态:压缩覆盖必须无层、与基础定义同文件、且排在其后——三条缺一不可,契约测试逐条把守。

**验收**:3164/3164 全量绿(+6 净空契约);lint/typecheck/format/i18n/design:check 全过;实证矩阵:1728 hero 文案栏下 190px/跑马灯折叠线露头 166px、375 移动端 kicker 栏下 64px、/pricing 移动端 h1 从 −16px(被压)到 +46px、/market 栏下 76px、#providers 锚点精确落栏下 8px。design:check 的 home-isolation 不变量以类序调整兼容(cg-public-shell 后置,'codey-public bg-background' 字面量保留)。未提交 git。
