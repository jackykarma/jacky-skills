# HDR 影像实验室

解压整个文件夹，打开 [HDR.html](HDR.html)。动画、曲线、字节与增益图可以离线操作。播放原片则需要支持对应编码、格式与颜色管理的播放器。课件里的亮度都是参考值或模拟值，不是你屏幕的测量结果。

## 第一次怎么练

先看两个 10 位 MP4 的共同条件，尝试判断能否认定 HDR。再看实验台，在「看高光」里拖动分界线，在「算亮度」里比较 509、573 和 723，在「读文件」里检查手头的样本，最后拆开「增益图」。换一个从未分析过的文件，写下已知、未知与下一步验证方法。

在学习工作台里选择 HDR 档案，点「继续练习」可以记录进度。工作台关闭时也可做 [独立练习](practice.html)，结果留在本机浏览器里。需要接续个人档案时，可把「复制复盘」的内容交给教练核对。[课程数据](lesson.json) 可用于导入课程，不含成绩。

## 学习路线

### 1. 从像素到屏幕

观察截断与压缩，比较同一块灰阶在 PQ、HLG、SDR 里的码值。滑动分界线，按 ITU-R BT.2100 的参考模型读曲线。先盲判两份视频，再用新片段写三句排错判断。

验收时，读懂一个灰阶和一组颜色标签，解释实际亮度为何还需验证。

### 2. 自己算出高光

从 1000 nit 推到 PQ 的 10 位码值，再反算一次。比较 HLG 的参考条件。看计算器的分段函数和反函数，查 BT.2100 窄范围与 BT.2408 参考白。手算两块灰阶，换一个 HLG 峰值假设后复查。

验收时，给出范围、公式和舍入误差，说明中性灰捷径为何不适用于任意彩色像素。

### 3. 拆解照片存储

比较直接编码的 AVIF 和带增益图的 JPEG，找到像素和解释参数。跟读 Apple 自适应 HDR 图像演示，对照 AOMedia 与 Android 规范。用本地检查器查两张原图，调整增益权重，再检查一份导出副本。

验收时，能定位主图与属性或辅助图，解释只保留底图的后果。

### 4. 拆解视频存储

定位 MP4 的 colr、HEVC 的 SPS/VUI 及 SEI，分辨 PQ、HLG、HDR10 与动态元数据。对照 Apple 元数据文档与 x265 参数，逐层阅读首帧报告。用三份 MP4 找颜色编号，再诊断一次 unknown 或标签不一致。

验收时，交出两条可复查的文件偏移、检测命令和一份字段对照，说明冲突时怎么查。

### 5. 从拍摄到交付

选一张照片或一段视频走完输入变换、调色、映射、编码和回读。按 ITU 制作指南看参考白，查看平台交付要求，推演逆光场景。优先用自己的 RAW 或 Log 素材。没有相机时用合成灰阶重建 PQ 与 SDR 两条输出。

验收时，保留来源、变换、导出参数与回读结果，能说出高光在哪一步发生改变。

### 6. 诊断显示差异

用陌生文件排查手机与电脑的外观差异，区分编码、软件转换和屏幕限制。按显示管线逐段排除问题，观察同帧同窗口下的变化。只换一个播放条件复测。过几天换一种文件独立复查。

验收时，交付含文件字段、像素证据、受控实验与未确认项的报告。没有仪器时标明未测亮度。

## 样本及实验边界

| 文件 | 如何使用 |
| --- | --- |
| [lake-pq.mp4](lake-pq.mp4) | 10 位 HEVC，BT.2020 与 PQ。查看母版和光级 SEI |
| [lake-hlg.mp4](lake-hlg.mp4) | 对照 HLG。按 1000 nit 理想黑参考模型，由量化后的 PQ 中性灰反算 |
| [lake-sdr.mp4](lake-sdr.mp4) | 10 位 HEVC 对照。100 nit 映射和理想黑 2.4 显示模型 |
| [lake-pq.avif](lake-pq.avif) | 对照 AV1 主图及其 colr 与 pixi 属性 |
| [lake-ultra.jpg](lake-ultra.jpg) | JPEG 底图与 ISO 21496-1 增益图，观察辅助图、参数与 SDR 回退 |
| [measurements.json](measurements.json) | 首帧及视频流的 ffprobe 摘要、色彩字段位置、解码后灰阶、辅助图信息 |

