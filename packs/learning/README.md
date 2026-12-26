# 学习成长技能包

在对话里说“用 [learning-coach](../../skills/learning-coach/SKILL.md) 带我学 Kotlin 协程”就能开始。教练先给出学习路线，讲清技术的来历，再选一个看得懂的例子演示。第一轮不出题。想接着听就说“继续”，想试试再跟着做一步。

## 学习路线

[学习路线.md](../../skills/learning-coach/references/examples/kotlin-coroutines/学习路线.md) 列出目标、范围、每个知识点要先懂什么、怎么学、学到什么程度。Kotlin 示例从下载图片时点收藏讲起。先看点击为什么要排队，再看程序收到图片后怎么接着做。最后把这些知识用到一个图片搜索页里。

同一个难点可以换几种讲法。比如看不清点击时发生了什么，就把按钮和界面线程的状态放在同一条时间线上。想知道为什么有时不用排队，就把点击时间从第 0.5 秒改到第 3.5 秒，观察差别。图解、动画、视频和交互实验都可以[按难点选用](../../skills/learning-coach/references/visuals.md)。

## 学习进度

[学习进度.md](../../skills/learning-coach/references/examples/kotlin-coroutines/学习进度.md) 开头写本周重点、当前知识点和下一次从哪里继续。往下可以查每个知识点的实际表现和历次记录。只听过讲解就记到讲解，练过才写练习结果。

可以直接对教练说“接着上次的例子讲，今天只有五分钟”，也可以说“对照路线，看看哪些只听过、哪些还没学”。想直接测验就说“考考我”。只体验一次可以说“不用记录”。更多说法见[建档、续学和复测示例](../../docs/skill-guide.md#学习成长技能包)。

## 文件放在哪里

每个目标一个目录。教练在对话里直接读写文件，你也可以用文本编辑器修改。无需启动服务或安装额外软件。

```text
learning-lab/Kotlin 协程/
├── 学习路线.md
├── 学习进度.md
└── 讲义、动画和实验代码
```

本仓库路径是 `D:\Jacky\Projects\jacky-skills\learning-lab`。也可以指定目录，或用 `LEARNING_COACH_HOME` 设置档案根目录。已有旧版 JSON 档案时，教练在续学时把相关内容整理到两份 Markdown 里，原件保留。换电脑时备份整个目标目录。具体路径和旧档案的处理见[用文件管理学习](../../skills/learning-coach/references/library.md)。

[包清单](pack.json)依赖[基础包](../core/README.md)。安装方法见[仓库说明](../../README.md#安装)。
