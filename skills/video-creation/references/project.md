# 从选题到本地发布包

在仓库根目录运行 `python skills/video-creation/scripts/studio.py 命令 项目目录`。用安装副本时换成该脚本的绝对路径。脚本按同级目录找专项技能，项目路径可含中文和空格。所有 JSON、CSV 和 Markdown 都用 UTF-8。原始素材、合同、结算、音色标识和密钥别提交到公共仓库。

## 环境与项目

- 用 Python 3.11 或更高版本。渲染与技术检查需要 PATH 中有 FFmpeg 和 FFprobe。运行 `python skills/video-creation/scripts/studio.py doctor` 查看依赖。画面和字幕要有可用的中文字体。识别可选装 `python -m pip install faster-whisper`，图表动画另用 Node 和 npm。纯策划、写稿、准备语音请求和算账无需媒体依赖。
- `init video/片名` 只创建新目录。先填 `brief.md`，取材写 `research.md`，脚本写 `script.md`，分镜写 `storyboard.md`。原始工程放 `source/`，要剪的素材放 `assets/`，声音放 `audio/`。本仓库根目录的 `video/` 默认不纳入 Git，请另存备份。后续命令把项目目录作为第二个参数。
- 同名中间产物会更新，重新剪辑前留存要保留的旧版本。`release` 按版本另建目录。下文是字段示例，不能当真实录音、许可凭证或审片记录。

在本仓库的 Windows 工作区，如果有已经配置好的 `build/video-qa/venv`，可以直接用其中的解释器，不用改系统 PATH。该目录由本地环境提供，不随技能分发。

```powershell
& .\build\video-qa\venv\Scripts\python.exe .\skills\video-creation\scripts\studio.py doctor
```

## 配音

已有整轨录音就把工作副本放到 `audio/narration.wav`，保留原件。多段录音或 TTS 填 `narration.json`。每段用独立的英文、数字、下划线或短横线编号，别用 `narration`。时间以本段开头为零，单位秒。`direction` 只写表演意图，不在 `spoken` 里插提示。各段可单独覆盖 `direction`。

```json
{
  "voice_id": "换成获准使用的音色标识",
  "direction": "朋友刚要删旧手机的照片，先轻声拦住他，再放松下来，陪他一步步操作。",
  "segments": [
    {
      "id": "take01",
      "seconds": 6.5,
      "lines": [
        {"start": 0.1, "end": 1.1, "spoken": "先等等。", "text": "先等等"},
        {"start": 1.5, "end": 5.9, "spoken": "你挑一张去年拍的照片，试试能不能恢复。", "text": "挑一张去年拍的照片，试试能不能恢复"}
      ]
    }
  ]
}
```

1. `prepare` 检查时间行、语速和段号，在 `audio/requests/` 按段写 Sound 的 `extend_audio` 请求。它不会联网合成或保存新音色。仅使用当前计划列出的段号。由[配音技能](../../video-audio/SKILL.md)按 Sound 的要求选声、提交、保存、试听。实际可用时长还要扣除参考声音。真人分段录音可跳过 `prepare`，保留空的 `voice_id`。
2. 每段剪辑副本放 `audio/take01.wav` 等对应位置，确认首尾无截断或多余空白。`join` 按计划顺序转成 48 kHz 单声道并拼接，不改变语速。实测段长在 `audio/timings.json`。`captions.planned.json` 只按每段的真实起点平移预计时间，并未听写。
3. `transcribe 项目目录 --model small --language zh` 可用 faster-whisper 从主声轨识别词级时间，首次用模型名需要下载。也可传本地模型绝对路径。结果保存到 `captions.asr.json`。对照原声和台词，核对后另写 `captions.json`，不要直接拿初稿发布。

```json
[
  {"start": 0.12, "end": 1.16, "text": "先等等"},
  {"start": 1.54, "end": 5.96, "text": "挑一张去年拍的照片，试试能不能恢复"}
]
```

## 听录音

