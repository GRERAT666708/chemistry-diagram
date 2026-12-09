# 化学仪器组件与预设装置目录

## 一、单件仪器列表 (`apparatus_lib.py`)

### 1. 夹持与加热支架类
| `type` | 中文名 | 常用参数 | 主要锚点 (`anchors`) |
| :--- | :--- | :--- | :--- |
| `retort_stand` | 铁架台 | `base_width`, `rod_height`, `rod_side`, `attachments` (`[{"type":"ring"\|"clamp","y":...,"reach":...}]`) | `base_center`, `base_top`, `rod_top`, `attach_0`... |
| `alcohol_lamp` | 酒精灯 | `lit` (bool), `liquid_level`, `scale` | `base_center`, `wick_top`, `flame_top` |
| `tripod` | 三脚架 | `width`, `height` | `base_center`, `top_center` |
| `wire_gauze` | 石棉网/陶土网 | `width` | `center`, `top`, `bottom` |

### 2. 容器与反应类
| `type` | 中文名 | 常用参数 | 主要锚点 (`anchors`) |
| :--- | :--- | :--- | :--- |
| `beaker` | 烧杯 | `width`, `height`, `spout` (`"left"`\|`"right"`), `liquid_level`, `graduations` | `base_center`, `top_center`, `inner_right_wall`, `inner_left_wall`, `liquid_surface` |
| `test_tube` | 试管 | `width`, `height`, `tilt_deg`, `liquid_level`, `solid_bottom` | `mouth`, `clamp_mid`, `body_mid`, `bottom` |
| `conical_flask` | 锥形瓶 | `base_width`, `height`, `neck_width`, `neck_height`, `liquid_level` | `base_center`, `mouth`, `neck_mid`, `liquid_surface` |
| `round_flask` | 圆底烧瓶 | `bulb_r`, `neck_w`, `neck_h`, `liquid_level` | `base_center`, `mouth`, `neck_mid`, `bulb_center`, `liquid_surface` |
| `flat_flask` | 平底烧瓶 | `bulb_r`, `neck_w`, `neck_h`, `liquid_level` | `base_center`, `mouth`, `neck_mid`, `bulb_center`, `liquid_surface` |
| `distillation_flask` | 蒸馏烧瓶 | `bulb_r`, `neck_w`, `neck_h`, `sidearm_side`, `liquid_level` | `base_center`, `mouth`, `neck_mid`, `sidearm_level`, `sidearm_tip` |
| `evaporating_dish` | 蒸发皿 | `width`, `height`, `liquid_level` | `base_center`, `top_center`, `interior` |
| `crucible` | 坩埚 | `width`, `height`, `with_lid` | `base_center`, `top_center` |

### 3. 漏斗与分离类
| `type` | 中文名 | 常用参数 | 主要锚点 (`anchors`) |
| :--- | :--- | :--- | :--- |
| `separatory_funnel` | 分液漏斗 | `shape` (`"pear"`\|`"spherical"`), `with_stopper`, `stopcock_open`, `liquid_level`, `two_layers`, `interface_frac`, `stem_length` | `top`, `neck_top`, `clamp_waist`, `upper_liquid_mid`, `lower_liquid_mid`, `interface`, `stopcock`, `stem_tip`, `stem_tip_center` |
| `thistle_funnel` | 长颈漏斗 | `stem_length`, `liquid_in_stem` | `top`, `stem_mid`, `stem_tip` |
| `funnel` | 普通漏斗 | `cup_width`, `cup_height`, `stem_length`, `filter_paper` | `top_center`, `rim_left`, `rim_right`, `clamp_waist`, `stem_tip` |
| `condenser` | 冷凝管 | `length`, `tilt_deg`, `kind` (`"straight"`\|`"spherical"`) | `center`, `inlet`, `outlet`, `water_in`, `water_out` |

### 4. 集气、洗气与干燥类
| `type` | 中文名 | 常用参数 | 主要锚点 (`anchors`) |
| :--- | :--- | :--- | :--- |
| `gas_bottle` | 集气瓶 | `width`, `height`, `inverted`, `with_glass_plate`, `liquid_level` | `base_center`, `mouth`, `inside_bottom`, `inside_top` |
| `wash_bottle` | 洗气瓶 | `width`, `height`, `liquid_level`, `flow` (`"left_to_right"`\|`"right_to_left"`) | `base_center`, `inlet_top`, `outlet_top`, `liquid_surface` |
| `water_trough` | 水槽 | `width`, `height`, `water_level` | `base_center`, `water_surface`, `inside_bottom` |
| `drying_tube` | 球形干燥管 | `length`, `tilt_deg`, `filled` | `center`, `wide_inlet`, `narrow_outlet` |
| `u_tube` | U 形管 | `width`, `height`, `filled` | `base_center`, `left_mouth`, `right_mouth` |

### 5. 计量与滴定类
| `type` | 中文名 | 常用参数 | 主要锚点 (`anchors`) |
| :--- | :--- | :--- | :--- |
| `burette` | 滴定管 | `kind` (`"acid"`\|`"alkali"`), `height`, `liquid_level` | `top`, `clamp_mid`, `tip` |
| `graduated_cylinder` | 量筒 | `width`, `height`, `liquid_level` | `base_center`, `top`, `liquid_surface` |
| `dropper` | 胶头滴管 | `length` | `tip`, `top` |

### 6. 辅助部件
| `type` | 中文名 | 常用参数 | 主要锚点 (`anchors`) |
| :--- | :--- | :--- | :--- |
| `thermometer` | 温度计 | `length`, `mercury_frac` | `bulb`, `top` |
| `glass_rod` | 玻璃棒 | `length`, `tilt_deg` | `center`, `top`, `bottom` |
| `rubber_stopper` | 橡皮塞 | `top_width`, `bot_width`, `height`, `tilt_deg` | `bottom`, `top`, `center` |

---

## 二、经典装置预设 (`presets.py`)
- `extraction_separatory`: 萃取与分液装置（铁架台 + 铁圈 + 分液漏斗 + 烧杯 + 贴壁下端 + 引线）
- `filtration`: 过滤装置（铁架台 + 铁圈 + 普通漏斗 + 玻璃棒引流 + 烧杯）
- `evaporation`: 蒸发结晶装置（三脚架 + 蒸发皿 + 玻璃棒 + 酒精灯）
- `distillation`: 蒸馏装置（铁架台×2 + 酒精灯 + 石棉网 + 蒸馏烧瓶 + 温度计 + 冷凝管 + 锥形瓶）
- `gas_solid_heat`: 固固加热制气装置（`collection="water"` 排水法或 `"air"` 向上排空气法）
- `gas_solid_liquid`: 固液常温制气装置（`include_wash_bottle=True` 含洗气瓶长进短出 + 集气瓶）
- `titration`: 酸碱中和滴定装置（`burette_kind="acid"` 或 `"alkali"`）
