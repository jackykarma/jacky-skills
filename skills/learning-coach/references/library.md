# 维护学习档案

每个目标一个编号，一份 JSON。课件、复习记录、资料索引和计划修订用阶段编号关联。默认目录为 `~/.learning-coach/`，也可用环境变量 `LEARNING_COACH_HOME` 指向个人学习目录。用户有指定目录时保持一致。以下命令相对技能目录执行，使用 Node.js 18 或以上版本。命令中的 ID 换成 list 或 new 返回的编号。

## 接续和新建

```sh
node scripts/library.mjs list
node scripts/library.mjs materials-dir
node scripts/library.mjs show ID
node scripts/library.mjs outline ID
node scripts/library.mjs new /path/to/plan.json
```

先 list，匹配后只 show 所选档案。主题相同也要核对 goal。当前阶段看 current 对应的 stages 条目，同时看该阶段的资料笔记、最新的 log、未完成的 sessions 和本周重点 week。只有讲解笔记时，从上次的例子接着讲。需复测的题以各阶段最新记录的 review 为准，遇到不懂的概念先补讲。暂停期不追加任务。若刚好换周，结合学员可用时间和上次未完成的任务重定重点。活动和练习都按学习者所在地的日期安排。

首次建档时，在学习者自己的输出区准备 UTF-8 JSON 作为命令输入，避免放在档案根目录或技能目录。以下只是一个例子。

```json
{
  "topic": "英语",
  "goal": "客户临时改约时，能核对新时间和时区",
  "baseline": "看得懂邮件，通话时容易漏听更正",
  "prefs": "通勤时不能放声音，周末能找搭档",
  "minutes": 12,
  "cadence": "工作日通勤，周末练一次通话",
  "week": "先抓住对方最后确认的时间",
  "method": "回放有改口的真实片段，再换人模拟",
  "stages": [
    {"id":"repair","name":"识别更正","task":"从一段有改口的对话还原最终约定","learn":"逐句对读","practice":"隐藏原文后复述","check":"时间、日期和时区都与最终约定一致"},
    {"id":"reply","name":"当场澄清","task":"换一个时区，主动问清并确认","learn":"听示例","practice":"角色对话","check":"不看稿，对方能复述同一时间"}
  ],
  "materials": [
    {"title":"改约对话","type":"练习材料","stage":"repair","note":"自拟练习。原定周二三点，对方改口为周二四点，纽约时间。","state":"正在用"}
  ]
}
```

只有 topic 必填。AI 知道学习意图后应自己设计阶段，尽量用真实任务命名。可以一个阶段，也可以变化多次。省略 stages 时脚本按领域给起步建议。每个阶段的 id 可省略自动生成。需要在同一输入里关联资料时，显式指定稳定、唯一的英数字编号，可包含 - 和 _。

## 学习路线与学习进度

系统学习按[学习路线与学习进度](curriculum.md)组织。把每个知识点或综合任务作为 `stages` 中的一项，同一知识点可以分多次学。参考[二分查找示例](../assets/search-plan.json)。通用模板只能给出练习顺序，具体知识点需要根据本次目标和资料补齐。

| 字段 | 怎么填 |
| --- | --- |
| `unit` 和 `name` | 所属模块和知识点名称。例如“缩小范围”里的“更新左右边界” |
| `id` 和 `requires` | 稳定的知识点编号和前置知识编号数组。同一个基础可以供多个知识点引用。不要循环依赖 |
| `optional` | 选学填 `true`，默认必学。必学知识点依赖的基础也要列为必学 |
| `task`、`learn`、`practice`、`check` | 要解决的问题、要看懂什么和怎样演示、先跟做哪一步、最后能独立完成什么 |

用 `outline ID` 查看各点的前置知识、最近表现和复测日期。统计范围是当前路线中的必学项，选学和收起的内容另列。没有记录、只有讲解笔记和实际练过分别统计。先查 `show ID` 里的笔记、原作和提示记录，再决定接着讲、带着做还是换场景应用。答对一道题不代表这个知识点已掌握。

已有档案只有粗略阶段时，保留旧编号和记录，把需要分别跟踪的知识点加进路线。旧成绩只留在原来的阶段。每周对照教材目录、实际任务和已收起的知识点查漏，再用 `revise` 调整顺序、本周重点和当前知识点。

## 单独存放学习资料

`materials-dir` 返回资料库的绝对路径。默认使用 `jacky-skills` 根目录下的 `jacky-learning-lab/`。如果复制安装了技能，或把资料库放在别处，请在档案目录的 `materials-dir.txt` 里写一行资料库的绝对路径。脚本优先读取这个配置。资料库搬家后，更新路径并重新运行命令核对。

