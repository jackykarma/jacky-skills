---
name: video-subtitles
description: 从普通话录音、带时间码台词或现有字幕制作同步字幕，支持本地 faster-whisper 识别、SRT 和 ASS 导出。
---

# 语音识别与字幕校对

1. 用最终旁白作为时间基准。按[项目说明](../video-creation/references/project.md)运行 `studio.py transcribe 项目` 生成 `captions.asr.json`。本地模型可传 `--model 路径`。无模型时按录音实际起止点校对 `captions.planned.json` 或手工打点。已有字幕按时间转换，保留原件。
2. 对照[脚本](../video-script/SKILL.md)和原声逐句听。识别结果和预估时间都只是初稿。核对姓名、同音字、数值、单位、否定和限定条件。配音说错时先修声音。字幕可保留数字和标准拼写，不得偷偷改正语义或加上没说的卖点。
3. 在语义停顿处分行。一个姓名、一组数字和单位不要拆开。保持一到两行，给观众留出看操作的时间。音效承载关键信息时补简短说明。按平台检查安全区，必要时重排画面。
4. 将校准后的 `start、end、text` 数组存为 `captions.json`。运行 `studio.py captions 项目`，检查 `output/captions.srt` 与 `output/captions.ass`。抽查片头、密集段、镜头切换和片尾，再完整观看。重录或改时间轴后重新校准，上传时避免重复显示字幕。
