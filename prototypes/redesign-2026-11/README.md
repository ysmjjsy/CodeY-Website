# CodeGuys Redesign 2026-11 · Terminal Ledger / 终端账本

高保真静态原型，用于确认 CodeY-Website 整体视觉方向。**不是生产代码**，不参与构建。

## 怎么看

在仓库根目录（`CodeY-Website/`）启动任意静态服务器：

```bash
python3 -m http.server 5191 --directory prototypes/redesign-2026-11
```

打开 <http://localhost:5191/>（或 `index.html`），通过右下角导航切换页面；右上角可切换亮/暗主题（会记忆）。

页面：

| 文件 | 内容 |
| --- | --- |
| `index.html` | 设计总览：原则、色彩、字体、组件、页面索引 |
| `home.html` | 首页（保留右上角 Token 交换舞台，其余区块重构） |
| `subscription.html` | 订阅（自适应方案卡、比较表、FAQ、购买流程） |
| `market.html` | Token 市场（筛选轨、网格 / 账本双视图、交易票据） |
| `pricing.html` | 模型广场（报价板） |
| `console.html` | 控制台 Overview |
| `sign-in.html` | 登录 |

订阅页的 `1 / 2 / 3` 方案与市场页的 `7 / 2 / 1` 数据量是原型演示开关，用于检查 1、2、3 项时的自适应布局；也可以直接用 `?plans=1` 或 `?packages=2` 打开对应状态。

## 保留什么

- **朱红主色**（品牌）与**电光青点缀**（数据/在线状态）。
- **首页右上角的 Token 交换舞台**：六边形核心、信号路径、节点、回执条按原样保留，仅让容器融入新画布。
- 现有产品结构、导航层级与全部业务能力。

## 方向：Terminal Ledger / 终端账本

CodeGuys 的本质是「模型接入 + 计量 + 结算」：每次调用都有价格、有记录、有回执。视觉语言因此选择**精密仪器 / 账页**，而不是常见的 SaaS 卡片堆叠。

四条原则：

1. **线优先于块** —— 用 1px 细线与网格建立层级，不用投影和漂浮卡片。页面像一张排好的账页。
2. **数字用等宽** —— 价格、token、耗时、ID 一律 tabular 等宽、右对齐；数字列天然对齐。
3. **朱红是印章，青色是信号** —— 朱红只用于主操作、当前状态与品牌标记；青色只用于实时数据、链接与在线状态；其余保持中性。
4. **同一套语言，两种密度** —— 公开页大字号与留白；控制台收紧到 12–13px 与 32px 行高，但字体、线条与标记完全一致。

### Foundations

- **画布**：亮色暖纸 `#F5F4EF` + 白色面板；暗色沿用现有黑曜石层级（`#0B0D10` → `#111419` → `#171B21`）。
- **字体**：拉丁标题与正文 Public Sans（项目已有 `@fontsource-variable/public-sans`）；中文回落 PingFang SC / 微软雅黑；数据与代码 IBM Plex Mono（可先用 `ui-monospace`，后续再加 `@fontsource`）。
- **圆角**：按钮/输入/导航 6px，卡片/面板/表格容器 10px，标签 4px；状态点与头像可用圆形。
- **边框**：全部 1px 细线；仅浮层使用投影。
- **网格**：96px 淡网格贯穿页面；内容容器 1320px；区块编号 `01 / 02 / 03`。
- **动效**：140–200ms ease-out；数字滚动、线条绘制；尊重 `prefers-reduced-motion`。

### 组件语言

- 按钮：小圆角印章，主按钮朱红填充，次按钮细线描边，文字按钮下划线悬停。
- 输入：1px 细线 + 6px 圆角；聚焦时墨色边框 + 朱红浅环。
- 标签：4px 圆角、11px 大写、带状态点。
- 卡片：扁平单元格；统计格用共享细线（`gap:1px` + 背景线）拼成账本。
- 表格：行号列 + 大写微标签表头 + 等宽数字 + 细线行分隔，悬停浅色。
- 侧栏：索引化分组；当前项朱红 2px 左边条 + 浅红底。
- 图表：1.5px 细线、细网格、等宽轴标签；朱红/青色双序列。

## 页面要点

- **首页**：Hero 左文案、右交换舞台保持不变；下方 01 报价板 → 02 额度与计费 → 03 供应方 → 04 开发者 → 收尾 CTA，全部改为编号账页节奏。
- **Token 市场**：包列表改为账本网格（共享细线），卖家、模型比例、价格、有效期同屏对齐；筛选与搜索在工具条内。
- **模型广场**：报价板表格，输入/输出/缓存价格等宽对齐，附 7 天走势与状态。
- **控制台**：侧栏索引化；统计格、用量趋势、模型分布、最近调用、快捷操作、服务健康共用一套细线与等宽数字。
- **登录**：左侧深色品牌面板（系统状态），右侧编号字段表单；保持克制仪式感。

## 落地到真实代码（建议分期）

**P0 · 设计基座**（改完全站可见）

- `web/src/styles/theme.css`：替换颜色/圆角/字体 token，新增 `--vermilion-text`、`--surface-*`、`--line-*`；亮暗两套。
- `web/src/styles/index.css`：网格背景、账页区块节奏。
- **不新建基础组件**，只调整现有 `web/src/components/ui/*` 的 variant 与样式：`button.tsx`、`input.tsx`、`badge.tsx`、`card.tsx`、`table.tsx`、`tabs.tsx` 等（小圆角、细线、印章按钮）。
- 已有业务封装优先复用：`@/components/data-table`、dashboard 的 `stat-card`、`empty-state`、`loading-state`、`error-state`、`confirm-dialog` 等；仅在确有视觉/能力缺口时补充，并在变更说明中记录缺口。

**P1 · 公开页**

- `web/src/components/layout/components/public-header.tsx`、`footer.tsx`：细线 + 等宽微标签。
- `web/src/features/home/components/tm/*`：保留 `tm-exchange-scene`，重构其余 section 的排版与表格。
- `web/src/features/market/*`、`web/src/features/pricing/*`：列表/报价板改为账本网格与表格。

**P2 · 控制台**

- `web/src/components/layout/components/app-sidebar.tsx`、`app-header.tsx`：索引化分组、当前项左边条、面包屑命令栏。
- `web/src/features/dashboard/*`：统计格、图表、最近调用表、快捷操作。
- 通用 `data-table`、表单、设置页按同一密度调整。

**P3 · 认证与次级页面**

- `web/src/routes/(auth)/*`、`web/src/features/auth/*`：左右分栏、编号字段。
- 文档、排行榜、订阅、钱包、Key 管理、用量日志、系统设置按同一语言铺开。

**P4 · 打磨**

- 亮暗对比度（WCAG AA）、键盘焦点、reduced-motion、响应式（375 / 768 / 1024 / 1440）。
- 补充受影响组件的回归测试；运行 `bun check -b`、`bun run lint`、`bun run build`。

## 约束

- 继续使用现有组件与业务封装；不引入新依赖（字体优先用已安装的 Public Sans）。
- 所有文案走 i18n；原型中的中文仅为示意。
- 不改动计费、认证等服务端行为；本方向只涉及展示层。
