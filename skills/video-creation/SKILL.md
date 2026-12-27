---
name: video-creation
description: 自媒体视频总入口。从账号经营、选题或一份资料出发，组织脚本、真人感配音、画面制作、剪辑、审片、发布准备和经营复盘。
---

# 自媒体视频创作

先读[创作准则](../video-creation-principles/SKILL.md)。判断用户要的是一个阶段、完整成片还是续做已有项目。先找已有文件、批准的声音和历史反馈，保留有效工作。只追问会改变创作方向或导致无法继续的缺口，其他可逆选择写进创作说明。

## 从哪里开始

| 现有材料 | 接下来做什么 |
| --- | --- |
| 只有账号目标 | 用[定位](../video-strategy/SKILL.md)确定服务谁，做[市场调研](../video-market/SKILL.md)和[同类作品拆解](../video-breakdown/SKILL.md)，用[变现分析](../video-business-model/SKILL.md)定预算，再[选题](../video-topic/SKILL.md)。 |
| 有选题、文章或研究报告 | 从[取材核实](../video-research/SKILL.md)开始，先找到能在画面里证明的事。保留来源和不确定性，用[脚本](../video-script/SKILL.md)改成适合听的故事。 |
| 有台词或录音 | 按[声音制作](../video-audio/SKILL.md)先听试音，确认像人在说话。按[分镜](../video-storyboard/SKILL.md)列必拍镜头，按[视觉设定](../video-visual/SKILL.md)制作[素材](../video-assets/SKILL.md)和[动画](../video-motion/SKILL.md)。 |
| 有素材或粗剪 | 校准[字幕](../video-subtitles/SKILL.md)，完成[剪辑混音](../video-editing/SKILL.md)、[封面与发布文案](../video-publish/SKILL.md)和[审片](../video-review/SKILL.md)。 |
| 已经发布 | 用[数据复盘](../video-analytics/SKILL.md)核对收入、成本和观众反馈，更新下一期的选题与预算。 |

## 做完整项目

用[项目说明](references/project.md)中的 `scripts/studio.py` 管理文件。默认在用户的创作目录下建 `video/片名`，源文件、许可凭证和成片留在项目里。新项目用 `init`，已有项目先读 `brief.md` 和现有时间轴，不覆盖用户原件。优先沿用用户的剪辑环境，内置工具适用于有旁白的作品。

- 在 `brief.md` 写清这期给观众什么、与同类作品有何不同、最多花多少钱、靠什么获得收入、在哪发布、何时复盘。没有可信材料时缩小问题或补证。只缺配音或拍摄条件时，先完成其他部分，标明受影响的镜头。
- 先确定能说、能拍、能证明的内容，再花时间精修。声音节奏决定镜头和字幕的实际长度，重录后重新对齐。剪完先按观众的方式完整看一遍，再逐项查问题。
- 给出可打开的成片、封面、发布稿、字幕和工程路径，说明尚需验证的商业假设。未通过审片就列具体缺口，不将粗剪称为发布版。打包仅保存到本地。
