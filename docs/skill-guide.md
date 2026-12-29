# 技能包使用指南

| 技能包 | 按任务查用法 |
| --- | --- |
| [基础](#基础技能包) · `core` | [找技能](#查找现成技能)、[比较方案](#比较方案)、[整理汇报](#整理汇报)、[润色中文](#润色中文)、[画图](#画一张独立的图)、[给文档配图](#给文档配图)、[设计界面](#设计界面)、[制作网页文档](#制作网页文档)、[处理演示文稿](#处理演示文稿) |
| [股票投资](#股票投资技能包) · `investing` | [完整投研](#从一份名单开始)、[核对投资原则](#核对投资原则)、[筛选](#筛选候选公司)、[公司研究](#深入研究公司)、[行业](#看行业利润流向)、[商业模式](#算清一笔订单)、[护城河](#检验竞争优势)、[企业文化](#核实管理层的承诺)、[财务](#追查利润去了哪里)、[估值](#估算每股价值)、[买入计划](#检查买入计划)、[持仓复核](#复核已有持仓)、[出报告](#归档投研报告) |
| [学习成长](#学习成长技能包) · `learning` | [开始学习](#开始学习)、[续学和复测](#续学和复测) |
| [产品需求开发](#产品需求开发技能包) · `product` | 暂无专属技能，可用基础技能整理需求、画流程图 |
| [视频制作](#视频制作技能包) · `video` | [经营与选题](#经营与选题)、[制作与配音](#制作与配音)、[审片发布与复盘](#审片发布与复盘) |

## 怎么调用

按[安装说明](../README.md#安装)运行脚本，一次装好全部技能。新开对话，输入具体的技能名和任务。第一次可以试试[润色中文](#润色中文)，示例里已经附了原文。

下面的例子采用 Codex 的写法，如 `$humanizer-zh`。在 Cursor 的 Agent 输入框里，把开头的 `$` 换成 `/`，写成 `/humanizer-zh`。在能读取技能的对话里，也可以说“请用 humanizer-zh 润色这段话”，再贴原文。

在本仓库里可以直接引用示例文件。在其他项目里，请附上对应的文件，或换成自己的材料。点击技能名可查看它的 `SKILL.md`。

## 基础技能包

[基础包](../packs/core/README.md)里的技能可以跨领域使用。例如，要给负责人写一份上线建议，可以先比较方案，整理支持结论的证据，再把结果做成网页或演示文稿。

### 查找现成技能

[find-skills](../skills/find-skills/SKILL.md) 按任务搜索可安装的技能。说清使用的工具和想完成的操作，可以先看候选项的来源和安装命令，再决定装哪个。

```text
$find-skills 我想给 React 表单写无障碍测试。帮我找合适的技能，
列出各自能测什么、来源和安装命令，先别安装。
```

### 比较方案

[first-principles-thinking](../skills/first-principles-thinking/SKILL.md) 把必须满足的条件和沿用至今的做法分开。给出目标、现状和限制，就能比较几种解法及改造成本。

```text
$first-principles-thinking 订单列表要在 1 秒内打开，统计数字允许延迟 5 分钟。
现在每次查询都要重新汇总。一定要加缓存吗？请比较两种做法和迁移成本。
```

### 整理汇报

[pyramid-principle](../skills/pyramid-principle/SKILL.md) 从零散记录中提炼结论，按理由组织证据。说明谁要读、对方要做什么决定，再指定邮件、汇报稿或演示大纲。

```text
$pyramid-principle 给负责人写一条消息，先说周五能否全量上线。
下单成功率 99.7%，要求至少 99.5%。回滚用了 18 分钟，要求不超过 10 分钟。
两项都达标才能上线，周四复测回滚。
```

### 润色中文

[humanizer-zh](../skills/humanizer-zh/SKILL.md) 删去空话和重复表述，保留事实、语气和原文的确定程度。贴上原文或附上文件，说明哪些词句不能改、是否需要写回文件。

```text
$humanizer-zh 把这条更新说明改短，保留“计划”和日期，只返回改稿。
我们目前正在对导出功能进行全面测试，并计划于 6 月 12 日开放试用。
```

### 画一张独立的图

[archify](../skills/archify/SKILL.md) 根据流程描述、Mermaid 或仓库代码画架构图、时序图、状态图等。说明起点、关键分支和结果，可以生成交互式 HTML 图并导出 SVG。

```text
$archify 画一张订单状态图。下单后等待付款，15 分钟未付就取消。
付款成功后等待发货，发货后等待签收，签收后完成。给我交互版和 SVG。
```

### 给文档配图

[doc-diagrams](../skills/doc-diagrams/SKILL.md) 根据文档格式选择画法。给 Markdown 配图时，用 `archify` 生成 SVG 并附上交互版链接。给网页配图时，直接用内联 SVG 或 HTML 和 CSS 绘制。请说明要画什么，放在哪份文档的哪个位置。

```text
$doc-diagrams 新建 docs/refund.md，在“退款流程”下面配图。
客服收到申请后核对订单。符合条件就原路退款，否则说明拒绝原因。
在正文嵌入静态图，图下附交互版链接。
```

### 设计界面

[frontend-design](../skills/frontend-design/SKILL.md) 为新界面或已有页面设计布局、字体和配色。说明谁在什么设备上使用、最常做什么，再给出页面内容或现有组件。

```text
$frontend-design 给仓库拣货员设计手机端订单页。每行显示货位、品名和数量。
拣货员单手操作，要能快速标记缺货。用示例数据做一个可操作的页面。
```

### 制作网页文档

[html-document](../skills/html-document/SKILL.md) 把报告、教程或方案做成双击就能打开的单个 HTML 文件。给出材料、读者和阅读场景。未指定路径时，文件保存在 `docs/html/` 下。

```text
$html-document 把本仓库的 README.md 做成一份给新同事看的安装指南。
Windows 和 macOS / Linux 分开写，保留命令和覆盖提醒，保存到 docs/html/setup.html。
```

### 处理演示文稿

[pptx](../skills/pptx/SKILL.md) 可以新建演示文稿、读取幻灯片和讲者备注，也可以修改 `.pptx` 或套用 `.potx` 模板。新建时给出材料、听众和时长。改稿时附上原文件，指定页码和要保留的内容。

```text
$pptx 根据本仓库的 README.md 做一份 4 页的新同事培训稿。
分别讲选包、安装、检查安装和第一次调用。每页加讲者备注，另存为入门培训.pptx。
```

## 股票投资技能包

[股票投资包](../packs/investing/README.md)用于筛选公司、研究经营情况、估值和复核买卖理由。只分析决策，不执行交易。拿到一份名单时用总入口，只想查一个问题时可以直接选专项技能。

下文的练习数据均为虚构，泡泡玛特报告使用公开资料。研究其他公司时，提供公司名或证券代码即可。有指定的资料截止日、财报、公告或研究记录，也可以一并提供。

### 从一份名单开始

[investing-research](../skills/investing-research/SKILL.md) 是投研总入口。提交公司名称、代码或表格后，它先逐家筛选，再为通过筛选并完成估值的公司各写一篇 HTML，另出一份名单汇总。全部未通过时直接列出原因。只要初筛结果，可以加一句“只做筛选”。

可用[五家虚构公司的材料](../skills/investing-report/assets/batch.json)练习初筛和机会成本比较。章节结构可参考[泡泡玛特历史报告](../investing/泡泡玛特/泡泡玛特-2026-12-27.html)。新版报告先用商业模式、企业文化和管理层的实际记录判断公司好不好。经营记录看最近 10 年，利润与现金流逐年分析最近 5 年。历史不足就列全。每股估值后给出买入策略，也可以明确不建议买入。

```text
$investing-research 只用附件 batch.json 里的虚构材料，复核这五家公司。
资料截至 2026 年 4 月 30 日。逐家说明去留，为通过者复算估值并出报告。
在汇总里比较把同一笔钱投给不同公司的结果。练习报告另存到临时目录。
```

### 核对投资原则

[investing-value-framework](../skills/investing-value-framework/SKILL.md) 用[个人投资原则](../skills/investing-value-framework/references/my-investment-principles.md)和[不为清单](../skills/investing-value-framework/references/stop-doing-list.md)检查决策。复盘时给出当时的理由和已知事实，把事后才知道的结果分开。

```text
$investing-value-framework 我当时想的是“股价比上次买入低了三成，再买些能摊低成本”。
请对照不为清单复盘。这个理由触及了哪条原则？当时还该核实什么？
```

### 筛选候选公司

[investing-company-screening](../skills/investing-company-screening/SKILL.md) 筛出值得深研的公司。未来股东现金流可折现、商业模式好就入选。企业文化或管理层任一项判差，直接排除。评为一般或证据不足时，带着疑点继续研究。用[四家公司的材料](../skills/investing-report/assets/screening.json)练习后，核对每家去留的依据。

```text
$investing-company-screening 按附件 screening.json 的材料筛选四家公司。
只列候选名单、每家去留的依据和可能改变判断的新证据，先不估值。
```

### 深入研究公司

[investing-company-research](../skills/investing-company-research/SKILL.md) 综合行业、商业模式、护城河、企业文化和财务证据，检验长期持有的理由。可以直接附上[初筛记录和经营数据](../skills/investing-report/assets/batch.json)。尚未筛选的公司会先做初筛。

```text
$investing-company-research 根据附件 batch.json 的初筛记录和经营数据，
比较安材与衡材的客户续约、竞争压力和股东现金。各找一条最能推翻原判断的证据。
```

### 看行业利润流向

[investing-industry-research](../skills/investing-industry-research/SKILL.md) 结合产能、销量、价格和成本，分析行业利润如何变化、落在哪个环节。说明市场范围和时间段，附上行业数据，如[丙厂材料 A 中的协会简报](../skills/investing-company-research/references/parallel-case.md)。

```text
$investing-industry-research 只看丙厂材料 A，比较全市 2024 年和 2025 年的
销量、产能和毛利总额。销量增加后，厂家合计多赚了吗？哪些环节还缺数据？
```

### 算清一笔订单

[investing-business-model](../skills/investing-business-model/SKILL.md) 从一笔订单查到普通股东能留下多少现金。用[丙厂材料 B](../skills/investing-company-research/references/parallel-case.md)练习核算成交价和成本。用[安材的虚构资料](../skills/investing-report/assets/annual.json)练习完整分析，分别检验现金够不够多、为什么能持续、两个十年各靠什么增长。

```text
$investing-business-model 用丙厂材料 B，按返利后的价格算每多卖一件能留下多少。
还有哪些费用没扣？客户验收后多久才付款？
```

```text
$investing-business-model 只用 annual.json 里的虚构材料，先看安材召回那年还剩多少现金。
若北材获得认证，安材十年后每股还能比今天多留下钱吗？若工厂延长耗材更换周期，
第二个十年的增长还靠什么？分别写明有证据的部分和仍需核实的条件。
```

### 检验竞争优势

[investing-moat](../skills/investing-moat/SKILL.md) 对照客户需求和最强替代方案，判断竞争优势有多强、是否在变化。可以用[丙厂的年报和客户文件](../skills/investing-company-research/references/parallel-case.md)比较对手获得认证前后的情况。

```text
$investing-moat 对照丙厂材料 B、C、F，分别站在 4 月 30 日和 5 月 6 日看，
丙厂有哪些证据能证明自己有定价权？下次续约时还要看什么？
```

### 核实管理层的承诺

[investing-management-culture](../skills/investing-management-culture/SKILL.md) 把管理层的承诺、行动和后果逐项对照，检查履约、纠错和利益冲突。附上公告和后续记录，例如[丙厂的扩产与召回记录](../skills/investing-company-research/references/parallel-case.md)。

```text
$investing-management-culture 读丙厂材料 E，把扩产和召回两件事分开。
哪些承诺有履行记录？判断关联采购是否损害股东利益还缺什么？
```

### 追查利润去了哪里

[investing-financial-analysis](../skills/investing-financial-analysis/SKILL.md) 对照三张财务报表和附注，逐项解释净利润与股东现金的差额。练习时用[丙厂材料 D](../skills/investing-company-research/references/parallel-case.md)，分开计算维持经营、扩张和借款的影响。

```text
$investing-financial-analysis 用丙厂材料 D，从净利润逐步算到每股股权自由现金流。
单列更新设备、扩建和净借款。仅凭这一年，能判断每股分红 3 元可持续吗？
```

### 估算每股价值

[investing-valuation](../skills/investing-valuation/SKILL.md) 用股东现金流、股数和折现假设估算每股价值区间。估值可能偏差很大，只供出价参考。有同日可比报价时，反推现价要求公司达到什么水平。公司确实非常好时，即使报价略高于基准估值，也要看愿不愿多付、能换来什么。

[甲厂的买卖案例](../skills/investing-value-framework/references/buy-sell-example.md)给出了两种分红情景。其中的折现率和仓位限制仅供练习。

```text
$investing-valuation 按甲厂案例的分红假设，分别用 8% 和 10% 的折现率，
复算保守和基准情景下的每股价值。要支撑 40 元的报价，每股每年得分红多少？
```

### 检查买入计划

[investing-buy-plan](../skills/investing-buy-plan/SKILL.md) 核对研究结论和报价，检查建仓或加仓计划。像[甲厂案例](../skills/investing-value-framework/references/buy-sell-example.md)那样列出可用资金、持仓和风险上限，再说明资金期限，就能逐项核算可用额度，列出暂停条件。

```text
$investing-buy-plan 用甲厂案例中首次买入前的组合，逐项算出可新增的金额。
哪条限制最先起作用？如果招标结果还没公布，下一笔要等什么？
```

### 复核已有持仓

[investing-sell-review](../skills/investing-sell-review/SKILL.md) 对照原买入理由、新公告和组合变化，比较持有、减仓、退出或换股的条件。附上带日期的买入记录和新证据，或先用[甲厂的两种跌价情形](../skills/investing-value-framework/references/buy-sell-example.md)练习。

```text
$investing-sell-review 甲厂股价同样跌到 32 元。对比案例中“招标尚无结果”
和“客户已经转单”两种情形。哪些原判断还成立？哪些估值假设要撤回？
```

### 归档投研报告

[investing-report](../skills/investing-report/SKILL.md) 把已核实的[研究记录](../skills/investing-report/assets/batch.json)、分歧和来源整理成可离线阅读和打印的 HTML。提供材料时注明资料截止日。

投研文件默认保存在 [`investing/`](../investing/)。本仓库路径是 `D:\Jacky\Projects\jacky-skills\investing`。每家公司一个子目录，文件名为 `公司名-日期.html`。名单汇总中的公司名链接到对应的独立报告。每章都有编号和大标题，电脑上从左侧目录跳转，手机上点顶栏的“目录”。文件名中的日期是研究日。同日再修订时，在日期后加 `-2`、`-3`，旧版保留。

要换目录，在提问时写明路径。下面的例子把练习报告存到临时目录。

```text
$investing-report 把附件 batch.json 中已核实的虚构研究整理成 HTML，
归档到临时目录。保留来源，检查汇总和各公司报告能否互相跳转。
```

## 学习成长技能包

[学习成长包](../packs/learning/README.md)里的 [learning-coach](../skills/learning-coach/SKILL.md) 先梳理[知识体系](../packs/learning/README.md#知识体系)，再按目标安排[学习路线](../packs/learning/README.md#学习路线)，逐个知识点记录[学习进度](../packs/learning/README.md#学习进度)。同样是学英语，接客户电话和读论文可以共用语法笔记，各走一条路线。

### 开始学习

只说“我想学习 Kotlin 协程”就能开始。教练简述学习路线，每次围绕一个完整问题讲解。比如两张图下载同样久，为什么只有一边能立刻点亮收藏？先看演示，再沿时间线算出点击等了多久，讲清阻塞、挂起和恢复。把点击推迟到图片到达后，还能看懂为什么两边又一样快了。初讲不出题。想直接练，可以说“先考我”。只想试一次，可以说“这次不建档”。

教练给每个知识点配[动画或交互演示](../skills/learning-coach/references/visuals.md)，先说清为什么选这个例子、该看哪里。讲等待，就在同一条时间线上对比两次点击。讲任务取消，就沿着任务树看哪些分支跟着停。某一步还没看懂，可以让教练换个角度再演一次。

```text
$learning-coach 给我建一个用英语接客户电话的计划。今天有 10 分钟。
我没接过英文电话。先演示一次客户临时改约时，怎么问清日期、时间和时区。
```

### 知识地图

在[知识体系](../skills/learning-coach/references/examples/kotlin-coroutines/知识体系.md)里按分支找问题。打开[交互地图](../skills/learning-coach/references/examples/kotlin-coroutines/知识地图.html#A3)，从“回调与挂起函数”可以回看它依赖的“阻塞、挂起与恢复”，也可以对照“上下文与调度器”，分清从哪一行继续和在哪条线程执行。有笔记的地方可以直接打开。

```text
$learning-coach 梳理 JPEG 和 HEIF 文件结构的知识体系，做一张离线地图。
把两种格式里定位主图数据的方法放在一起对照，标出哪些地方能用到已有的 HDR 笔记。
```

### 笔记和复习

每个知识点有自己的目录和一篇能独立读懂的[笔记](../skills/learning-coach/references/examples/kotlin-coroutines/A-等待与响应/A1-阻塞与挂起/笔记.md)。开头便于快速回顾，正文把原理、关键细节、案例和容易用错的地方放在一起讲。比如读[这篇 JPEG 笔记](../skills/learning-coach/references/examples/JPEG文件结构.md)，可以对照[交互演示](../skills/learning-coach/references/examples/JPEG文件结构.html#data)，看看同样遇到 FF，为什么有时该停，有时还要往下读。时间不够时，教练会记下停在哪一步。

回顾已学内容时，教练会邀请你试一次[费曼式讲解](../packs/learning/README.md#费曼式讲解)。说“我来讲，你当初学者”就能交换角色。教练先听你讲，再根据你的原话追问。需要时可以对照第一次讲解和补讲后的版本。只想听就说“这次你讲”，想检验能不能用就说“换个场景让我练”。

```text
$learning-coach 以后学任何主题，演示都优先用能离线打开的 HTML，不生成 MP4。
今天只用文字回顾上次的例子。
```

长期选择保存在 `~/.learning-coach/学习偏好.md`。上面的“今天只用文字”只影响本次回顾。

### 续学和复测

说出原来的目标和今天的限制。上次只听了讲解，就从那个例子接着学。已经练过的内容，可以换题复测。临时少练几分钟，长期计划保持不变。

```text
$learning-coach 继续英语客户电话练习。今天只有 5 分钟，不能开声音。
用文字对话复测我上次漏掉的时区，结束后记下下次要练什么。
```

每个目标默认放在 [`learning-lab/`](../learning-lab/) 下，例如 `learning-lab/Kotlin 协程/`。本仓库路径是 `D:\Jacky\Projects\jacky-skills\learning-lab`。知识体系、[学习路线](../skills/learning-coach/references/examples/kotlin-coroutines/学习路线.md)和[学习进度](../skills/learning-coach/references/examples/kotlin-coroutines/学习进度.md)用 Markdown 保存，讲义和实验按[模块和知识点](../packs/learning/README.md#文件放在哪里)存放。你也可以直接改文件。下次说“继续”时，教练会先看上次停在哪里，再接着讲。

## 产品需求开发技能包

[产品需求开发包](../packs/product/README.md)计划覆盖需求澄清、设计、开发、测试和验收。[清单](../packs/product/pack.json)目前只声明对基础包的依赖，暂无专属技能。

评审前可以用 [pyramid-principle](#整理汇报) 整理需求，再用 [doc-diagrams](#给文档配图) 画出流程分支。

```text
$pyramid-principle 整理成一页退款需求评审稿。已知未发货订单可以直接退款，
已发货订单要先退货。部分发货怎么办还没定。把待决定的问题放在开头。
```

## 视频制作技能包

[视频制作包](../packs/video/README.md)的总入口是 [video-creation](../skills/video-creation/SKILL.md)。给它账号目标、现有素材、发布平台和预算。完整项目按[项目说明](../skills/video-creation/references/project.md)保存脚本、素材、时间轴和验收记录，审片通过后交付视频、字幕、封面和发布文案。

```text
$video-creation 我有换机前后的录屏，想做一期给新手看的竖屏教程。
教观众验证备份能不能恢复。先查演示能证明什么，再制作视频和封面。
旁白像在帮朋友操作。请分别听干声和成片，听出合成腔就返工。
```

### 经营与选题

| 技能 | 准备什么，得到什么 | 调用示例 |
| --- | --- | --- |
| [创作准则](../skills/video-creation-principles/SKILL.md) | 从企划和预算判断是否值得拍，指出必须补的材料 | `$video-creation-principles 评估这份合作要求会不会误导观众。` |
| [账号定位](../skills/video-strategy/SKILL.md) | 根据受众、经验和工时确定主栏目、排期和验证方式 | `$video-strategy 我每周能投入一天，有维修经验，怎样选栏目？` |
| [市场调研](../skills/video-market/SKILL.md) | 从平台、搜索词和评论找未解决的问题，附样本和出处 | `$video-market 查近期换机教程里观众还在问什么。` |
| [热门作品拆解](../skills/video-breakdown/SKILL.md) | 对照两条作品和可用的后台数据，找出值得验证的做法 | `$video-breakdown 对比这两段开场，标出什么时候第一次展示结果。` |
| [变现分析](../skills/video-business-model/SKILL.md) | 根据分成、成本和退货记录估算保本条件 | `$video-business-model 按这份合作报价算最多能花多少工时。` |
| [选题](../skills/video-topic/SKILL.md) | 从观众提问与可拍材料选主问题，给出第一镜和取舍理由 | `$video-topic 从这批留言中选一个能用两台手机验证的题。` |
| [取材核实](../skills/video-research/SKILL.md) | 将台词、原始出处、测试结果和限制逐条对齐 | `$video-research 这次恢复测试能支持哪些结论？` |

### 制作与配音

| 技能 | 准备什么，得到什么 | 调用示例 |
| --- | --- | --- |
| [脚本](../skills/video-script/SKILL.md) | 把报告、逐字稿或素材写成口播，区分实读文本和屏幕写法 | `$video-script 按录屏步骤写台词，听起来像在教家人。` |
| [分镜](../skills/video-storyboard/SKILL.md) | 按脚本和录音实长列出镜头、入点、帧数与补拍清单 | `$video-storyboard 用这段旁白安排俯拍和录屏的切换。` |
| [视觉设计](../skills/video-visual/SKILL.md) | 给出关键帧、构图、字幕区和跨镜头设定 | `$video-visual 检查竖屏里按钮和字幕会不会重叠。` |
| [素材制作](../skills/video-assets/SKILL.md) | 按分镜准备镜头，记录原件、生成方式、使用范围和缺口 | `$video-assets 整理这批录屏，标出要遮挡的个人信息。` |
| [声音制作](../skills/video-audio/SKILL.md) | 用口播稿和已选音色试音、录制或合成，复听接缝和成片 | `$video-audio 先试读这段含型号的台词，名字读准，后半句放松。` |
| [动画](../skills/video-motion/SKILL.md) | 用有来源的数据生成可编辑的动态图表镜头 | `$video-motion 把三种方式的实测时间做成对比动画。` |
| [字幕](../skills/video-subtitles/SKILL.md) | 用录音和原稿校准时间，导出 SRT 和 ASS | `$video-subtitles 校对型号和数字，别拆开数字和单位。` |
| [剪辑](../skills/video-editing/SKILL.md) | 用分镜、素材、主声轨和字幕导出可审片的视频 | `$video-editing 剪好这期，保留恢复结果，混音别盖住轻声。` |

### 审片、发布与复盘

| 技能 | 准备什么，得到什么 | 调用示例 |
| --- | --- | --- |
| [成片审查](../skills/video-review/SKILL.md) | 核对视频、干声、资料和授权，按时间码列问题和复查结果 | `$video-review 完整看一次，特别检查旁白转折和镜头衔接。` |
| [发布准备](../skills/video-publish/SKILL.md) | 根据平台和成片制作封面、标题、文案，验收后打包 | `$video-publish 准备发布材料，注明合作关系，只保存本地。` |
| [收益复盘](../skills/video-analytics/SKILL.md) | 用留存、评论、结算、成本和工时判断下期怎么改 | `$video-analytics 按这份账算每小时结余，结合掉点选出最值得改的一处。` |