同一中性灰合成场景，640 × 360。视频每秒 24 帧，共 48 帧。灰阶位于 y ≥ 328，检测在第一帧的 y = 344。视频用有损压缩。相比输入样本，压缩后某些像素可能略有变化。JPEG 由编码库生成底图及增益图，组合值为相对量，仅对比表达方法。模拟母版数据用于认识字段，没有在真实母版监视器上调色或认证。不要将本例的亮度参数复制给其他素材。

## 可选的源码实验

[make-lake.mjs](make-lake.mjs) 使用 Node.js 与带 libaom-av1、libx265、MJPEG 的 FFmpeg。请在可写的独立目录中运行，给临时数据留出约 120 MB。默认生成 AVIF 与三份视频，结果写入新建的 lake-run 目录。用含空格的绝对路径替代 ffmpeg 时需加引号。

```sh
node make-lake.mjs ffmpeg
```

若要同时重建增益图 JPEG，将脚本复制到一个空目录，在该目录中安装可选依赖，再执行以下命令。

```sh
npm install --no-save open-ultrahdr-wasm@0.2.0
node make-lake.mjs ffmpeg --jpeg
```

配套样本使用 Node.js 24、FFmpeg 7.1 与上述 WASM 包。不同版本可能改变文件大小、字节偏移或压缩结果。先复制脚本，仅修改 SDR 的映射拐点 0.55，保持色彩标签不动，重新导出后比较灰阶和文件头。实验台的内置表格对应原始样本，不会随着你的文件更新。

```sh
ffprobe -v error -select_streams v:0 -show_streams -show_frames -read_intervals "%+#1" -of json lake-pq.mp4
ffmpeg -v info -i lake-pq.mp4 -frames:v 1 -c:v copy -bsf:v trace_headers -f null -
```

## 资料与用途

- [ITU-R BT.2100-3 · PQ 与 HLG](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.2100-3-202502-I%21%21PDF-E.pdf)　对照 PQ、HLG 的定义与数字量化范围。
- [ITU-R BT.2408-8 · HDR 制作实践](https://www.itu.int/dms_pub/itu-r/opb/rep/R-REP-BT.2408-8-2024-PDF-E.pdf)　用参考白和示波器检查制作假设。
- [Apple WWDC24 · 自适应 HDR 图像](https://developer.apple.com/videos/play/wwdc2024/10177/)　跟看标准图片与自适应 HDR 的交付方式。
- [AOMedia · AVIF 规范](https://aomediacodec.github.io/av1-avif/v1.1.0.html)　从主图项目找到颜色属性与编码配置。
- [Android · Ultra HDR 图像格式](https://developer.android.com/media/platform/hdr-image-format)　辨认 JPEG 底图、增益图与辅助信息。
- [Android · 增益图还原公式](https://developer.android.com/reference/android/graphics/Gainmap)　推演不同显示余量下的线性重组。
- [ITU-T H.273 · 颜色编码编号](https://www.itu.int/rec/T-REC-H.273/en)　对照颜色三元组 9 / 16 / 9 与 9 / 18 / 9。
- [Apple · HDR 视频元数据](https://developer.apple.com/av-foundation/High-Dynamic-Range-Metadata-for-Apple-Devices.pdf)　比较容器、码流和母版亮度信息。
- [FFmpeg · ffprobe 手册](https://www.ffmpeg.org/ffprobe.html)　用 show_streams 和 show_frames 复核。
- [x265 · 母版与内容亮度字段](https://x265.readthedocs.io/en/latest/cli.html#cmdoption-master-display)　比对 master-display、max-cll 和首帧 SEI。
- [Android · HDR 视频配置](https://developer.android.com/media/camera/camera2/hdr-video-capture)　对照不同视频 HDR 配置。
- [YouTube · HDR 视频交付](https://support.google.com/youtube/answer/7126552?hl=zh-Hans)　检查视频交付时标签和元数据是否匹配。
- [Microsoft · HDR 显示管线](https://learn.microsoft.com/en-us/windows/win32/direct3darticles/high-dynamic-range)　拆分播放器、系统合成和显示映射的职责。
