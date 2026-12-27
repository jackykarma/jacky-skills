# 学习成长技能包

在对话里说“用 [learning-coach](../../skills/learning-coach/SKILL.md) 带我学 Kotlin 协程”就能开始。教练先给出路线，再讲协程能解决什么问题、为什么选这个例子、演示时看哪里。第一轮不出题。想接着听就说“继续”，想试试再跟着做一步。

## 学习路线

[学习路线.md](../../skills/learning-coach/references/examples/kotlin-coroutines/学习路线.md) 列出目标、范围、每个知识点要先懂什么、怎么学、学到什么程度。Kotlin 示例从下载图片时点收藏讲起。先看点击为什么要排队，再看程序收到图片后怎么接着做。最后把这些知识用到一个图片搜索页里。

每讲一个知识点，教练都会[按难点选动画或交互演示](../../skills/learning-coach/references/visuals.md)。讲等待时，把两颗心放在同一条时间线上，看[第 0.5 秒点收藏](../../skills/learning-coach/references/examples/kotlin-coroutines/A1-收藏.html#early)时哪边要排队。讲任务归属时，换成一棵能逐层展开的任务树，关闭页面看哪些分支随之停下。补讲和复习可以直接回到关键一步，看不清就换个角度演。

## 笔记与复习

每个讲过的知识点都有[独立笔记](../../skills/learning-coach/references/examples/kotlin-coroutines/A1-阻塞与挂起.md)。开头是一分钟回顾，往下能找到案例、推理过程和演示。后续追问和补讲也整理在原笔记里。学完一个模块，教练会用一项完整任务把相关知识点串成阶段总结。

可以说“用一分钟回顾上次的内容”“重放收藏按钮亮起的那一步”“串起来讲讲这周学的内容”。复习完说“继续”，仍从原先停下的地方接着学。

## 费曼式讲解

第一轮先听完整示范。下次回顾或模块结束时，教练会邀请你挑一个已学概念，用自己的话讲给初学者听。教练根据你的原话一次追问一个问题。哪一步说不清，就重点补讲那一步。之后可以[对照两次讲解](../../skills/learning-coach/references/examples/kotlin-coroutines/A1-阻塞与挂起.md#自己讲一次)，看自己补上了什么。

说“我来讲”就能开始，想跳过可以说“你讲”。想检验能否实际运用，再说“换个场景让我练”。[讲解、应用、迁移和延迟复测](../../skills/learning-coach/references/library.md#学习表现与证据)各有自己的记录。

## 学习进度

[学习进度.md](../../skills/learning-coach/references/examples/kotlin-coroutines/学习进度.md) 开头写本周重点、当前知识点和下一次从哪里继续。往下可以按编号打开笔记和演示，查看历次记录。只听过讲解就记到讲解，练过才写练习结果。

可以直接对教练说“接着上次的例子讲，今天只有五分钟”，也可以说“对照路线，看看哪些只听过、哪些还没学”。想直接测验就说“考考我”。只体验一次可以说“不用记录”。更多说法见[建档、续学和复测示例](../../docs/skill-guide.md#学习成长技能包)。

## 文件放在哪里

每个目标一个目录。教练在对话里直接读写文件，你也可以用文本编辑器修改。无需启动服务或安装额外软件。

```text
learning-lab/Kotlin 协程/
├── 学习路线.md
├── 学习进度.md
├── A1-阻塞与挂起.md
└── 动画和实验代码
```

本仓库路径是 `D:\Jacky\Projects\jacky-skills\learning-lab`。也可以指定目录，或用 `LEARNING_COACH_HOME` 设置档案根目录。已有旧版 JSON 档案时，教练在续学时整理成 Markdown，保留原件。换电脑时备份整个目标目录。详见[用文件管理学习](../../skills/learning-coach/references/library.md)。

跨主题的[个人偏好](../../skills/learning-coach/references/library.md#学习偏好)单独放在 `~/.learning-coach/学习偏好.md`。可以说“以后学什么都优先用离线 HTML 动画”。某门课另有约定时按那门课的要求。临时说“今天只看文字”只影响这一次。

[包清单](pack.json)依赖[基础包](../core/README.md)。安装方法见[仓库说明](../../README.md#安装)。
