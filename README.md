# ChemDiagram Studio — 化学试卷仪器与结构式图例编辑器

纯静态零依赖的中国初高中化学试卷图例绘制工具，提供**浏览器可视化拖拽编辑器**（支持桌面端与手机端）以及 **Antigravity Skill CLI**（参数化 Python SVG/PNG 生成引擎）。

- **在线使用地址（GitHub Pages）**：https://GRERAT666708.github.io/chemistry-diagram/
- **GitHub 仓库**：https://github.com/GRERAT666708/chemistry-diagram

## 核心特性

### 1. 网页可视化编辑器（`index.html`）
- **27 种标准化学仪器**：覆盖夹持加热支架、容器反应、漏斗分离、集气洗气干燥、计量滴定与辅助部件，严格采用黑白印刷线稿规范（可选教学浅色主题、白底/透明底）。
- **7 套经典实验预设**：萃取与分液（`CCl₄`）、过滤、蒸发结晶、蒸馏、固固加热制气（排水集气）、固液常温制气+洗气收集、酸碱中和滴定。
- **拖拽与智能吸附**：拖动仪器靠近其他接口自动对齐吸附；铁架台支持直接拖动调节铁圈/铁夹高度；支持点击绘制圆角双线导气管。
- **免公式编辑器化学式与有机结构式**：
  - 引线与编号标注内置 21 键快捷化学键盘（下标、离子电荷、结晶水合点 `·`、`↑`、`↓`、`⇌`、`△` 等）。
  - 专属「有机物结构式画板」：支持按 30° 角自由画键（单/双/叁键、苯环、环己烷、环戊烷）、基团替换、`结构简式 / 键线式` 切换，以及输入 `Ph-OH`、`CH3-CH(CH3)-COOH` 等文本一键解析生成二维结构。
- **手机端深度适配**：`<= 768px` 自动切换为全屏画布 + 底部操作栏 + 上拉抽屉，支持单指拖动、双指捏合缩放与长按高清图保存。
- **初次使用引导**：首次打开自动展示 4 步交互式聚光灯引导（顶部 `？引导` 可随时重看）。

### 2. Antigravity Skill（`.agents/skills/chemistry-diagram/`）
无需第三方 Python 依赖，支持通过命令行直接批量生成矢量 `.svg` 与高分辨率 `.png`：

```bash
python3 .agents/skills/chemistry-diagram/scripts/cli.py list
python3 .agents/skills/chemistry-diagram/scripts/cli.py build \
  --spec .agents/skills/chemistry-diagram/examples/extraction_ccl4.json \
  --out output/extraction_ccl4 --bg white --scale 3
```

## 目录结构

```text
├── index.html                  # 网页编辑器入口
├── styles.css                  # 桌面端与手机端响应式样式
├── js/                         # 前端引擎（仪器库、结构式画板、引导、导出）
├── .github/workflows/pages.yml # GitHub Pages 自动部署工作流
└── .agents/skills/chemistry-diagram/  # Antigravity Skill 与 Python 矢量引擎
```

## 本地运行

直接双击 `index.html`，或在项目根目录启动静态服务器：

```bash
python3 -m http.server 8765
```

浏览器访问 `http://127.0.0.1:8765/index.html`。
