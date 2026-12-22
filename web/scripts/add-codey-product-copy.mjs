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
    resourceAlt: 'CodeY resource library with versioned resources',
    approvalAlt: 'CodeY approval cards for different effects',
    soulAlt: 'CodeY soul draft and Bot creation view',
    productTitle: 'A desktop studio for persistent Bot companions',
    productLead:
      'CodeY is a desktop workspace for working alongside a roster of persistent, individually shaped Bot companions. They remember, use your tools, collaborate in groups and across devices, and deliver real files — with every consequential action surfaced in a readable approval card.',
    rosterTitle: 'A roster of companions, not one assistant',
    rosterDesc:
      'Give each Bot its own name, role, model, memory, permissions, and tools. Bots stay in the left roster; short-lived subagents stay in the active thread, while delegation sends work to a real Bot under its own trust mode.',
    timelineTitle: 'A conversation timeline that shows the work',
    timelineDesc:
      'Each turn folds the thinking, steps, files, and decisions into one readable spine. The floating composer keeps mentions, attachments, quotes, queueing, and the send/stop control close at hand.',
    inspectorTitle: 'Outputs and Activity, in one companion stage',
    inspectorDesc:
      'The Inspector has two built-in views today: Outputs lists artifact families by source path, and Activity is the single trace surface with live background processes. Every artifact opens in the same stage with a version rail and format lens.',
    libraryTitle: 'One shared resource library',
    libraryDesc:
      'Studio Commons turns deliverables and imported documents into one shelf with versions, collections, and exact visibility. Opening a file never grants write access; a selection can be quoted back into the conversation.',
    approvalTitle: 'Consent you can actually read',
    approvalDesc:
      'The approval card is the only floating card in the conversation. It names the action, target, boundary, and consequence; reversible writes offer once, always, or deny, while irreversible effects require an explicit slide.',
    mindTitle: 'Memory, mind, and soul',
    mindDesc:
      'A Bot keeps facts in memory, distils judgment into mind, and carries a soft soul that shapes tone without acting as a rule. You can inspect and correct what it keeps.',
    pluginsTitle: 'Skills, plugins, and connections',
    pluginsDesc:
      'Plugins add skills, artifact lenses, connectors, and channel adapters. Installation consent is bound to the exact plugin bytes; a connection means an MCP server, and a channel account is a separate thing.',
    scheduleTitle: 'Work that continues',
    scheduleDesc:
      'A Bot can propose a scheduled task, and you decide whether to create and enable it. The task thread keeps its own report, next run, and revocable consent.',
    devicesTitle: 'Pairing without a public platform',
    devicesDesc:
      'Pair a phone or tablet for reads and one-time approvals, or connect trusted studios over LAN with a six-digit ceremony. The phone client is not yet shipped, so the desktop UI states the real status.',
  },
  zh: {
    resourceAlt: '包含版本资源的 CodeY 资源库',
    approvalAlt: '不同操作的 CodeY 审批卡',
    soulAlt: 'CodeY 灵魂草稿与 Bot 创建视图',
    productTitle: '持久 Bot 伙伴的桌面工作室',
    productLead:
      'CodeY 是一个桌面工作台，你与一组各有性格的持久 Bot 伙伴一起工作。它们会记住上下文、使用你的工具、在群组和跨设备场景中协作，并交付真实文件——每个关键动作都会出现在可读的审批卡上。',
    rosterTitle: '是一组伙伴，不只是一个助手',
    rosterDesc:
      '给每个 Bot 自己的名字、角色、模型、记忆、权限与工具。Bot 留在左侧名册；短期子代理留在当前线程，委派则把工作交给真实的 Bot，并沿用目标 Bot 自己的信任模式。',
    timelineTitle: '看见工作的会话时间线',
    timelineDesc:
      '每一轮把思考、步骤、文件与决定收进同一条可读脉络。悬浮输入区把引用、附件、队列以及发送/停止控制放在手边。',
    inspectorTitle: '产出与活动，同处一个伴生舞台',
    inspectorDesc:
      'Inspector 现在只有两个内置视图：产出按源文件列出交付物族，活动是唯一的轨迹面，并置顶显示运行中的后台进程。所有产物都进入同一个舞台，带版本轨和格式镜头。',
    libraryTitle: '共用的资源库',
    libraryDesc:
      'Studio Commons 把交付物与导入文档汇成一个书架，带版本、集合与精确可见性。打开文件不授予写权限；选中内容可以引用回会话。',
    approvalTitle: '看得懂的授权',
    approvalDesc:
      '审批卡是会话里唯一浮起来的卡。它写清动作、目标、边界与后果；可恢复写入可选仅本次、以后都允许或拒绝，不可逆动作需要明确的滑动确认。',
    mindTitle: '记忆、心智与灵魂',
    mindDesc:
      'Bot 在记忆里保留事实，在心智里沉淀判断，并用柔软的灵魂影响语气而不当作规则。你可以查看和修正它保留的内容。',
    pluginsTitle: '技能、插件与连接',
    pluginsDesc:
      '插件增加技能、产物查看器、连接器与渠道适配器。安装同意绑定插件的确切字节；连接指 MCP 服务，渠道账号是另一件事。',
    scheduleTitle: '持续进行的工作',
    scheduleDesc:
      'Bot 只能提出定时任务，由你决定是否创建并开启。任务线程保留自己的报告、下次运行与可撤销的授权。',
    devicesTitle: '不依赖公共平台的配对',
    devicesDesc:
      '配对手机或平板进行读取与一次性审批，或用六位数校验连接互信的局域网工作室。手机端尚未发布，桌面界面会如实说明状态。',
  },
  'zh-TW': {
    resourceAlt: '包含版本資源的 CodeY 資源庫',
    approvalAlt: '不同操作的 CodeY 審批卡',
    soulAlt: 'CodeY 靈魂草稿與 Bot 建立檢視',
    productTitle: '持久 Bot 夥伴的桌面工作室',
    productLead:
      'CodeY 是一個桌面工作台，你與一組各有性格的持久 Bot 夥伴一起工作。它們會記住脈絡、使用你的工具、在群組與跨裝置場景中協作，並交付真實檔案——每個關鍵動作都會出現在可讀的審批卡上。',
    rosterTitle: '是一組夥伴，不只是一個助手',
    rosterDesc:
      '給每個 Bot 自己的名字、角色、模型、記憶、權限與工具。Bot 留在左側名冊；短期子代理留在當前執行緒，委派則把工作交給真實的 Bot，並沿用目標 Bot 自己的信任模式。',
    timelineTitle: '看見工作的對話時間線',
    timelineDesc:
      '每一輪把思考、步驟、檔案與決定收進同一條可讀脈絡。懸浮輸入區把引用、附件、佇列以及傳送/停止控制放在手邊。',
    inspectorTitle: '產出與活動，同處一個伴生舞台',
    inspectorDesc:
      'Inspector 現在只有兩個內建檢視：產出按來源檔案列出交付物族，活動是唯一的軌跡面，並置頂顯示執行中的背景處理程序。所有產物都進入同一舞台，附版本軌與格式鏡頭。',
    libraryTitle: '共用的資源庫',
    libraryDesc:
      'Studio Commons 把交付物與匯入文件彙成一個書架，附版本、集合與精確可見性。開啟檔案不授予寫入權限；選取內容可以引用回對話。',
    approvalTitle: '看得懂的授權',
    approvalDesc:
      '審批卡是對話裡唯一浮起來的卡。它寫清楚動作、目標、邊界與後果；可還原寫入可選僅本次、以後都允許或拒絕，不可逆動作需要明確的滑動確認。',
    mindTitle: '記憶、心智與靈魂',
    mindDesc:
      'Bot 在記憶裡保留事實，在心智裡沉澱判斷，並用柔軟的靈魂影響語氣而不當作規則。你可以查看和修正它保留的內容。',
    pluginsTitle: '技能、外掛與連線',
    pluginsDesc:
      '外掛增加技能、產物檢視器、連接器與頻道配接器。安裝同意綁定外掛的確切位元組；連線指 MCP 伺服器，頻道帳號是另一件事。',
    scheduleTitle: '持續進行的工作',
    scheduleDesc:
      'Bot 只能提出排程任務，由你決定是否建立並開啟。任務執行緒保留自己的報告、下次執行與可撤銷的授權。',
    devicesTitle: '不依賴公共平台的配對',
    devicesDesc:
      '配對手機或平板進行讀取與一次性審批，或用六位數校驗連接互信的區域網路工作室。手機端尚未發布，桌面介面會如實說明狀態。',
  },
  fr: {
    resourceAlt: 'Bibliothèque de ressources CodeY avec versions',
    approvalAlt: 'Cartes d’approbation CodeY pour différents effets',
    soulAlt: 'Brouillon d’âme CodeY et vue de création de Bot',
    productTitle: 'Un studio de bureau pour des Bot’s compagnons persistants',
    productLead:
      'CodeY est un espace de travail où vous collaborez avec une équipe de Bot’s compagnons persistants et façonnés individuellement. Ils retiennent le contexte, utilisent vos outils, travaillent en groupe et entre appareils, et livrent de vrais fichiers — chaque action importante apparaît dans une carte d’approbation lisible.',
    rosterTitle: 'Une équipe de compagnons, pas un seul assistant',
    rosterDesc:
      'Donnez à chaque Bot son nom, son rôle, son modèle, sa mémoire, ses autorisations et ses outils. Les Bot’s restent dans la barre latérale ; les sous-agents éphémères restent dans le fil actif, tandis que la délégation confie le travail à un vrai Bot sous son propre mode de confiance.',
    timelineTitle: 'Une conversation qui montre le travail',
    timelineDesc:
      'Chaque tour replie la réflexion, les étapes, les fichiers et les décisions dans une même colonne lisible. Le compositeur flottant garde mentions, pièces jointes, citations, file d’attente et contrôle envoi/arrêt à portée de main.',
    inspectorTitle: 'Sorties et Activité, dans une même scène',
    inspectorDesc:
      'L’Inspector n’a aujourd’hui que deux vues intégrées : Sorties liste les familles d’artefacts par chemin source, et Activité est l’unique surface de trace avec les processus en arrière-plan épinglés. Chaque artefact s’ouvre dans la même scène avec un rail de versions et une lentille de format.',
    libraryTitle: 'Une bibliothèque de ressources partagée',
    libraryDesc:
      'Studio Commons transforme livrables et documents importés en une étagère avec versions, collections et visibilité exacte. Ouvrir un fichier n’accorde pas d’écriture ; une sélection peut être citée dans la conversation.',
    approvalTitle: 'Un consentement vraiment lisible',
    approvalDesc:
      'La carte d’approbation est la seule carte flottante de la conversation. Elle nomme l’action, la cible, la limite et la conséquence ; les écritures réversibles offrent une fois, toujours ou refuser, tandis que les effets irréversibles exigent un glissement explicite.',
    mindTitle: 'Mémoire, esprit et âme',
    mindDesc:
      'Un Bot garde les faits dans la mémoire, distille son jugement dans l’esprit et conserve une âme douce qui façonne le ton sans servir de règle. Vous pouvez inspecter et corriger ce qu’il conserve.',
    pluginsTitle: 'Compétences, plugins et connexions',
    pluginsDesc:
      'Les plugins ajoutent compétences, vues d’artefacts, connecteurs et adaptateurs de canal. Le consentement est lié aux octets exacts du plugin ; une connexion désigne un serveur MCP, et un compte de canal est autre chose.',
    scheduleTitle: 'Un travail qui continue',
    scheduleDesc:
      'Un Bot peut proposer une tâche planifiée, et vous décidez de la créer et de l’activer. Le fil de la tâche conserve son rapport, sa prochaine exécution et son consentement révocable.',
    devicesTitle: 'Apparier sans plateforme publique',
    devicesDesc:
      'Associez un téléphone ou une tablette pour lire et approuver une fois, ou reliez des studios de confiance sur le LAN avec un code à six chiffres. Le client téléphonique n’est pas encore livré ; l’interface de bureau l’indique honnêtement.',
  },
  ja: {
    resourceAlt: 'バージョン付きリソースを含む CodeY ライブラリ',
    approvalAlt: '異なる操作の CodeY 承認カード',
    soulAlt: 'CodeY のソウル草稿と Bot 作成画面',
    productTitle: '持続する Bot コンパニオンのためのデスクトップスタジオ',
    productLead:
      'CodeY は、個別に形作られた持続する Bot コンパニオンと共に作業するデスクトップワークスペースです。Bot は文脈を覚え、ツールを使い、グループやデバイス間で協力し、実際のファイルを届けます。重要な動作は読みやすい承認カードに現れます。',
    rosterTitle: '一つのアシスタントではなく、仲間たち',
    rosterDesc:
      '各 Bot に名前、役割、モデル、記憶、権限、ツールを与えます。Bot は左の名簿に残り、短期のサブエージェントは現在のスレッドに残ります。委任は実際の Bot に、その Bot 自身の信任モードで渡されます。',
    timelineTitle: '仕事が見える会話タイムライン',
    timelineDesc:
      '各ターンは思考、ステップ、ファイル、決定を一つの読みやすい柱にまとめます。浮遊するコンポーザーはメンション、添付、引用、キュー、送信/停止を手元に置きます。',
    inspectorTitle: 'Outputs と Activity、ひとつの舞台',
    inspectorDesc:
      'Inspector の内蔵ビューは現在 Outputs と Activity の二つだけです。Outputs はソースパスごとに成果物ファミリーを列挙し、Activity は唯一のトレース面として実行中のバックグラウンドプロセスを先頭に固定します。すべての成果物は同じステージで開きます。',
    libraryTitle: '共有されたリソースライブラリ',
    libraryDesc:
      'Studio Commons は成果物と取り込んだ文書を、バージョン、コレクション、正確な可視性を持つ一つの棚にまとめます。ファイルを開いても書き込み権限は与えられず、選択内容は会話へ引用できます。',
    approvalTitle: '実際に読める同意',
    approvalDesc:
      '承認カードは会話で唯一浮くカードです。動作、対象、境界、結果を明示し、復元可能な書き込みは一度だけ／常に許可／拒否、不可逆な動作には明示的なスライド確認が必要です。',
    mindTitle: '記憶、マインド、ソウル',
    mindDesc:
      'Bot は記憶に事実を保ち、マインドに判断を沈殿させ、柔らかなソウルで話し方を整えます。ルールとしては扱わず、保持内容は確認と修正ができます。',
    pluginsTitle: 'スキル、プラグイン、接続',
    pluginsDesc:
      'プラグインはスキル、成果物ビューア、コネクター、チャネルアダプターを追加します。同意はプラグインの正確なバイトに結びつきます。接続は MCP サーバーを指し、チャネルアカウントは別の概念です。',
    scheduleTitle: '続いていく仕事',
    scheduleDesc:
      'Bot はスケジュールタスクを提案でき、作成と有効化を決めるのはあなたです。タスクスレッドは報告、次回実行、取り消せる同意を保持します。',
    devicesTitle: '公共プラットフォームなしのペアリング',
    devicesDesc:
      'スマートフォンやタブレットをペアリングして読み取りと一度だけの承認ができます。信頼するスタジオ同士は六桁の確認で LAN 接続します。スマートフォンアプリはまだ未リリースで、デスクトップ UI もその状態を正直に示します。',
  },
  ru: {
    resourceAlt: 'Библиотека ресурсов CodeY с версиями',
    approvalAlt: 'Карточки одобрения CodeY для разных эффектов',
    soulAlt: 'Черновик души CodeY и создание Bot’а',
    productTitle: 'Рабочий стол для постоянных Bot’ов-компаньонов',
    productLead:
      'CodeY — настольное рабочее пространство, где вы работаете с командой постоянных, индивидуально настроенных Bot’ов-компаньонов. Они помнят контекст, используют ваши инструменты, сотрудничают в группах и между устройствами и доставляют реальные файлы — каждое важное действие появляется в понятной карточке одобрения.',
    rosterTitle: 'Команда компаньонов, а не один помощник',
    rosterDesc:
      'Дайте каждому Bot’у имя, роль, модель, память, разрешения и инструменты. Bot’ы остаются в левом списке, краткоживущие субаренты — в активном треде, а делегирование передает работу настоящему Bot’у под его собственным режимом доверия.',
    timelineTitle: 'Диалог, в котором видно работу',
    timelineDesc:
      'Каждый ход собирает размышления, шаги, файлы и решения в одну удобную колонку. Плавающий композер держит упоминания, вложения, цитаты, очередь и управление отправка/остановка под рукой.',
    inspectorTitle: 'Outputs и Activity на одной сцене',
    inspectorDesc:
      'Сейчас в Inspector’е только два встроенных вида: Outputs перечисляет семейства артефактов по исходному пути, а Activity — единственная поверхность трассировки с закрепленными фоновыми процессами. Каждый артефакт открывается на одной сцене с полкой версий и линзой формата.',
    libraryTitle: 'Общая библиотека ресурсов',
    libraryDesc:
      'Studio Commons превращает результаты и импортированные документы в общую полку с версиями, коллекциями и точной видимостью. Открытие файла не дает права записи, а выделение можно вернуть в диалог как цитату.',
    approvalTitle: 'Согласие, которое действительно понятно',
    approvalDesc:
      'Карточка одобрения — единственная плавающая карточка в диалоге. Она называет действие, цель, границу и последствие. Обратимые записи предлагают один раз, всегда или отклонить, а необратимые эффекты требуют явного подтверждения слайдом.',
    mindTitle: 'Память, разум и душа',
    mindDesc:
      'Bot хранит факты в памяти, осевает суждения в разуме и поддерживает мягкую душу, формирующую тон без роли правила. Вы можете проверять и исправлять сохраненное.',
    pluginsTitle: 'Навыки, плагины и соединения',
    pluginsDesc:
      'Плагины добавляют навыки, просмотрщики артефактов, коннекторы и адаптеры каналов. Согласие привязано к точным байтам плагина. Соединение означает сервер MCP, а учетная запись канала — отдельное понятие.',
    scheduleTitle: 'Работа, которая продолжается',
    scheduleDesc:
      'Bot может предложить запланированную задачу, а создавать и включать ее решаете вы. Поток задачи хранит отчет, следующее выполнение и отзываемое согласие.',
    devicesTitle: 'Сопряжение без публичной платформы',
    devicesDesc:
      'Сопрягите телефон или планшет для чтения и однократного одобрения или соедините доверенные студии по LAN с шестизначным кодом. Телефонный клиент еще не выпущен, и десктопный интерфейс честно сообщает об этом.',
  },
  vi: {
    resourceAlt: 'Thư viện tài nguyên CodeY với các phiên bản',
    approvalAlt: 'Thẻ phê duyệt CodeY cho các hiệu ứng khác nhau',
    soulAlt: 'Bản nháp linh hồn CodeY và chế độ tạo Bot',
    productTitle: 'Một studio máy tính cho các Bot đồng hành bền bỉ',
    productLead:
      'CodeY là không gian làm việc trên máy tính để bạn làm cùng một đội Bot đồng hành bền bỉ, mỗi Bot có cá tính riêng. Chúng ghi nhớ ngữ cảnh, dùng công cụ của bạn, hợp tác theo nhóm và qua thiết bị, và giao các tệp thật — mọi hành động quan trọng đều xuất hiện trong thẻ phê duyệt dễ đọc.',
    rosterTitle: 'Một đội đồng hành, không phải một trợ lý',
    rosterDesc:
      'Mỗi Bot có tên, vai trò, mô hình, bộ nhớ, quyền và công cụ riêng. Bot nằm trong danh sách bên trái; subagent tồn tạm thời nằm trong luồng hiện tại, còn ủy thác giao việc cho một Bot thật theo chế độ tin cậy của Bot đó.',
    timelineTitle: 'Dòng thời gian hội thoại cho thấy công việc',
    timelineDesc:
      'Mỗi lượt gom suy nghĩ, bước, tệp và quyết định vào cùng một cột dễ đọc. Ô soạn lệnh nổi giữ mentions, tệp đính kèm, trích dẫn, hàng đợi và nút gửi/dừng ngay dưới tay.',
    inspectorTitle: 'Outputs và Activity trong một sân khấu',
    inspectorDesc:
      'Inspector hiện chỉ có hai chế độ tích hợp: Outputs liệt kê các họ artifact theo đường dẫn nguồn, còn Activity là bề mặt trace duy nhất với tiến trình nền đang chạy được ghim đầu. Mọi artifact mở trong cùng một sân khấu, kèm thanh phiên bản và lens định dạng.',
    libraryTitle: 'Thư viện tài nguyên dùng chung',
    libraryDesc:
      'Studio Commons gom kết quả và tài liệu nhập vào một kệ chung với phiên bản, bộ sưu tập và khả năng hiển thị chính xác. Mở tệp không cấp quyền ghi; một đoạn chọn có thể được trích dẫn lại vào cuộc trò chuyện.',
    approvalTitle: 'Sự đồng ý thực sự dễ hiểu',
    approvalDesc:
      'Thẻ phê duyệt là thẻ nổi duy nhất trong cuộc trò chuyện. Thẻ nêu rõ hành động, mục tiêu, ranh giới và hậu quả; ghi có thể hoàn tác có một lần / luôn cho phép / từ chối, còn hiệu ứng không đảo ngược cần vuốt xác nhận rõ ràng.',
    mindTitle: 'Bộ nhớ, tâm trí và linh hồn',
    mindDesc:
      'Bot giữ sự thật trong bộ nhớ, kết tinh phán đoán trong tâm trí, và dùng linh hồn mềm để định giọng điệu thay vì làm quy tắc. Bạn có thể xem và sửa những gì nó giữ.',
    pluginsTitle: 'Kỹ năng, plugin và kết nối',
    pluginsDesc:
      'Plugin thêm kỹ năng, trình xem artifact, đầu nối và bộ chuyển tiếp kênh. Sự đồng ý cài đặt gắn với đúng byte của plugin. Connection nghĩa là máy chủ MCP, còn tài khoản kênh là khái niệm riêng.',
    scheduleTitle: 'Công việc tiếp tục',
    scheduleDesc:
      'Bot chỉ có thể đề xuất tác vụ theo lịch; việc tạo và bật do bạn quyết định. Luồng tác vụ giữ báo cáo, lần chạy tiếp theo và sự đồng ý có thể thu hồi.',
    devicesTitle: 'Ghép đôi không cần nền tảng công cộng',
    devicesDesc:
      'Ghép đôi điện thoại hoặc máy tính bảng để đọc và phê duyệt một lần, hoặc kết nối các studio tin cậy qua LAN bằng mã sáu chữ số. Ứng dụng điện thoại chưa phát hành, và giao diện máy tính nói rõ trạng thái đó.',
  },
}

async function main() {
  for (const locale of locales) {
    const file = path.join(localesDir, `${locale}.json`)
    const json = JSON.parse(await fs.readFile(file, 'utf8'))
    const target = json.translation
    for (const [suffix, value] of Object.entries(translations[locale])) {
      const sourceKey = translations.en[suffix]
      if (!sourceKey) throw new Error(`Missing English source for ${suffix}`)
      target[sourceKey] = value
    }
    await fs.writeFile(file, `${JSON.stringify(json, null, 2)}\n`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
