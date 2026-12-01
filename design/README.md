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