运行 `listen 项目目录 --take take01`，从 `audio/take01.wav` 取试听副本。省略 `--take` 时使用完整旁白。加 `--mix` 会同时从 `output/cut.mp4` 取同时间段的声音。`--start` 和 `--seconds` 指定以秒计的起点和长度，默认从头到尾。文件放在 `output/listen/` 的独立目录里，保持原速，按 24 kHz 单声道导出便于试听，原件不变。比对语气后还要听原始音质和最终立体声混音。这个命令既不播放也不自动判分。

## 剪辑和混音

填 `plan.json`。`frames` 是正整数帧数，`in` 是源素材入点秒数。`fps` 用整数。所用文件按项目内相对路径填写。图像支持 JPG、PNG、BMP 和静态 WebP。`contain` 保留完整画幅，`cover` 居中裁切，检查有没有损失重要细节。镜头按顺序直接切换，动画和复杂转场可先渲染成素材。视频源的音轨不会自动加入。

```json
{
  "width": 1920, "height": 1080, "fps": 30,
  "font": "Microsoft YaHei", "font_size": 52, "bottom": 110,
  "burn": true, "target_lufs": -16,
  "shots": [
    {"source": "assets/phone.mp4", "in": 1.2, "frames": 75, "fit": "cover"},
    {"source": "assets/restore.png", "frames": 120, "fit": "contain"}
  ],
  "tracks": [
    {"source": "assets/room.wav", "at": 0, "in": 0, "seconds": 6.5, "gain_db": -20, "fade": 0.2}
  ]
}
```

- `tracks` 不需要时填空数组。`at` 为辅轨在成片中的起点，`seconds` 为截取时长，`gain_db` 为增益，`fade` 为两端各自淡入淡出秒数。辅轨不自动循环。响度和字号是制作起点，按实际平台和内容调整。竖屏交换宽高后重排构图、字号和底部边距。
- `captions` 校验时间和行长，按画幅估算文字宽度，导出 SRT 和 ASS。`burn` 控制是否压入字幕。`render` 自动导出字幕，渲染审片用的 `output/cut.mp4`，保存输入与导出文件的摘要。镜头总时长要覆盖完整旁白。有意留白时复听片尾。

## 审片与发布

先放好 `cover.png` 和 `publish.md`。在 `rights.json` 中逐项登记所有镜头、辅轨、`audio/narration.wav` 和 `cover.png`，键名同时间轴中的路径。结构如下，只有核对实际证据通过后才把 `pending` 改成 `cleared`。

```json
{
  "assets/phone.mp4": {"status": "pending", "evidence": "填写原件位置、作者、用途范围和授权依据"}
}
```

运行 `inspect`，查阅 `output/technical.json`，按[验收标准](../../video-review/SKILL.md)填写打印出的审片文件。检查者写在 `reviewer`，每项填具体 `evidence` 和布尔值 `pass`。不要改 `files`。脚本只能核对文件与记录，不能代替观众判断或判定授权真伪。

`release` 会再次校验，生成 `output/release-版本/`，只含 `final.mp4`、`captions.srt`、`cover.png` 和 `publish.md`。不会上传。输入素材、音轨、时间轴、字幕或视频有变动先重新渲染。封面、权利记录或发布材料改过就重新审片。未完成审片时只保留粗剪。

## 收益复盘

填写 `metrics.csv`，执行 `report`，成功后再读 `output/earnings.json`。报表里的 `metrics_sha256` 对应本次输入文件。运行失败时旧报表可能还在，不能当作本次结果。

每行是一条作品一个独立统计期的增量。别相加重叠窗口或累计快照。`id` 和 `period` 的组合不能重复。`currency` 只用同一币种。`views` 是播放次数，`orders` 是归因订单数。金额不写货币符号或千分位。

- `settled` 填实际结算收入，`refunds` 只填尚未从这笔收入中扣除的退款，`cash_cost` 填现金成本。三者均按非负数录入。创作者自己的时间另填 `hours` 和 `hourly_rate`，别把已付外包费再算一次。
- `cash_surplus` 等于结算收入减退款和现金成本。`after_labor` 再扣各行工时乘以对应时薪的合计。`cash_per_hour` 和 `cash_per_1000_views` 都按现金结余计算。
- 确认没有就写 0，未知留空。缺值影响的汇总或分母为零时输出 `null`。本工具无法判断不同编号对应的订单是否重合，汇总前先对账。
