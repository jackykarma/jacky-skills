---
name: video-motion
description: 把分镜中的数据、原理或操作过程做成可编辑动画并渲染为镜头。提供支持正负值、横竖画幅的 Remotion 对比图。
---

# 动画与动态图表

先确定观众需要看懂的是变化过程、因果关系还是数值差距。前两类按实际机制画关键状态，运动符合对象结构、重力和遮挡关系，逐帧核对中间过程。数据比较共用刻度，单位、时间范围和来源在同一画面。

将 [chart](assets/chart/index.jsx) 所在目录复制到项目 `source/chart`，只在副本安装依赖。核实工具、字体和数据适用的使用条件。写 `data.json`，包含正整数 `width、height、fps、frames`，至少一秒，及非空 `title、unit、source、rows`。每行由短标签 `label` 和数值 `value` 组成。最多六行，更多就分镜，允许负数。`font` 可指定本机可用的中文字体。

在副本执行 `npm install`，用 `npm run still -- check.png --props=data.json --frame=帧号` 检查关键帧。用 `npm run render -- ../../assets/compare.mp4 --props=data.json` 导出。已有浏览器时可追加 `--browser-executable=绝对路径`。保留工程、数据和锁文件。

图表约在镜头六成处完成变化，后段留给观众比较。检查首尾、零基线、标签重叠、字号和平台遮挡。长标题、长数字或竖屏拥挤时，改副本的布局，别硬缩小文字。交给[剪辑](../video-editing/SKILL.md)时附帧数和要对齐的重音。
