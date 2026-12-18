# 拼图台 · Collage Studio

[![License: MIT](https://img.shields.io/badge/License-MIT-2ea44f.svg)](LICENSE)
[![Vanilla JS](https://img.shields.io/badge/Vanilla%20JS-zero%20deps-f7df1e.svg)]()
[![Live Demo](https://img.shields.io/badge/demo-open%20in%20browser-ff5c00.svg)](https://jam20051017.github.io/collage-studio/)

> **EN:** An Illustrator-style collage layout editor: 6 auto-layout engines, canvas editing with snapping / layers / undo, export PNG / JPEG / PDF.

Illustrator 式的网页拼图 / 排版编辑器：上传多张图片，自动生成铺满且无缝隙的版式，也可以在画布上像矢量软件一样自由编辑，最后导出整图或 PDF。

纯静态、无依赖、无构建步骤，双击 HTML 即可离线使用（`file://` 可用）。

## 在线体验

👉 **https://jam20051017.github.io/collage-studio/**

上传几张图片，点「智能排版」即可看到自动生成的无缝版式。

## 功能

**自动排版**

- 6 种版式引擎：`mosaic`（递归二分）、`grid`（等高行均分）、`rows`（minimax 切分）、`masonry`（列高对齐）、`hero`（主图 + 辅图）、`scatter`（旋转叠压）
- 智能排版：逐个版式试排并打分（面积利用率 + 宽高比偏差），取最优；首批图片上传后自动触发
- 几何约束：保证铺满内框、无缝隙、不越界，`n = 1..20 × 6 版式` 回归通过

**画布编辑**

- 对象模型：图片 / 文字；视图缩放与平移
- 单选 / 框选、移动、八向缩放、旋转、`Alt` 裁切、翻转（flipX / flipY）、替换图片
- 智能参考线 + 20px 网格吸附
- 撤销 / 重做
- 图层：显隐、锁定、拖拽排序；对齐与分布
- 文字排版：词级断行（CJK 单字成词、拉丁按单词）

**导出**

- PNG / JPEG（1–3×，超 12000px 自动降倍）、单页 PDF
- 画布渲染与 DOM 显示一致性校验

## 目录结构

```
index.html     三栏界面：顶栏工具 / 左属性面板 / 画布 / 右图层面板
styles.css     样式（浅色面板 + Adobe 橙 #ff5c00）
layout.js      纯几何排版引擎（UMD，可在 Node 中单测）
app.js         对象模型、交互、渲染与导出
拼图台.html     单文件分发版（内联全部样式与脚本）
```

## 使用

双击 `拼图台.html`（或 `index.html`）用浏览器打开：

1. 拖拽 / 选择 / 粘贴上传图片
2. 左面板选择版式或点「智能排版」
3. 在画布上调整位置、裁切焦点、文字与图层
4. 右侧固定导出区选择倍率并导出 PNG / JPEG / PDF

## 备注

- `layout.js` 只负责几何计算，不依赖 DOM，可在 Node 中做单元测试（面积和 / 重叠 / 越界检查）。
- 自动排版只处理图片对象，文字保持原位。


---

## ⭐ 支持这个项目

如果它帮你省下了时间，欢迎点个 **Star**，也欢迎提 Issue 或 PR —— 这能让更多需要它的人看到。

- License: [MIT](./LICENSE)
