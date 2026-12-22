/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import fs from 'node:fs/promises'
import path from 'node:path'

const localesDir = path.resolve('src/i18n/locales')
const locales = ['en', 'zh', 'zh-TW', 'fr', 'ja', 'ru', 'vi']

const translations = {
  en: {
    headline: 'Persistent Bots that carry real work forward',
    hero: 'CodeY is a desktop app made of persistent Bots. Each Bot keeps its own conversation, memory, permissions, and deliverables across restarts. Give it work in a thread, approve consequential actions when they appear, and open the finished files in the same workspace.',
    short: 'Persistent AI companions for desktop work',
    docTitle: 'Desktop Bots for real work',
    footer: 'CodeGuys product family',
    docIntro:
      'CodeY is a desktop app made of persistent Bots. Each Bot keeps its own conversation, memory, permissions, and deliverables across restarts. You give it work in a thread, approve consequential actions when they appear, and open the finished files in the same workspace. Bots can also work in group conversations, take delegated work, or continue on a paired device.',
    docGateway:
      'CodeY is not another gateway. It can use a local model, an official model after sign-in, or a provider you configure yourself. Sign-in is optional; local models and custom providers work without an account.',
    docInstall:
      'Download a packaged build and open a project folder. The desktop app runs the Bot runtime in the same process; there is no separate daemon to install or manage.',
    docBuild:
      'Building from source needs Node.js, pnpm, and Rust, plus the system libraries the desktop shell asks for. The build produces the desktop application.',
    docRuntime:
      'Every conversation is a durable thread. A submitted message becomes a run, and the transcript is the source of truth for what the model sees and what the interface shows. File changes keep checkpoints so a discarded branch can be restored.',
    docRuntimeTitle: 'Threads, runs, and recovery',
    docRuntimeSummary: 'Durable threads and checkpoints.',
    docRuntimeSecond:
      'The runtime lives inside the desktop process. Threads can continue across restarts, and work can be queued, handed to the background, or resumed from its recorded state.',
    docModelsSummary: 'Local, official, or your own provider.',
    docModelsOne:
      'Choose a local model, sign in for official models, or add your own provider with its API key. Sign-in is optional; local models and custom providers work without a CodeGuys account.',
    docModelsTwo:
      'If you do use a CodeGuys key, its existing billing, quotas, and provider routing apply. Changing a price or a channel there changes what that key can spend and which provider answers it.',
    docCollab:
      'CodeY can split work across threads, spawn short-lived subagents, delegate work to another Bot, run scheduled tasks, and hold group conversations with bounded replies. Paired devices can read work and approve once, but administrative actions stay on the desktop.',
    docPlugins:
      'Plugins add skills, artifact lenses, connectors, and channel adapters. Installation consent is bound to the exact plugin bytes; opening a file never grants write access, and a connection means an MCP server rather than a channel account.',
    cta: 'Open the current CodeY docs',
    boundaries: 'Boundaries and recovery',
    proofTitle: 'One thread, with the work and the evidence together',
    docSectionCollab: 'Bots working together',
    docSummaryCollab: 'Threads, delegation, and group conversations.',
    docCollabSecond:
      'Each thread owns its transcript and run state. Delegation keeps the target Bot’s own trust mode, and a group conversation runs under a declared policy instead of a fixed summarizing host.',
    docSummaryPlugins: 'Extend the desktop, with exact consent.',
    docPluginsSecond:
      'Official and local plugins share the same capability seams. A consequential action still waits at the approval card, and permission rules remember only what the card actually showed.',
    proofLead:
      'Follow the conversation, then open the deliverable. A consequential action waits for a clear decision.',
    stageTitle: 'Deliverables, not just chat',
    stageLead:
      'Open the finished sheet or chart in the same stage. Rendered previews are evidence; only deliverables enter the Outputs and resource library.',
    approval: 'Waiting for your approval',
    approvalDetail: 'Send the quarterly report by email',
    approvalNote:
      'The card shows exactly what the approval covers. Nothing else is implied.',
    mindTitle: 'Memory, mind, and soul',
    mindDesc:
      'A Bot remembers facts in memory, distils judgment into mind, and keeps a soft soul that shapes tone without acting as a rule. You can inspect and correct what it keeps.',
    collabTitle: 'Threads and delegation',
    collabDesc:
      'Subagents, delegation, group conversations, and scheduled tasks all live on threads. Each piece of work keeps its own history and can be resumed.',
    pluginTitle: 'Plugins and connections',
    pluginDesc:
      'Install official and local plugins, add artifact lenses and channel adapters, and connect MCP servers. Consent is exact and revocable.',
    boundaryTitle: 'You decide the boundary',
    boundaryDesc:
      'A consequential action waits for approval. The card states exactly what is covered; paired devices can approve once but cannot grant standing permission.',
    recoverTitle: 'Changes you can roll back',
    recoverDesc:
      'File edits keep checkpoints. Discarding a branch restores the files that branch changed, and opening a document never grants write access.',
    multiTitle: 'Continue on another device',
    multiDesc:
      'Pair a phone or tablet to follow work and approve a pending action. Peer studios let trusted studios collaborate without putting work on a public platform.',
    modelTitle: 'Bring your own model source',
    modelDesc:
      'Use a local model, sign in for official models, or point CodeY at your own API. The account is needed only for official models and the phone relay.',
    analysisLabel: 'Conversation',
    readFile: 'Read source notes',
    editFile: 'Update the report',
    deliverFile: 'Deliver a spreadsheet',
    artifactLabel: 'Outputs',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: 'Trace',
    traceOne: 'Search the resource library',
    traceTwo: 'Prepare the deliverable',
    galleryAlt: 'CodeY conversation with the artifact stage open',
    chartAlt: 'CodeY artifact stage with a versioned spreadsheet',
    orbitAlt: 'CodeY artifact stage with a versioned spreadsheet',
  },
  zh: {
    headline: '会把工作往前推的持久 Bot 们',
    hero: 'CodeY 是由持久 Bot 组成的桌面应用。每个 Bot 都有自己的会话、记忆、权限和交付物，并在重启后继续。你在线程里派活，关键动作出现时再审批，完成的文件就在同一工作台打开。',
    short: '桌面工作台里的持久 AI 伙伴',
    docBuild:
      '从源码构建需要 Node.js、pnpm 和 Rust，以及桌面外壳所需的系统库。构建产物就是桌面应用。',
    docRuntimeTitle: '线程、运行与恢复',
    docRuntimeSummary: '持久线程与检查点。',
    docRuntimeSecond:
      '运行时位于桌面进程内。线程可以跨重启继续，工作可以排队、转入后台，或从记录的状态恢复。',
    docModelsSummary: '本地、官方或你自己的接口。',
    docModelsOne:
      '选择本地模型、登录后使用官方模型，或用 API 密钥添加自己的接口。登录不是必需：本地模型和自定义接口无需 CodeGuys 账号即可工作。',
    docModelsTwo:
      '如果你使用 CodeGuys 密钥，该密钥现有的计费、配额和路由规则仍然适用。在那里改价格或通道，会改变这个密钥能花多少以及由哪个模型应答。',
    footer: 'CodeGuys 产品家族',
    docTitle: '处理真实工作的桌面 Bot',
    docIntro:
      'CodeY 是由一组持久 Bot 组成的桌面应用。每个 Bot 都有自己的会话、记忆、权限和交付物，并在重启后继续。你在线程里派活，关键动作出现时再审批；完成的文件就在同一工作台打开。Bot 也能参与群聊、承接委派，或在配对设备上继续。',
    docGateway:
      'CodeY 不是另一套网关。它可以使用本地模型、登录后使用官方模型，也可以使用你自行配置的接口。登录不是必需：本地模型和自定义接口无需账号即可工作。',
    docInstall:
      '下载安装包，打开一个项目目录即可。桌面应用在同一进程内运行 Bot 运行时，不需要另外安装或管理 daemon。',
    docRuntime:
      '每段对话都是一个持久线程。提交的消息会变成一次运行，会话记录是模型所见与界面所示的唯一真相源。文件改动保留检查点，丢弃分支时可以恢复。',
    docCollab:
      'CodeY 可以跨线程拆分工作、创建短期子代理、把任务委派给另一个 Bot、运行定时任务，并进行有回复上限的群聊。配对设备可以读取工作并审批一次，但管理操作仍留在桌面端。',
    docPlugins:
      '插件增加技能、产物查看器、连接器和渠道适配器。安装同意绑定插件的确切字节；打开文件不会授予写权限；连接指 MCP 服务，而不是渠道账号。',
    cta: '查看当前 CodeY 文档',
    boundaries: '边界与恢复',
    proofTitle: '一条线程里，工作和证据在一起',
    docSectionCollab: 'Bot 协同工作',
    docSummaryCollab: '线程、委派与群聊。',
    docCollabSecond:
      '每个线程拥有自己的会话记录与运行状态。委派沿用目标 Bot 的信任模式，群聊按声明的策略运行，而不是由固定的主持人总结。',
    docSummaryPlugins: '扩展桌面，授权精确。',
    docPluginsSecond:
      '官方与本地插件共用同一套能力接缝。关键动作仍会停在审批卡上，权限规则只记住卡片实际展示的内容。',
    proofLead: '先看会话，再打开交付物。关键动作会等你明确决定。',
    stageTitle: '交付物，不只是聊天',
    stageLead:
      '在同一舞台打开完成的表格或图表。渲染预览只是证据，只有交付物进入产出与资源库。',
    approval: '等待你的审批',
    approvalDetail: '通过邮件发送季度报告',
    approvalNote: '审批卡只覆盖它显示的内容，不会隐含其他授权。',
    mindTitle: '记忆、心智与灵魂',
    mindDesc:
      'Bot 在记忆里保留事实，在心智里沉淀判断，并用柔软的灵魂影响语气而不当作规则。你可以查看和修正它保留的内容。',
    collabTitle: '线程与委派',
    collabDesc:
      '子代理、委派、群聊和定时任务都落在线程上。每份工作都有自己的历史，可以恢复继续。',
    pluginTitle: '插件与连接',
    pluginDesc:
      '安装官方与本地插件，添加产物查看器、渠道适配器，并连接 MCP 服务。授权精确且可撤销。',
    boundaryTitle: '边界由你决定',
    boundaryDesc:
      '关键动作先等待审批。审批卡只说明覆盖内容；配对设备可以审批一次，但不能授予常驻权限。',
    recoverTitle: '改动可以回滚',
    recoverDesc:
      '文件编辑保留检查点。丢弃分支会恢复该分支改动的文件；打开文件不会授予写权限。',
    multiTitle: '在另一台设备上继续',
    multiDesc:
      '配对手机或平板可跟进工作并审批一次待决动作。Peer studio 让互信的工作室协作，不必把工作放到公共平台。',
    modelTitle: '模型来源由你选择',
    modelDesc:
      '使用本地模型、登录后使用官方模型，或把 CodeY 指向自己的接口。只有官方模型和手机 relay 需要账号。',
    analysisLabel: '会话',
    readFile: '读取源笔记',
    editFile: '更新报告',
    deliverFile: '交付表格',
    artifactLabel: '产出',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: '轨迹',
    traceOne: '搜索资源库',
    traceTwo: '准备交付物',
    galleryAlt: 'CodeY 会话与产物舞台',
    chartAlt: 'CodeY 产物舞台中的版本化表格',
    orbitAlt: 'CodeY 产物舞台中的版本化表格',
  },
  'zh-TW': {
    docBuild:
      '從原始碼建置需要 Node.js、pnpm 和 Rust，以及桌面外殼所需的系統庫。建置產物就是桌面應用。',
    headline: '會把工作往前推的持久 Bot 們',
    hero: 'CodeY 是由持久 Bot 組成的桌面應用。每個 Bot 都有自己的對話、記憶、權限和交付物，並在重啟後繼續。你在執行緒裡派活，關鍵動作出現時再審批，完成的文件就在同一工作台開啟。',
    short: '桌面工作台裡的持久 AI 夥伴',
    footer: 'CodeGuys 產品家族',
    docRuntimeTitle: '執行緒、執行與恢復',
    docRuntimeSummary: '持久執行緒與檢查點。',
    docRuntimeSecond:
      '執行環境位於桌面行程內。執行緒可以跨重啟繼續，工作可以排隊、轉入背景，或從記錄的狀態恢復。',
    docModelsSummary: '本機、官方或你自己的介面。',
    docModelsOne:
      '選擇本機模型、登入後使用官方模型，或用 API 金鑰加入自己的介面。登入不是必要：本機模型和自訂介面無需 CodeGuys 帳號即可運作。',
    docModelsTwo:
      '如果你使用 CodeGuys 金鑰，該金鑰現有的計費、配額和路由規則仍然適用。在那裡改價格或通道，會改變這個金鑰能花多少以及由哪個模型應答。',
    docTitle: '處理真實工作的桌面 Bot',
    docIntro:
      'CodeY 是由一組持久 Bot 組成的桌面應用。每個 Bot 都有自己的對話、記憶、權限和交付物，並在重啟後繼續。你在執行緒裡派活，關鍵動作出現時再審批；完成的文件就在同一工作台開啟。Bot 也能參與群聊、承接委派，或在配對設備上繼續。',
    docGateway:
      'CodeY 不是另一套閘道。它可以使用本機模型、登入後使用官方模型，也可以使用你自行設定的介面。登入不是必要：本機模型和自訂介面無需帳號即可運作。',
    docInstall:
      '下載安裝包，開啟一個專案目錄即可。桌面應用在同一行程內執行 Bot 執行環境，不需要另外安裝或管理 daemon。',
    docRuntime:
      '每段對話都是一個持久執行緒。提交的訊息會變成一次執行，對話記錄是模型所見與介面所示的唯一真相來源。檔案變更保留檢查點，丟棄分支時可以還原。',
    docCollab:
      'CodeY 可以跨執行緒拆分工作、建立短期子代理、把任務委派給另一個 Bot、執行排程任務，並進行有回覆上限的群聊。配對設備可以讀取工作並審批一次，但管理操作仍留在桌面端。',
    docPlugins:
      '外掛增加技能、產物檢視器、連接器和頻道配接器。安裝同意綁定外掛的確切位元組；開啟檔案不會授予寫入權限；連線指 MCP 伺服器，而不是頻道帳號。',
    cta: '查看目前 CodeY 文件',
    boundaries: '邊界與恢復',
    proofTitle: '一條執行緒裡，工作和證據在一起',
    docSectionCollab: 'Bot 協同工作',
    docSummaryCollab: '執行緒、委派與群聊。',
    docCollabSecond:
      '每個執行緒都有自己的對話記錄與執行狀態。委派沿用目標 Bot 的信任模式，群聊依宣告的策略執行，而不是由固定的主持人總結。',
    docSummaryPlugins: '擴充桌面，授權精確。',
    docPluginsSecond:
      '官方與本機外掛共用同一套能力接縫。關鍵動作仍會停在審批卡上，權限規則只記住卡片實際顯示的內容。',
    proofLead: '先看對話，再開啟交付物。關鍵動作會等你明確決定。',
    stageTitle: '交付物，不只是聊天',
    stageLead:
      '在同一舞台開啟完成的試算表或圖表。渲染預覽只是證據，只有交付物進入產出與資源庫。',
    approval: '等待你的審批',
    approvalDetail: '透過郵件寄送季度報告',
    approvalNote: '審批卡只覆蓋它顯示的內容，不會隱含其他授權。',
    mindTitle: '記憶、心智與靈魂',
    mindDesc:
      'Bot 在記憶裡保留事實，在心智裡沉澱判斷，並用柔軟的靈魂影響語氣而不當作規則。你可以查看和修正它保留的內容。',
    collabTitle: '執行緒與委派',
    collabDesc:
      '子代理、委派、群聊和排程任務都落在執行緒上。每份工作都有自己的歷史，可以恢復繼續。',
    pluginTitle: '外掛與連線',
    pluginDesc:
      '安裝官方與本機外掛，新增產物檢視器、頻道配接器，並連線 MCP 伺服器。授權精確且可撤銷。',
    boundaryTitle: '邊界由你決定',
    boundaryDesc:
      '關鍵動作先等待審批。審批卡只說明覆蓋內容；配對設備可以審批一次，但不能授予常駐權限。',
    recoverTitle: '變更可以回溯',
    recoverDesc:
      '檔案編輯保留檢查點。丟棄分支會還原該分支變更的檔案；開啟文件不會授予寫入權限。',
    multiTitle: '在另一台設備上繼續',
    multiDesc:
      '配對手機或平板可跟進工作並審批一次待決動作。Peer studio 讓互信的工作室協作，不必把工作放到公共平台。',
    modelTitle: '模型來源由你選擇',
    modelDesc:
      '使用本機模型、登入後使用官方模型，或把 CodeY 指向自己的介面。只有官方模型和手機 relay 需要帳號。',
    analysisLabel: '對話',
    readFile: '讀取來源筆記',
    editFile: '更新報告',
    deliverFile: '交付試算表',
    artifactLabel: '產出',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: '軌跡',
    traceOne: '搜尋資源庫',
    traceTwo: '準備交付物',
    galleryAlt: 'CodeY 對話與產物舞台',
    chartAlt: 'CodeY 產物舞台中的版本化試算表',
    orbitAlt: 'CodeY 產物舞台中的版本化試算表',
  },
  fr: {
    headline: 'Des Bots persistants qui font avancer le travail',
    docBuild:
      'La compilation depuis les sources nécessite Node.js, pnpm et Rust, ainsi que les bibliothèques système requises par l’enveloppe de bureau. La compilation produit l’application de bureau.',
    hero: 'CodeY est une application de bureau composée de Bots persistants. Chaque Bot conserve sa conversation, sa mémoire, ses autorisations et ses livrables après redémarrage. Donnez-lui du travail dans un fil, approuvez les actions importantes lorsqu’elles apparaissent, et ouvrez les fichiers terminés dans le même espace.',
    short: 'Des compagnons IA persistants pour le travail sur ordinateur',
    footer: 'Famille de produits CodeGuys',
    docTitle: 'Des Bots de bureau pour le vrai travail',
    docRuntimeTitle: 'Fils, exécutions et récupération',
    docRuntimeSummary: 'Fils durables et points de restauration.',
    docRuntimeSecond:
      'Le runtime vit dans le processus de bureau. Les fils peuvent continuer après redémarrage, et le travail peut être mis en file d’attente, confié en arrière-plan ou repris depuis son état enregistré.',
    docModelsSummary: 'Local, officiel ou votre propre fournisseur.',
    docModelsOne:
      'Choisissez un modèle local, connectez-vous pour les modèles officiels, ou ajoutez votre propre fournisseur avec sa clé API. La connexion est facultative ; les modèles locaux et personnalisés fonctionnent sans compte CodeGuys.',
    docModelsTwo:
      'Si vous utilisez une clé CodeGuys, sa facturation, ses quotas et son routage existants s’appliquent. Modifier un prix ou un canal y change ce que cette clé peut dépenser et quel fournisseur répond.',
    docIntro:
      'CodeY est une application de bureau composée de Bots persistants. Chaque Bot conserve sa conversation, sa mémoire, ses autorisations et ses livrables après redémarrage. Donnez-lui du travail dans un fil, approuvez les actions importantes lorsqu’elles apparaissent, et ouvrez les fichiers terminés dans le même espace. Les Bots peuvent aussi travailler en groupe, recevoir des délégations ou continuer sur un appareil associé.',
    docGateway:
      'CodeY n’est pas une autre passerelle. Il peut utiliser un modèle local, un modèle officiel après connexion, ou un fournisseur que vous configurez vous-même. La connexion est facultative ; les modèles locaux et personnalisés fonctionnent sans compte.',
    docInstall:
      'Téléchargez une version packagée et ouvrez un dossier de projet. L’application exécute le runtime du Bot dans le même processus ; aucun daemon séparé n’est à installer.',
    docRuntime:
      'Chaque conversation est un fil durable. Un message envoyé devient une exécution, et la transcription est la source de vérité pour ce que le modèle voit et que l’interface affiche. Les modifications de fichiers conservent des points de restauration.',
    docCollab:
      'CodeY peut répartir le travail entre fils, lancer des sous-agents temporaires, déléguer à un autre Bot, exécuter des tâches planifiées et tenir des conversations de groupe à réponses bornées. Les appareils associés peuvent lire et approuver une fois, mais les actions d’administration restent sur l’ordinateur.',
    docPlugins:
      'Les plugins ajoutent des compétences, des vues d’artefacts, des connecteurs et des adaptateurs de canal. Le consentement est lié aux octets exacts du plugin ; ouvrir un fichier n’accorde pas d’écriture, et une connexion désigne un serveur MCP.',
    cta: 'Ouvrir la documentation actuelle de CodeY',
    boundaries: 'Limites et récupération',
    proofTitle: 'Un fil, avec le travail et les preuves ensemble',
    docSectionCollab: 'Les Bot’s travaillent ensemble',
    docSummaryCollab: 'Fils, délégation et conversations de groupe.',
    docCollabSecond:
      'Chaque fil possède sa transcription et son état d’exécution. La délégation conserve le mode de confiance du Bot cible, et une conversation de groupe suit une politique déclarée plutôt qu’un hôte résumé fixe.',
    docSummaryPlugins: 'Étendez le bureau, avec un consentement exact.',
    docPluginsSecond:
      'Les plugins officiels et locaux partagent les mêmes coutures de capacité. Une action importante attend toujours la carte d’approbation, et les règles ne retiennent que ce que la carte a montré.',
    proofLead:
      'Suivez la conversation, puis ouvrez le livrable. Une action importante attend une décision claire.',
    stageTitle: 'Des livrables, pas seulement une conversation',
    stageLead:
      'Ouvrez le tableur ou le graphique terminé dans la même scène. Les aperçus sont des preuves ; seuls les livrables entrent dans les sorties et la bibliothèque.',
    approval: 'En attente de votre approbation',
    approvalDetail: 'Envoyer le rapport trimestriel par courriel',
    approvalNote:
      'La carte couvre exactement ce qu’elle affiche. Rien de plus n’est implicite.',
    mindTitle: 'Mémoire, esprit et âme',
    mindDesc:
      'Un Bot retient les faits dans la mémoire, distille son jugement dans l’esprit et garde une âme douce qui façonne le ton sans servir de règle. Vous pouvez inspecter et corriger ce qu’il conserve.',
    collabTitle: 'Fils et délégation',
    collabDesc:
      'Sous-agents, délégations, conversations de groupe et tâches planifiées vivent sur des fils. Chaque travail garde son histoire et peut reprendre.',
    pluginTitle: 'Plugins et connexions',
    pluginDesc:
      'Installez des plugins officiels et locaux, ajoutez des vues d’artefacts et des adaptateurs, et connectez des serveurs MCP. Les autorisations sont exactes et révocables.',
    boundaryTitle: 'Vous fixez la limite',
    boundaryDesc:
      'Une action importante attend une approbation. La carte énonce exactement ce qu’elle couvre ; un appareil associé peut approuver une fois sans accorder de permission permanente.',
    recoverTitle: 'Des modifications réversibles',
    recoverDesc:
      'Les modifications de fichiers conservent des points de restauration. Abandonner une branche restaure ses fichiers, et ouvrir un document n’accorde pas d’écriture.',
    multiTitle: 'Continuer sur un autre appareil',
    multiDesc:
      'Associez un téléphone ou une tablette pour suivre le travail et approuver une action. Les studios pairs permettent à des studios de confiance de collaborer sans plateforme publique.',
    modelTitle: 'Choisissez votre source de modèle',
    modelDesc:
      'Utilisez un modèle local, connectez-vous pour les modèles officiels, ou pointez CodeY vers votre propre API. Seuls les modèles officiels et le relais téléphonique nécessitent un compte.',
    analysisLabel: 'Conversation',
    readFile: 'Lire les notes source',
    editFile: 'Mettre à jour le rapport',
    deliverFile: 'Livrer un tableur',
    artifactLabel: 'Sorties',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: 'Trace',
    traceOne: 'Rechercher dans la bibliothèque',
    traceTwo: 'Préparer le livrable',
    galleryAlt: 'Conversation CodeY avec la scène d’artefact ouverte',
    chartAlt: 'Scène d’artefact CodeY avec un tableur versionné',
    orbitAlt: 'Scène d’artefact CodeY avec un tableur versionné',
  },
  ja: {
    headline: '仕事を前に進める、持続する Bot たち',
    hero: 'CodeY は持続する Bot で構成されるデスクトップアプリです。各 Bot は会話、記憶、権限、成果物を再起動後も保持します。スレッドで仕事を渡し、重要な動作が出たときに承認し、完成したファイルは同じ作業領域で開きます。',
    docBuild:
      'ソースからのビルドには Node.js、pnpm、Rust とデスクトップシェルが必要とするシステムライブラリが必要です。ビルド結果はデスクトップアプリです。',
    short: 'デスクトップ作業のための持続する AI コンパニオン',
    footer: 'CodeGuys プロダクトファミリー',
    docTitle: '実際の仕事のためのデスクトップ Bot',
    docIntro:
      'CodeY は持続する Bot で構成されるデスクトップアプリです。各 Bot は会話、記憶、権限、成果物を再起動後も保持します。スレッドで仕事を渡し、重要な動作が出たときに承認し、完成したファイルは同じ作業領域で開きます。Bot はグループ会話、委任、ペアリング済みデバイスでの継続にも対応します。',
    docGateway:
      'CodeY は別のゲートウェイではありません。ローカルモデル、サインイン後の公式モデル、自分で設定したプロバイダーを使えます。サインインは任意で、ローカルモデルとカスタムプロバイダーはアカウントなしで動作します。',
    docInstall:
      'パッケージをダウンロードし、プロジェクトのフォルダーを開きます。デスクトップアプリは Bot ランタイムを同じプロセスで実行し、別の daemon は必要ありません。',
    docRuntime:
      'すべての会話は永続スレッドです。送信したメッセージは実行になり、トランスクリプトがモデルと UI の唯一の情報源です。ファイル変更はチェックポイントを保持し、ブランチを破棄すると復元できます。',
    docRuntimeTitle: 'スレッド、実行、復元',
    docRuntimeSummary: '永続スレッドとチェックポイント。',
    docRuntimeSecond:
      'ランタイムはデスクトッププロセス内にあります。スレッドは再起動後も継続でき、作業はキューに入れたり、バックグラウンドに渡したり、記録された状態から再開できます。',
    docModelsSummary: 'ローカル、公式、または自分のプロバイダー。',
    docModelsOne:
      'ローカルモデルを選ぶ、サインインして公式モデルを使う、API キーで自分のプロバイダーを追加する。サインインは任意で、ローカルモデルとカスタムプロバイダーは CodeGuys アカウントなしで動作します。',
    docModelsTwo:
      'CodeGuys キーを使う場合、既存の課金、クォータ、ルーティングが適用されます。そこで価格やチャネルを変更すると、そのキーの利用可能額と応答プロバイダーが変わります。',
    docCollab:
      'CodeY はスレッド間で作業を分け、短期のサブエージェントを生成し、別の Bot に委任し、スケジュールタスクを実行し、返信数に上限のあるグループ会話を行えます。ペアリング済みデバイスは読み取りと一度だけの承認ができ、管理操作はデスクトップに残ります。',
    docPlugins:
      'プラグインはスキル、成果物ビューア、コネクター、チャネルアダプターを追加します。インストールの同意はプラグインの正確なバイトに結びつきます。ファイルを開いても書き込み権限は与えられず、接続は MCP サーバーを指します。',
    cta: '現在の CodeY ドキュメントを開く',
    boundaries: '境界と復元',
    proofTitle: '会話と証拠が一つのスレッドに',
    docSectionCollab: 'Bot が連携する',
    docSummaryCollab: 'スレッド、委任、グループ会話。',
    docCollabSecond:
      '各スレッドはトランスクリプトと実行状態を保持します。委任は対象 Bot の信任モードを維持し、グループ会話は固定の要約役ではなく宣言されたポリシーで動きます。',
    docSummaryPlugins: '正確な同意でデスクトップを拡張する。',
    docPluginsSecond:
      '公式とローカルのプラグインは同じ能力シェアを利用します。重要な動作は承認カードで待ち、権限ルールはカードが示した内容だけを記憶します。',
    proofLead:
      '会話を追い、成果物を開きます。重要な動作は明確な決定を待ちます。',
    stageTitle: 'チャットだけではなく成果物を',
    stageLead:
      '完成した表やグラフを同じステージで開きます。レンダリング済みプレビューは証拠で、成果物だけが Outputs とライブラリに入ります。',
    approval: '承認待ち',
    approvalDetail: '四半期レポートをメールで送る',
    approvalNote: 'カードに表示された内容だけが承認の対象です。',
    mindTitle: '記憶、マインド、ソウル',
    mindDesc:
      'Bot は記憶に事実を保ち、マインドに判断を沈殿させ、柔らかなソウルで話し方を整えます。ルールとしては扱いません。保持内容は確認と修正ができます。',
    collabTitle: 'スレッドと委任',
    collabDesc:
      'サブエージェント、委任、グループ会話、スケジュールタスクはすべてスレッド上にあります。各作業は履歴を保ち、再開できます。',
    pluginTitle: 'プラグインと接続',
    pluginDesc:
      '公式・ローカルプラグイン、成果物ビューア、チャネルアダプターをインストールし、MCP サーバーに接続できます。権限は正確で取り消せます。',
    boundaryTitle: '境界を決めるのはあなた',
    boundaryDesc:
      '重要な動作は承認を待ちます。カードが対象を正確に示します。ペアリング済みデバイスは一度だけ承認でき、常設権限は与えられません。',
    recoverTitle: '変更は元に戻せる',
    recoverDesc:
      'ファイル編集はチェックポイントを保持します。ブランチを破棄するとその変更が復元され、ファイルを開いても書き込み権限は与えられません。',
    multiTitle: '別のデバイスで続ける',
    multiDesc:
      'スマートフォンやタブレットをペアリングして作業を追い、保留中の動作を一度だけ承認できます。ピアスタジオは信頼するスタジオ同士の協業を支えます。',
    modelTitle: 'モデル素材はあなたが選ぶ',
    modelDesc:
      'ローカルモデル、サインイン後の公式モデル、自分の API を使えます。アカウントが必要なのは公式モデルとスマートフォンの中継だけです。',
    analysisLabel: '会話',
    readFile: '元のメモを読む',
    editFile: 'レポートを更新する',
    deliverFile: '表を成果物にする',
    artifactLabel: 'Outputs',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: 'トレース',
    traceOne: 'ライブラリを検索',
    traceTwo: '成果物を準備',
    galleryAlt: '成果物ステージを開いた CodeY の会話',
    chartAlt: 'バージョン管理された表を含む CodeY の成果物ステージ',
    orbitAlt: 'バージョン管理された表を含む CodeY の成果物ステージ',
  },
  ru: {
    headline: 'Постоянные Bot’ы, которые двигают реальную работу',
    hero: 'CodeY — настольное приложение из постоянных Bot’ов. Каждый Bot сохраняет свой диалог, память, разрешения и результаты после перезапуска. Дайте ему работу в треде, утверждайте важные действия, когда они появляются, и открывайте готовые файлы в том же рабочем пространстве.',
    short: 'Постоянные ИИ-компаньоны для настольной работы',
    docBuild:
      'Сборка из исходников требует Node.js, pnpm и Rust, а также системных библиотек оболочки рабочего стола. Сборка создает настольное приложение.',
    footer: 'Семейство продуктов CodeGuys',
    docTitle: 'Настольные Bot’ы для реальной работы',
    docIntro:
      'CodeY — настольное приложение из постоянных Bot’ов. Каждый Bot сохраняет свой диалог, память, разрешения и результаты после перезапуска. Вы даете ему работу в треде, утверждаете важные действия, когда они появляются, и открываете готовые файлы в том же рабочем пространстве. Bot’ы также участвуют в групповых беседах, принимают делегированную работу и продолжают на сопряженном устройстве.',
    docRuntimeTitle: 'Треды, запуски и восстановление',
    docRuntimeSummary: 'Устойчивые треды и контрольные точки.',
    docRuntimeSecond:
      'Среда executes внутри процесса рабочего стола. Треды продолжаются после перезапуска, а работу можно поставить в очередь, передать в фон или возобновить из сохраненного состояния.',
    docModelsSummary: 'Локальная, официальная или ваша модель.',
    docModelsOne:
      'Выберите локальную модель, войдите для официальных моделей или добавьте своего провайдера с API-ключом. Вход необязателен: локальные модели и пользовательские провайдеры работают без учетной записи CodeGuys.',
    docModelsTwo:
      'Если вы используете ключ CodeGuys, к нему применяются существующие тарифы, квоты и маршрутизация. Изменение цены или канала там меняет доступный бюджет ключа и отвечающего провайдера.',
    docGateway:
      'CodeY — не еще один шлюз. Он может использовать локальную модель, официальную модель после входа или настроенный вами провайдер. Вход необязателен: локальные модели и пользовательские провайдеры работают без учетной записи.',
    docInstall:
      'Скачайте готовую сборку и откройте папку проекта. Приложение запускает среду Bot’а в том же процессе; отдельный daemon не нужен.',
    docRuntime:
      'Каждый диалог — устойчивый тред. Отправленное сообщение становится запуском, а транскрипт — единственным источником правды для модели и интерфейса. Изменения файлов сохраняют контрольные точки для восстановления.',
    docCollab:
      'CodeY распределяет работу по тредам, создает краткоживущие субаренты, делегирует другим Bot’ам, запускает запланированные задачи и проводит групповые беседы с ограниченным числом ответов. Сопряженные устройства могут читать работу и один раз утверждать действия, но административные функции остаются на компьютере.',
    docPlugins:
      'Плагины добавляют навыки, просмотрщики артефактов, коннекторы и адаптеры каналов. Согласие привязано к точным байтам плагина; открытие файла не дает права записи, а соединение означает сервер MCP.',
    cta: 'Открыть текущую документацию CodeY',
    boundaries: 'Границы и восстановление',
    proofTitle: 'Один тред: работа и доказательства вместе',
    docSectionCollab: 'Bot’ы работают вместе',
    docSummaryCollab: 'Треды, делегирование и групповые беседы.',
    docCollabSecond:
      'Каждый тред хранит свою транскрипцию и состояние запуска. Делегирование сохраняет режим доверия целевого Bot’а, а групповая беседа следует объявленной политике, а не фиксированному резюмирующему ведущему.',
    docSummaryPlugins: 'Расширяйте компьютер с точным согласием.',
    docPluginsSecond:
      'Официальные и локальные плагины используют одни и те же точки расширения. Важное действие по-прежнему ждет карточки одобрения, а правила запоминают только показанное на карточке.',
    proofLead:
      'Следите за диалогом, затем открывайте результат. Важное действие ждет ясного решения.',
    stageTitle: 'Результаты, а не только чат',
    stageLead:
      'Откройте готовую таблицу или диаграмму в той же сцене. Предпросмотр — доказательство; только результаты попадают в Outputs и библиотеку.',
    approval: 'Ожидает вашего одобрения',
    approvalDetail: 'Отправить квартальный отчет по почте',
    approvalNote:
      'Карточка оплачивает ровно то, что показывает. Больше ничего не подразумевается.',
    mindTitle: 'Память, разум и душа',
    mindDesc:
      'Bot хранит факты в памяти, осевает суждения в разуме и поддерживает мягкую душу, формирующую тон без роли правила. Вы можете проверять и исправлять сохраненное.',
    collabTitle: 'Треды и делегирование',
    collabDesc:
      'Субаренты, делегирование, групповые беседы и запланированные задачи живут в тредах. Каждая работа сохраняет историю и может быть продолжена.',
    pluginTitle: 'Плагины и соединения',
    pluginDesc:
      'Устанавливайте официальные и локальные плагины, добавляйте просмотрщики артефактов и адаптеры, подключайте серверы MCP. Разрешения точны и отзываемы.',
    boundaryTitle: 'Границы определяете вы',
    boundaryDesc:
      'Важное действие ждет одобрения. Карточка точно указывает, что она покрывает. Сопряженное устройство может одобрить один раз, но не может выдать постоянное разрешение.',
    recoverTitle: 'Изменения можно откатить',
    recoverDesc:
      'Изменения файлов сохраняют контрольные точки. Отказ от ветки восстанавливает ее файлы, а открытие документа не дает права записи.',
    multiTitle: 'Продолжите на другом устройстве',
    multiDesc:
      'Сопрягите телефон или планшет, чтобы следить за работой и одобрить ожидающее действие. Peer studio помогает доверенным студиям сотрудничать без публичной платформы.',
    modelTitle: 'Источник модели выбираете вы',
    modelDesc:
      'Используйте локальную модель, официальную после входа или свой API. Учетная запись нужна только для официальных моделей и телефонного ретранслятора.',
    analysisLabel: 'Диалог',
    readFile: 'Прочитать исходные заметки',
    editFile: 'Обновить отчет',
    deliverFile: 'Доставить таблицу',
    artifactLabel: 'Outputs',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: 'Трассировка',
    traceOne: 'Поиск в библиотеке',
    traceTwo: 'Подготовка результата',
    galleryAlt: 'Диалог CodeY с открытой сценой артефактов',
    chartAlt: 'Сцена артефактов CodeY с версионированной таблицей',
    orbitAlt: 'Сцена артефактов CodeY с версионированной таблицей',
  },
  vi: {
    headline: 'Những Bot bền bỉ đẩy công việc tiến lên',
    hero: 'CodeY là ứng dụng máy tính gồm các Bot bền bỉ. Mỗi Bot giữ lại cuộc trò chuyện, bộ nhớ, quyền và kết quả sau khi khởi động lại. Bạn giao việc trong một luồng, phê duyệt hành động quan trọng khi xuất hiện, và mở tệp hoàn thành trong cùng một không gian làm việc.',
    short: 'Bạn đồng hành AI bền bỉ cho công việc trên máy tính',
    footer: 'Hệ sinh thái sản phẩm CodeGuys',
    docBuild:
      'Việc xây dựng từ mã nguồn cần Node.js, pnpm, Rust và các thư viện hệ thống mà vỏ máy tính yêu cầu. Kết quả là ứng dụng máy tính.',
    docTitle: 'Bot máy tính cho công việc thực tế',
    docIntro:
      'CodeY là ứng dụng máy tính gồm các Bot bền bỉ. Mỗi Bot giữ lại cuộc trò chuyện, bộ nhớ, quyền và kết quả sau khi khởi động lại. Bạn giao việc trong một luồng, phê duyệt hành động quan trọng khi xuất hiện, và mở tệp hoàn thành trong cùng một không gian làm việc. Bot cũng có thể tham gia trò chuyện nhóm, nhận công việc được ủy thác hoặc tiếp tục trên thiết bị đã ghép đôi.',
    docGateway:
      'CodeY không phải một cổng khác. Nó có dùng mô hình cục bộ, mô hình chính thức sau khi đăng nhập, hoặc nhà cung cấp bạn tự cấu hình. Đăng nhập là tùy chọn; mô hình cục bộ và tùy chỉnh hoạt động không cần tài khoản.',
    docInstall:
      'Tải bản đóng gói và mở một thư mục dự án. ứng dụng chạy môi trường Bot trong cùng tiến trình; không cần cài đặt hay quản lý daemon riêng.',
    docRuntime:
      'Mỗi cuộc trò chuyện là một luồng bền bỉ. Tin nhắn đã gửi trở thành một lần chạy, và bản ghi là nguồn sự thật duy nhất cho những gì mô hình thấy và giao diện hiển thị. Thay đổi tệp có điểm khôi phục.',
    docRuntimeTitle: 'Luồng, lần chạy và khôi phục',
    docRuntimeSummary: 'Luồng bền bỉ và điểm khôi phục.',
    docRuntimeSecond:
      'Môi trường chạy nằm trong tiến trình máy tính. Luồng có thể tiếp tục sau khi khởi động lại, và công việc có thể xếp hàng, chuyển nền hoặc tiếp tục từ trạng thái đã ghi.',
    docModelsSummary: 'Mô hình cục bộ, chính thức hoặc của bạn.',
    docModelsOne:
      'Chọn mô hình cục bộ, đăng nhập để dùng mô hình chính thức, hoặc thêm nhà cung cấp của bạn bằng khóa API. Đăng nhập là tùy chọn; mô hình cục bộ và tùy chỉnh hoạt động không cần tài khoản CodeGuys.',
    docModelsTwo:
      'Nếu bạn dùng khóa CodeGuys, việc thanh toán, hạn mức và định tuyến hiện có của khóa đó vẫn áp dụng. Thay đổi giá hoặc kênh ở đó sẽ thay đổi số tiền khóa có thể dùng và nhà cung cấp phản hồi.',
    docCollab:
      'CodeY có thể chia công việc qua các luồng, tạo subagent ngắn hạn, ủy thác cho Bot khác, chạy tác vụ theo lịch và trò chuyện nhóm với số phản hồi giới hạn. Thiết bị đã ghép đôi có thể đọc công việc và phê duyệt một lần, nhưng hành động quản trị vẫn ở trên máy tính.',
    docPlugins:
      'Plugin thêm kỹ năng, trình xem artifact, đầu nối và bộ chuyển tiếp kênh. Sự đồng ý cài đặt gắn với đúng byte của plugin; mở tệp không cấp quyền ghi, và connection nghĩa là máy chủ MCP.',
    cta: 'Mở tài liệu CodeY hiện tại',
    boundaries: 'Ranh giới và khôi phục',
    proofTitle: 'Một luồng, công việc và bằng chứng cùng nhau',
    docSectionCollab: 'Các Bot làm việc cùng nhau',
    docSummaryCollab: 'Luồng, ủy thác và trò chuyện nhóm.',
    docCollabSecond:
      'Mỗi luồng sở hữu bản ghi và trạng thái chạy riêng. Việc ủy thác giữ nguyên chế độ tin cậy của Bot đích, và cuộc trò chuyện nhóm chạy theo chính sách đã khai báo thay vì một người tổng kết cố định.',
    docSummaryPlugins: 'Mở rộng máy tính với sự đồng ý chính xác.',
    docPluginsSecond:
      'Plugin chính thức và cục bộ dùng chung các điểm mở rộng. Hành động quan trọng vẫn đợi thẻ phê duyệt, và quyền chỉ ghi nhớ nội dung thẻ thực sự hiển thị.',
    proofLead:
      'Theo dõi cuộc trò chuyện, rồi mở kết quả. Hành động quan trọng đợi quyết định rõ ràng.',
    stageTitle: 'Kết quả, không chỉ là trò chuyện',
    stageLead:
      'Mở bảng tính hoặc biểu đồ hoàn thành trong cùng sân khấu. Bản xem trước là bằng chứng; chỉ kết quả mới vào Outputs và thư viện.',
    approval: 'Đang chờ phê duyệt',
    approvalDetail: 'Gửi báo cáo quý qua email',
    approvalNote:
      'Thẻ chỉ bao phủ đúng nội dung nó hiển thị. Không ngầm định thêm.',
    mindTitle: 'Bộ nhớ, tâm trí và linh hồn',
    mindDesc:
      'Bot giữ sự thật trong bộ nhớ, kết tinh phán đoán trong tâm trí, và dùng linh hồn mềm để định giọng điệu thay vì làm quy tắc. Bạn có thể xem và sửa những gì nó giữ.',
    collabTitle: 'Luồng và ủy thác',
    collabDesc:
      'Subagent, ủy thác, trò chuyện nhóm và tác vụ theo lịch đều nằm trên luồng. Mỗi công việc có lịch sử riêng và có thể tiếp tục.',
    pluginTitle: 'Plugin và kết nối',
    pluginDesc:
      'Cài plugin chính thức và cục bộ, thêm trình xem artifact và bộ chuyển tiếp kênh, kết nối máy chủ MCP. Quyền được cấp chính xác và có thể thu hồi.',
    boundaryTitle: 'Bạn quyết định ranh giới',
    boundaryDesc:
      'Hành động quan trọng đợi phê duyệt. Thẻ nêu rõ phạm vi của nó; thiết bị đã ghép đôi có thể phê duyệt một lần nhưng không cấp quyền thường trực.',
    recoverTitle: 'Thay đổi có thể hoàn tác',
    recoverDesc:
      'Thay đổi tệp có điểm khôi phục. Bỏ luồng sẽ khôi phục tệp đã thay đổi; mở tài liệu không cấp quyền ghi.',
    multiTitle: 'Tiếp tục trên thiết bị khác',
    multiDesc:
      'Ghép đôi điện thoại hoặc máy tính bảng để theo dõi công việc và phê duyệt một hành động đang chờ. Peer studio giúp các studio tin cậy hợp tác mà không cần nền tảng công cộng.',
    modelTitle: 'Bạn chọn nguồn mô hình',
    modelDesc:
      'Dùng mô hình cục bộ, mô hình chính thức sau đăng nhập, hoặc trỏ CodeY tới API của bạn. Chỉ mô hình chính thức và relay điện thoại cần tài khoản.',
    analysisLabel: 'Cuộc trò chuyện',
    readFile: 'Đọc ghi chú nguồn',
    editFile: 'Cập nhật báo cáo',
    deliverFile: 'Giao bảng tính',
    artifactLabel: 'Outputs',
    artifactOne: 'quarterly-report.xlsx',
    artifactTwo: 'expense-chart.png',
    traceLabel: 'Trace',
    traceOne: 'Tìm kiếm thư viện',
    traceTwo: 'Chuẩn bị kết quả',
    galleryAlt: 'Cuộc trò chuyện CodeY với sân khấu artifact mở',
    chartAlt: 'Sân khấu artifact CodeY với bảng tính có phiên bản',
    orbitAlt: 'Sân khấu artifact CodeY với bảng tính có phiên bản',
  },
}

async function main() {
  for (const locale of locales) {
    const file = path.join(localesDir, `${locale}.json`)
    const source = await fs.readFile(file, 'utf8')
    const json = JSON.parse(source)
    const target = json.translation
    const pack = translations[locale]
    for (const [suffix, value] of Object.entries(pack)) {
      const sourceKey = getSourceKey(suffix)
      target[sourceKey] = value
    }
    const next = `${JSON.stringify(json, null, 2)}\n`
    await fs.writeFile(file, next)
  }
}

function getSourceKey(suffix) {
  const source = translations.en
  if (Object.hasOwn(source, suffix)) return source[suffix]
  throw new Error(`Missing English source key for ${suffix}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
