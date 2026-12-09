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
1. 前往 [GitHub Releases 最新版本](https://github.com/GRERAT666708/chemistry-diagram/releases/latest) 下载附件 **`chem-diagram-standalone.html`**（约 216 KB，已将全部样式与脚本内联，零外部依赖）。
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

- **34 种标准化学仪器**：覆盖夹持加热支架、容器反应、漏斗分离、集气洗气干燥、计量滴定，以及启普发生器、水浴锅、电流计/电源、电极板、止水夹、气流箭头、气泡群等高频试卷部件，严格采用黑白印刷线稿规范（可选教学浅色主题、白底/透明底）。
- **11 套经典实验预设**：萃取与分液（`CCl₄`）、过滤、蒸发结晶、蒸馏、固固加热制气（排水集气）、固液常温制气+洗气收集、酸碱中和滴定、氨气/HCl 喷泉实验、铜锌原电池、水浴加热、防倒吸尾气吸收。
- **框选多选与智能吸附**：支持 `⬚ 框选`、`Shift+点选` 与 `全选` 整体拖动整套装置；拖动仪器靠近其他接口自动对齐吸附；铁架台支持直接拖动调节铁圈/铁夹高度；支持点击绘制圆角双线导气管。
- **A/B/C/D 选择题四联图拼版**：一键切换「四联图」模式分别编辑 A/B/C/D 四个子图，自动按 `2×2 田字格` 或 `1×4 横排` 汇总导出带规范角标的试卷对比图。
- **免公式编辑器化学式与有机结构式**：
  - 引线与编号标注内置 21 键快捷化学键盘（下标、离子电荷、结晶水合点 `·`、`↑`、`↓`、`⇌`、`△` 等）。
  - 专属「有机物结构式画板」：支持按 30° 角自由画键（智能避让已有键方向）、按边并环（苯环/环己烷/环戊烷）、节点移动、基团替换、`结构简式 / 键线式` 切换、`苯环内圆圈 / 交替双键` 切换，以及输入 `Ph-OH`、`CH3-CH(CH3)-COOH` 或完整反应式（`+`、`→`、`⇌`）一键生成。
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
