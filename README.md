# ChemDiagram Studio — 化学试卷仪器与结构式图例编辑器

纯静态零依赖的中国初高中化学试卷图例绘制工具，提供**浏览器可视化拖拽编辑器**（支持桌面端与手机端）、**单文件离线版**以及 **Antigravity Skill CLI**（参数化 Python SVG/PNG 生成引擎）。

- **在线网页版（GitHub Pages）**：https://GRERAT666708.github.io/chemistry-diagram/
- **单文件离线版下载（GitHub Releases）**：[前往 Releases 下载 `chem-diagram-standalone.html`](https://github.com/GRERAT666708/chemistry-diagram/releases/latest)
- **GitHub 仓库**：https://github.com/GRERAT666708/chemistry-diagram

---

## 界面演示

| 桌面端三栏编辑器 | 有机物结构式画板（ChemDraw 式） | 手机端与 A/B/C/D 四联图拼版 |
| :---: | :---: | :---: |
| <img src="docs/images/demo-desktop.png" alt="桌面端编辑器界面" width="380" /> | <img src="docs/images/demo-molecule.png" alt="有机物结构式画板" width="380" /> | <img src="docs/images/demo-quad.png" alt="A/B/C/D 四联图拼版导出" width="210" /> |

## 试卷成品图例展示（黑白印刷矢量导出）

| 萃取与分液（`CCl₄`） | 蒸馏装置 | 固固加热制气（排水法） | 酸碱中和滴定 |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/output-extraction.png" alt="萃取与分液装置" width="210" /> | <img src="docs/images/output-distillation.png" alt="蒸馏装置" width="240" /> | <img src="docs/images/output-gas-heat.png" alt="固固加热制气装置" width="240" /> | <img src="docs/images/output-titration.png" alt="酸碱中和滴定装置" width="170" /> |

---

## 三种使用方式

### 方式一：单文件离线版（适合直接发微信/QQ 给同事）
1. 前往 [GitHub Releases 最新版本](https://github.com/GRERAT666708/chemistry-diagram/releases/latest) 下载附件 **`chem-diagram-standalone.html`**（约 436 KB，已将全部样式与脚本内联，零外部依赖）。
2. **电脑端**：下载后直接双击即可完全离线运行，支持导出矢量 `.svg`、3x 高清 `.png` 与 JSON 工程。
3. **手机端**：如果在微信内收到文件，请选择「用其他应用 / 系统默认浏览器打开」，生成图片后可长按高清大图保存到相册。

### 方式二：在线网页版 / 本地静态运行
- 直接访问在线页面：https://GRERAT666708.github.io/chemistry-diagram/
- 或克隆仓库后双击 `index.html` / 启动本地静态服务器：
  ```bash
  python3 -m http.server 8765
  ```
  浏览器访问 `http://127.0.0.1:8765/index.html`。

### 方式三：Antigravity Skill CLI（`.agents/skills/chemistry-diagram/`）
无需第三方 Python 依赖，支持通过命令行直接批量生成矢量 `.svg` 与高分辨率 `.png`：

```bash
python3 .agents/skills/chemistry-diagram/scripts/cli.py list
python3 .agents/skills/chemistry-diagram/scripts/cli.py build \
  --spec .agents/skills/chemistry-diagram/examples/extraction_ccl4.json \
  --out output/extraction_ccl4 --bg white --scale 3
```

---

## 核心特性

- **72 项化学仪器与物质结构组件**：
  - 完整覆盖传统实验仪器与高考综合新件：**直形/球形/蛇形冷凝管、梨形/球形分液漏斗、恒压滴液漏斗（支持斜插与水平液面）、三颈/双颈/鸡心烧瓶、索氏提取器、安全漏斗、干燥器、酒精喷灯、试剂瓶（广/细/滴瓶）、表面皿、研钵、移液管、U 形干燥管/量气管、硬质玻璃管/瓷舟、泥三角、磁力加热搅拌器、注射器、多孔隔板具支试管、燃烧匙、安全瓶、气球、容量瓶、电子/托盘天平、pH/压强传感器、U 形盐桥、双室离子交换膜电解槽、坩埚钳、药匙**等。
  - **高中《物质结构与性质》专项图库**：`s/p` 电子云概率点图与轮廓图、`sp/sp²/sp³` 杂化轨道、$\sigma/\pi$ 键重叠图、VSEPR 七大空间构型（含孤电子对瓣/键角弧线/多面体虚框）、原子结构示意图、核外电子排布图（轨道方框式）、以及 `sc/bcc/fcc/NaCl/CsCl/金刚石` 六大晶体晶胞。
- **22 套经典与高考专题预设**：涵盖萃取分液、过滤、蒸馏、中和滴定、喷泉实验、三颈烧瓶斜插回流制备、索氏提取器连续萃取、水蒸气蒸馏、盐桥双液原电池、双室膜电解池、量气管测体积、硬质玻璃管还原，以及 4 套物质结构与晶胞对照专题图。
- **框选多选与智能吸附**：支持 `⬚ 框选`、`Shift+点选` 与 `全选` 整体拖动整套装置；拖动仪器靠近其他接口自动对齐吸附；铁架台支持直接拖动调节铁圈/铁夹高度；支持点击绘制圆角双线导气管。
- **A/B/C/D 选择题四联图拼版**：一键切换「四联图」模式分别编辑 A/B/C/D 四个子图，自动按 `2×2 田字格` 或 `1×4 横排` 汇总导出带规范角标的试卷对比图。
- **物理合规有机结构式画板（ChemDraw 式）**：
  - 遵循标准价键与杂化几何（`C/Si=4, N/P=3, O/S=2, 卤素=1`，延键从 `CH₃` 自动降氢为 `CH₂`，`sp` 叁键 `180°` 共线、`sp²` `120°` 取向、苯环/稠环防超价），支持开关切换**「严格价键拦截」**与**「纠错出题模式（标红提示超价）」**。
  - 支持按边并环（苯环/环己烷/环戊烷）、节点移动、基团替换、`结构简式 / 键线式` 切换、`苯环内圆圈 / 交替双键` 切换，以及文本/反应式（`+`、`→`、`⇌`）一键生成。
- **手机端深度适配**：`<= 768px` 自动切换为全屏画布 + 底部操作栏 + 上拉抽屉，支持单指拖动、双指捏合缩放与长按高清图保存。
- **初次使用引导**：首次打开自动展示 4 步交互式聚光灯引导（顶部 `？引导` 可随时重看）。

---

## 目录结构

```text
├── index.html                  # 网页编辑器入口
├── styles.css                  # 桌面端与手机端响应式样式
├── js/                         # 前端引擎（仪器库、结构式画板、引导、导出）
├── build_standalone.py         # 单文件离线版打包脚本（输出 chem-diagram-standalone.html）
├── docs/images/                # README 演示图片
├── .github/workflows/
│   ├── pages.yml               # GitHub Pages 自动部署工作流
│   └── release.yml             # 推送 v* 标签自动构建发布单文件 Release
└── .agents/skills/chemistry-diagram/  # Antigravity Skill 与 Python 矢量引擎
```

## 二次开发与发版

- **本地重新打包单文件离线版**：
  ```bash
  python3 build_standalone.py
  ```
- **更新线上网页与发布新版本 Release**：
  ```bash
  git add .
  git commit -m "feat: 更新功能"
  git push origin main

  # 打版本标签并推送，GitHub Actions 会自动生成新 Release 并上传单文件附件
  git tag v1.0.1
  git push origin v1.0.1
  ```
