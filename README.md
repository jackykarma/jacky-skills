# jacky-skills

个人 AI 技能仓库。每个技能在 [skills/](skills/) 下维护一份，按使用场景编入 [packs/](packs/) 中的一个或多个技能包。

**投资研究总入口是 [`investing-research`](skills/investing-research/SKILL.md)。** [安装](#安装)后，在 Cursor 输入 `/investing-research`，在 Codex 输入 `$investing-research`，再贴上公司名称或证券代码。只想初筛时，加一句“只做筛选”。

公司投研先看商业模式、企业文化和管理层，分析未来 10 年、20 年每股自由现金流靠什么增长，估值只供出价参考。报告和名单汇总默认保存在 [`investing/`](investing/)。本仓库路径是 `D:\Jacky\Projects\jacky-skills\investing`。每家公司一个子目录，文件名为 `公司名-日期.html`。可参考[泡泡玛特历史报告](investing/泡泡玛特/泡泡玛特-2026-12-27.html)的章节结构，或用[虚构练习数据](skills/investing-report/assets/annual.json)试跑新版报告。

学习资料默认保存在 [`learning-lab/`](learning-lab/)。本仓库路径是 `D:\Jacky\Projects\jacky-skills\learning-lab`。每个目标的根目录放路线和进度，笔记、演示和练习按[模块和知识点](packs/learning/README.md#文件放在哪里)分目录存放。

## 技能包

在[技能包使用指南](docs/skill-guide.md)里可以按任务找技能。每项都写明要准备什么、能得到什么结果，并附有可复制的调用示例。

| 技能包 | 范围 | 依赖 | 直接收录 |
| --- | --- | --- | --- |
| [基础](packs/core/README.md) · `core` | 思考、结构化表达、技能发现、中文润色、绘图、设计、文档制作 | 无 | 9 |
| [产品需求开发](packs/product/README.md) · `product` | 计划覆盖需求、设计、开发、测试与验收 | `core` | 0 |
| [股票投资](packs/investing/README.md) · `investing` | 价值投资原则、候选筛选、公司与行业调研、估值、买卖决策与 HTML 报告 | `core` | 13 |
| [学习成长](packs/learning/README.md) · `learning` | 按知识点讲解、演示和复习，用 Markdown 管理路线、笔记和进度 | `core` | 1 |
| [视频制作](packs/video/README.md) · `video` | [自媒体创作](skills/video-creation/SKILL.md)、账号定位、变现、取材、配音、剪辑、审片与收益复盘 | `core` | 19 |

每个包的 `pack.json` 记录技能清单及依赖。“直接收录”只统计本包清单中的技能，依赖包里的技能不重复计数。

## 目录结构

```text
jacky-skills/
├── AGENTS.md                 # 本仓库的维护约定
├── README.md
├── manifest.json             # 安装目标和目录映射
├── packs/                    # 每个包包含 pack.json 和 README.md
│   ├── core/
│   ├── product/
│   ├── investing/
│   ├── learning/
│   └── video/
├── skills/                   # 技能实现
│   └── <skill-name>/
│       └── SKILL.md
├── tools/                    # 跨技能共享的工具
├── scripts/                  # 仓库管理和安装脚本
│   ├── install.ps1
│   └── install.sh
├── investing/                # 投研报告，每家公司一个目录
├── learning-lab/             # 学习路线、进度和资料，每个目标一个目录
└── docs/                     # 使用与维护文档
    ├── skill-guide.md
    └── skill-development.md
```

## 安装

在仓库根目录运行安装脚本。脚本会安装 `skills/` 下所有含 `SKILL.md` 的一级目录，暂不支持按包安装。投研和视频创作入口依赖同级技能的准则、模板和脚本，请保留完整目录。视频渲染所需的媒体工具见[项目说明](skills/video-creation/references/project.md)。

| 目标 | 安装目录 |
| --- | --- |
| `codex` | `~/.agents/skills`，[Codex](https://developers.openai.com/codex/skills/) 和 [Cursor](https://cursor.com/docs/context/skills) 都会读取 |
| `cursor` | `~/.cursor/skills` |
| `claude` | `~/.claude/skills` |
| `all`（默认） | 以上三个目录 |

同时使用 Cursor 和 Codex 时，选 `codex` 即可。下面的示例都跳过已有目录。**省略 `-SkipExisting` 或 `--skip-existing` 时，脚本会替换同名目录**，请先备份本地修改。

### Windows PowerShell

```powershell
# 安装到 Cursor 和 Codex 共用的目录
.\scripts\install.ps1 -Target codex -SkipExisting

# 只在 Cursor 目录创建符号链接
.\scripts\install.ps1 -Target cursor -Mode link -SkipExisting
```

Windows 创建符号链接可能需要启用开发者模式或使用管理员权限。

### macOS / Linux

```bash
# 安装到 Cursor 和 Codex 共用的目录
bash scripts/install.sh --target codex --skip-existing

# 只在 Claude Code 目录创建符号链接
bash scripts/install.sh --target claude --mode link --skip-existing
```

脚本默认复制文件（`copy`）。更新副本时，省略 `-SkipExisting` 或 `--skip-existing` 后重新安装。使用符号链接（`link`）时，修改已有技能会直接生效。新增技能后再运行一次安装脚本即可。

### 检查安装

新开对话，在 Cursor 的 Agent 输入框键入 `/`，或在 Codex CLI 中运行 `/skills`，搜索 `investing-research`。如果找不到，先检查目标目录里是否有 `investing-research/SKILL.md`，再重启客户端。若所用的 Cursor 版本没有读取共享目录，可将安装目标改为 `cursor`。

## 扩展仓库

参阅[新增和维护技能](docs/skill-development.md)，了解如何编写技能、选择归属和更新包清单。通用脚本与 CLI 工具的用法记录在 [tools/README.md](tools/README.md)。
