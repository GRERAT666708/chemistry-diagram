---
name: chemistry-diagram
description: >-
  Generate Chinese middle/high school chemistry exam apparatus icons and assembled
  experimental setup diagrams as clean print-ready SVG and high-DPI PNG files.
  Use when the user asks to draw, recreate, or compose chemistry glassware icons,
  laboratory apparatus diagrams (e.g. separatory funnel extraction, filtration,
  distillation, gas generation/collection, titration), or exam figure legends.
---

# 化学试卷仪器与实验装置图生成 (`chemistry-diagram`)

本 Skill 提供基于零依赖 Python 参数化矢量引擎的化学实验制图能力，输出矢量 `.svg` 与高分辨率 `.png`（支持白底或透明底，直接适配 Word / WPS / PPT 试卷排版）。

## 执行工作流

### 1. 解析需求与制图模式
先确认用户需要哪一类输出：
- **单个独立仪器图标**（如：单独的梨形分液漏斗、烧杯、锥形瓶、酒精灯）→ 使用 `cli.py single`
- **经典实验装置预设**（萃取分液、过滤、蒸发、蒸馏、固固加热制气、固液常温制气+洗气、酸碱滴定）→ 使用 `cli.py preset`
- **自由组合或定制装置**（在经典装置基础上增减仪器、加 `①②/A/B` 序号、改试剂标注、连干燥管/洗气瓶等）→ 编写 JSON 场景配置并用 `cli.py build`，或直接调用 [scene.py](./scripts/scene.py) Python API。
- **上传原图复刻 / 重绘**：先观察原图中的仪器组合、铁夹/铁圈遮挡关系、液面分层、引线方向与化学式文字，再用 JSON 配置或 Python API 按锚点精准复刻。

可用命令先查看全部内置仪器与预设：
```bash
python3 .agents/skills/chemistry-diagram/scripts/cli.py list
```

### 2. 生成矢量 SVG 与高清 PNG
- **单个仪器**：
  ```bash
  python3 .agents/skills/chemistry-diagram/scripts/cli.py single \
    --type separatory_funnel --out out/funnel --bg white --scale 3
  ```
- **经典预设装置**：
  ```bash
  python3 .agents/skills/chemistry-diagram/scripts/cli.py preset \
    --name extraction_separatory --out out/extraction --bg white --scale 3
  ```
  可通过 `--params '{"lower_label":"CCl_4","upper_label":"水层"}'` 定制标注。
- **自定义 JSON 装配**：
  参考 [extraction_ccl4.json](./examples/extraction_ccl4.json)，通过 `align` 将任意仪器的锚点锁定到另一仪器的锚点上，避免手算绝对坐标产生错位：
  ```bash
  python3 .agents/skills/chemistry-diagram/scripts/cli.py build \
    --spec path/to/scene.json --out out/custom --bg white --scale 3
  ```

如需要新增库外特殊仪器，先阅读 [visual-style-guide.md](./references/visual-style-guide.md) 与 [apparatus-catalog.md](./references/apparatus-catalog.md)，遵循相同的线宽、液面虚线和图层顺序扩展组件，不要偏离试卷黑白印刷线稿规范。

### 3. 强制视觉检查（交付前必做）
每次生成 `.png` 后，**必须使用 `read_file` 打开生成的 `.png` 图片进行目视校验**，重点检查：
1. **前后景遮挡**：铁圈/铁夹是否正确遮挡在分液漏斗/烧瓶颈部前方？橡胶塞与导气管贯通处有无多余杂线？
2. **实验规范贴合度**：
   - 分液漏斗/普通漏斗下端是否紧贴烧杯内壁？
   - 长颈漏斗下端是否伸入液面以下（液封）？
   - 蒸馏装置温度计水银球是否与蒸馏烧瓶支管口相平？冷凝水是否下进上出？
   - 固固加热制气试管口是否略向下倾斜？
   - 洗气瓶导管是否“长进短出”？
3. **液面与标注**：液体短虚线是否贴合容器内壁？化学式上下标（如 `CCl₄`、`H₂SO₄`）及中文字符有无截断、重叠或超出画布？

若发现任何偏移、重叠或化学规范错误，立即调整 `align` 偏移量、`padding` 或锚点坐标重新导出并再次 `read_file` 复核，直至无误再向用户交付。