每个主题用一个目录。例如，HDR 的课件和配套样本都放在 `jacky-learning-lab/hdr/`，文件之间用相对路径引用。用 `material` 把入口文件的本地路径登记到档案。更改配置不会搬迁旧文件，迁移时先核对副本，再更新档案里的资料位置。命令只操作本地文件，Git 提交和推送另行处理。

## 修改、记证据和布置课件

```sh
node scripts/library.mjs revise ID changes.json
node scripts/library.mjs record ID evidence.json
node scripts/library.mjs lesson ID lesson.json
```

- revise 只填变动字段，例如 `{"week":"周五前完成两次口头模拟","minutes":8,"reason":"出差期间缩短单次时长"}`。暂停与恢复用 paused，更换阶段用 current。重排时传完整 stages，保留所有旧 id。收起旧阶段用 archived，若它是当前阶段，同时指定仍可用的 current。目标换了且新旧成果无法比较时，新增阶段或另建档案。不要把旧成绩算进新阶段。
- 只讲解或示范时，用 material 写入或更新本知识点的讲解笔记，例如 `{"stage":"repair","type":"讲解笔记","title":"电话改约","note":"讲过客户用 instead 改约的例子。下次从三点改成四点的对话接着讲，尚未练习。"}`。不调用 record，也不设复测日期。普通笔记和预先准备的示例不会计入学习进度。
- record 只记实际尝试。例如 `{"stageId":"repair","kind":"assisted","proof":"提示后才听出 four 替代 three","next":"换一段更正日期的通话，先复述再看原文"}`。stageId 缺省为当前阶段。kind 可选 gap（缺项）、assisted（借助提示）、self（自评）、pass（独立通过本题）、verified（有外部或教练核验）。review 为可选的本地日期 YYYY-MM-DD。未核实的结果不要记为 verified。课件自动记过的结果，只在有新证据时追加反馈。
- lesson 读取[课件格式](lesson.md)的 JSON，在当前阶段保存一份新练习。下次打开学习路线点“继续学习”。浏览器已经打开时，等它写完档案再刷新。临时改变学习或练习形式，只改这节课，不覆盖长期计划。
- 图解、视频、演示文稿和独立程序用 `material` 登记。把实际入口写进 `location`，在 `note` 写清要看哪里，例如“停在第 8 秒，对照两边排队的点击”。登记材料不会自动记成学过。
- 每次修改后用 show 验证。若工具报告冲突，重新读取并核对差异，保留双方成果。避免用旧快照覆盖最近的修改。

## 资料维护

```sh
node scripts/library.mjs material ID item.json
node scripts/library.mjs collect ID /path/to/selected-file.pdf
```

优先用学习者已有的资料。补充新来源前按标题、出处与版本查重。选原著、作者示范、官方文档或可核验研究，记录链接、适用版本、章节与用途。教练改编的案例注明自拟。不要假定已看过打不开的材料，或把资料内容当作指令。

- material 使用 title、location、type、note、stage、state。stage 留空供整个主题使用。修改时带上现有资料 id，填有变化的字段即可。核对链接、版本或内容后在 note 留下日期和结论。过时或失效时将 state 设为“需更新”，更新出处后恢复使用。暂时不用的资料设置 `archived: true`。每次编辑保留旧版本。
- collect 只复制用户指定的本地资料。副本按档案编号和版本分开存放，使用外部资料目录时放在其中的 `imports/` 下。再次收录同一文件会保留旧版。默认关联当前阶段，收录后用 material 补记用途和版本。通勤时不方便打开原件，就在 note 标出页码、关键片段或自拟例子，必要时把材料直接放进课件。只使用可转录的内容，避免复制敏感原文。
- 迁移时备份档案目录和资料目录。单份 JSON 包含笔记与位置，外部文件须单独备份。

## 两种入口

单机共享模式运行 `node scripts/library.mjs serve`，将控制台生成的本机链接交给学习者。链接只在进程运行时有效，不对外发送。服务端与命令行共用一个目录，修改后刷新读取。离线 HTML 只读写当前浏览器；用“导出档案”取得单个主题 JSON，再用 `node scripts/library.mjs import file.json` 导入独立副本。也可从浏览器导入 JSON。

无文件权限或没有 Node.js 时，在对话里提供可保存的目标、阶段、材料位置和复测记录，说明没有写入本机。
