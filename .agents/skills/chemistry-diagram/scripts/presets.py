"""Classic Chinese high-school chemistry experiment presets."""

from __future__ import annotations

from typing import Any, Callable, Dict, List

from .scene import ChemistryScene


def preset_extraction_separatory(
    theme: str = "exam-bw",
    background: str = "white",
    lower_label: str = "CCl_4",
    upper_label: str = "",
    beaker_label: str = "",
    stopcock_open: bool = False,
) -> ChemistryScene:
    """萃取与分液装置（精确复刻示例图：铁架台 + 铁圈 + 分液漏斗 + 烧杯 + 贴壁下端 + 引线）."""
    sc = ChemistryScene(theme=theme, background=background, padding=16.0)

    # 1. Separatory funnel centered at (220, 120)
    sc.add_part(
        "funnel",
        "separatory_funnel",
        x=220,
        y=120,
        shape="pear",
        with_stopper=True,
        stopcock_open=stopcock_open,
        liquid_level=0.30,
        two_layers=True,
        interface_frac=0.60,
        stem_length=58.0,
    )

    # 2. Beaker placed so funnel stem touches inner right wall
    sc.add_part(
        "beaker",
        "beaker",
        align={"anchor": "inner_right_wall", "to": "funnel.stem_tip", "dx": 0.5, "dy": -18.0},
        width=82.0,
        height=94.0,
        spout="left",
        liquid_level=0.22,
    )

    # 3. Retort stand base aligned to beaker base; ring clamps funnel waist
    stand_y = sc.parts["beaker"].anchors["base_center"][1] + 11.0
    funnel_waist = sc.parts["funnel"].anchors["clamp_waist"]
    ring_y_local = funnel_waist[1] - stand_y
    # Position stand left of beaker so base spans smoothly under both rod and beaker
    rod_x_target = funnel_waist[0] - 96.0
    stand_base_w = 186.0
    rod_offset_from_center = -stand_base_w / 2.0 + 26.0
    stand_x = rod_x_target - rod_offset_from_center

    sc.add_part(
        "stand",
        "retort_stand",
        x=stand_x,
        y=stand_y,
        base_width=stand_base_w,
        rod_height=242.0,
        rod_side="left",
        attachments=[{"type": "ring", "y": ring_y_local, "reach": 96.0, "ring_width": 54.0}],
    )

    if lower_label:
        sc.add_callout(
            {"anchor": "funnel.lower_liquid_mid", "dx": 8.0, "dy": 0.0},
            lower_label,
            direction="right",
            length=40.0,
        )
    if upper_label:
        sc.add_callout(
            {"anchor": "funnel.upper_liquid_mid", "dx": 10.0, "dy": 0.0},
            upper_label,
            direction="right",
            length=44.0,
        )
    if beaker_label:
        sc.add_callout(
            {"anchor": "beaker.liquid_surface", "dx": -12.0, "dy": 6.0},
            beaker_label,
            direction="left",
            length=38.0,
        )
    return sc


def preset_filtration(
    theme: str = "exam-bw",
    background: str = "white",
    with_pouring_beaker: bool = False,
) -> ChemistryScene:
    """过滤装置（铁架台 + 铁圈 + 普通漏斗 + 玻璃棒引流 + 烧杯）."""
    sc = ChemistryScene(theme=theme, background=background, padding=16.0)

    sc.add_part("funnel", "funnel", x=220, y=135, cup_width=56, cup_height=44, stem_length=52, filter_paper=True)
    sc.add_part(
        "beaker",
        "beaker",
        align={"anchor": "inner_right_wall", "to": "funnel.stem_tip", "dx": 0.5, "dy": -16.0},
        width=82,
        height=90,
        spout="left",
        liquid_level=0.28,
    )
    stand_y = sc.parts["beaker"].anchors["base_center"][1] + 11.0
    waist = sc.parts["funnel"].anchors["clamp_waist"]
    stand_base_w = 180.0
    stand_x = (waist[0] - 92.0) - (-stand_base_w / 2.0 + 26.0)
    sc.add_part(
        "stand",
        "retort_stand",
        x=stand_x,
        y=stand_y,
        base_width=stand_base_w,
        rod_height=215,
        attachments=[{"type": "ring", "y": waist[1] - stand_y, "reach": 92.0, "ring_width": 44.0}],
    )
    # Glass rod resting inside funnel against 3-layer filter paper side
    rim_l = sc.parts["funnel"].anchors["rim_left"]
    sc.add_part("rod", "glass_rod", x=rim_l[0] + 6, y=rim_l[1] - 28, length=115, tilt_deg=-26.0)
    if with_pouring_beaker:
        sc.add_label({"anchor": "rod.top", "dx": -18, "dy": 0}, "待过滤液", anchor="end")
    return sc


def preset_evaporation(theme: str = "exam-bw", background: str = "white") -> ChemistryScene:
    """蒸发结晶装置（三脚架 + 蒸发皿 + 玻璃棒 + 酒精灯）."""
    sc = ChemistryScene(theme=theme, background=background, padding=16.0)
    sc.add_part("lamp", "alcohol_lamp", x=180, y=260, lit=True, scale=0.86)
    sc.add_part("tripod", "tripod", x=180, y=260, width=96, height=92)
    sc.add_part("dish", "evaporating_dish", align={"anchor": "base_center", "to": "tripod.top_center", "dy": 0.5}, width=78, height=28)
    sc.add_part("rod", "glass_rod", align={"anchor": "bottom", "to": "dish.interior", "dx": 4, "dy": 6}, length=96, tilt_deg=24.0)
    return sc


def preset_distillation(theme: str = "exam-bw", background: str = "white", with_labels: bool = True) -> ChemistryScene:
    """蒸馏装置（铁架台 + 酒精灯 + 石棉网 + 蒸馏烧瓶 + 温度计 + 冷凝管 + 锥形瓶）."""
    sc = ChemistryScene(theme=theme, background=background, padding=18.0)

    # Left heating stack
    sc.add_part("lamp", "alcohol_lamp", x=165, y=310, lit=True, scale=0.92)
    sc.add_part("gauze", "wire_gauze", x=165, y=224, width=76)
    sc.add_part("flask", "distillation_flask", align={"anchor": "base_center", "to": "gauze.top", "dy": -1.0}, bulb_r=36, neck_w=20, neck_h=56, liquid_level=0.42)

    # Stopper & thermometer (bulb aligned to sidearm_level!)
    sc.add_part("stopper", "rubber_stopper", align={"anchor": "bottom", "to": "flask.mouth", "dy": 6.0}, top_width=24, bot_width=18, height=14)
    sc.add_part("therm", "thermometer", align={"anchor": "bulb", "to": "flask.sidearm_level"}, length=122, mercury_frac=0.52)

    # Left retort stand holding flask neck & supporting gauze ring
    stand_l_y = 321.0
    neck_mid = sc.parts["flask"].anchors["neck_mid"]
    gauze_top = sc.parts["gauze"].anchors["center"]
    sc.add_part(
        "stand_l",
        "retort_stand",
        x=130,
        y=stand_l_y,
        base_width=145,
        rod_height=255,
        rod_side="left",
        attachments=[
            {"type": "ring", "y": gauze_top[1] - stand_l_y + 3.0, "reach": 82.0, "ring_width": 66.0},
            {"type": "clamp", "y": neck_mid[1] - stand_l_y, "reach": 82.0, "jaw_radius": 10.0},
        ],
    )

    # Condenser connected collinearly to sidearm_tip
    sc.add_part(
        "condenser",
        "condenser",
        align={"anchor": "inlet", "to": "flask.sidearm_tip", "dx": 7.5, "dy": 2.4},
        length=156,
        tilt_deg=18.0,
    )
    # Rubber joint stopper between sidearm and condenser
    sc.add_tube(
        ["flask.sidearm_tip", "condenser.inlet"],
        outer_width=5.4,
        inner_width=3.0,
        rubber_joint_at=[0],
    )

    # Second stand clamping condenser middle (rod positioned cleanly left of receiver flask)
    c_mid = sc.parts["condenser"].anchors["center"]
    stand_r_base = 116.0
    stand_r_reach = 52.0
    stand_r_rod_offset = stand_r_base / 2.0 - 26.0
    stand_r_x = c_mid[0] + stand_r_reach - stand_r_rod_offset
    sc.add_part(
        "stand_r",
        "retort_stand",
        x=stand_r_x,
        y=stand_l_y,
        base_width=stand_r_base,
        rod_height=230,
        rod_side="right",
        attachments=[{"type": "clamp", "y": c_mid[1] - stand_l_y, "reach": stand_r_reach, "jaw_radius": 6.0}],
    )

    # Receiving conical flask sitting on bench to the right of stand_r base
    out_pt = sc.parts["condenser"].anchors["outlet"]
    sc.add_part("receiver", "conical_flask", x=out_pt[0] + 32.0, y=stand_l_y, base_width=68, height=96, neck_width=22, neck_height=24, liquid_level=0.22)
    sc.add_tube(
        [
            "condenser.outlet",
            {"anchor": "condenser.outlet", "dx": 22.0, "dy": 8.0},
            {"anchor": "receiver.mouth", "dx": 0.0, "dy": 14.0},
        ],
        corner_radius=8.0,
        rubber_joint_at=[0],
    )

    if with_labels:
        sc.add_callout("condenser.water_in", "进水", direction="left", length=22, elbow_dy=8, font_size=12.5)
        sc.add_callout("condenser.water_out", "出水", direction="left", length=22, elbow_dy=-8, font_size=12.5)

    return sc


def preset_gas_solid_heat(
    theme: str = "exam-bw",
    background: str = "white",
    collection: str = "water",
) -> ChemistryScene:
    """固固加热制气装置（铁架台 + 管口略向下倾斜试管 + 酒精灯 + 排水/向上排空气收集）."""
    sc = ChemistryScene(theme=theme, background=background, padding=16.0)

    # Test tube tilted slightly downward from bottom (left-up) to mouth (right-down):
    # At tilt_deg=-78: local +y (bottom) goes left & slightly up, mouth (0,0) is right & slightly lower!
    # Wait: rotation clockwise +90 makes +y go left (-x); +80 makes +y go left-up! Let's verify:
    # cos(80)=0.17, sin(80)=0.98. For (0, +118): rx = -118*sin(80) = -116, ry = +118*cos(80) = +20 (DOWN!).
    # So tilt_deg = +100 makes ry = 118*cos(100) = -20.5 (UP!), rx = -116 (LEFT!). That puts bottom higher than mouth!
    sc.add_part("tube", "test_tube", x=260, y=155, width=22, height=118, tilt_deg=100.0, solid_bottom=True)

    # Clamp near 1/3 from mouth; keep rod cleanly to the left of the alcohol lamp
    clamp_pt = sc.parts["tube"].anchors["clamp_mid"]
    stand_y = 286.0
    stand_base_w = 186.0
    rod_x_target = clamp_pt[0] - 112.0
    rod_offset = -stand_base_w / 2.0 + 26.0
    sc.add_part(
        "stand",
        "retort_stand",
        x=rod_x_target - rod_offset,
        y=stand_y,
        base_width=stand_base_w,
        rod_height=195,
        rod_side="left",
        attachments=[{"type": "clamp", "y": clamp_pt[1] - stand_y, "reach": 112.0, "jaw_radius": 9.0}],
    )

    # Alcohol lamp heating solid near test tube bottom
    bot_pt = sc.parts["tube"].anchors["bottom"]
    sc.add_part("lamp", "alcohol_lamp", x=bot_pt[0] + 18.0, y=stand_y - 11.0, lit=True, scale=0.88)

    # Rubber stopper on mouth (same 100 deg tilt)
    sc.add_part("stopper", "rubber_stopper", align={"anchor": "bottom", "to": "tube.mouth", "dx": -6.0, "dy": -1.0}, top_width=24, bot_width=19, height=14, tilt_deg=100.0)
    mouth_out = sc.parts["stopper"].anchors["top"]

    if collection == "water":
        sc.add_part("trough", "water_trough", x=395, y=stand_y - 11.0, width=124, height=56, water_level=0.72)
        sc.add_part(
            "bottle",
            "gas_bottle",
            align={"anchor": "mouth", "to": "trough.inside_bottom", "dy": -8.0},
            width=52,
            height=88,
            inverted=True,
            with_glass_plate=False,
            liquid_level=0.62,
        )
        sc.add_tube(
            [
                mouth_out,
                (mouth_out[0] + 34.0, mouth_out[1] + 6.0),
                (355.0, stand_y - 20.0),
                {"anchor": "bottle.mouth", "dx": -2.0, "dy": -4.0},
            ],
            corner_radius=10.0,
        )
    else:
        sc.add_part("bottle", "gas_bottle", x=380, y=stand_y - 11.0, width=54, height=92, with_glass_plate=False)
        sc.add_tube(
            [
                mouth_out,
                (380.0, mouth_out[1] + 4.0),
                "bottle.inside_bottom",
            ],
            corner_radius=9.0,
        )

    return sc


def preset_gas_solid_liquid(
    theme: str = "exam-bw",
    background: str = "white",
    include_wash_bottle: bool = True,
) -> ChemistryScene:
    """固液常温制气（分液漏斗 + 锥形瓶 + 可选洗气瓶 + 向上排空气法集气瓶）."""
    sc = ChemistryScene(theme=theme, background=background, padding=16.0)
    base_y = 290.0

    sc.add_part("flask", "conical_flask", x=140, y=base_y, base_width=88, height=112, neck_width=26, neck_height=28, liquid_level=0.32)
    sc.add_part("stopper", "rubber_stopper", align={"anchor": "bottom", "to": "flask.mouth", "dy": 6.0}, top_width=30, bot_width=23, height=16)
    sc.add_part(
        "funnel",
        "separatory_funnel",
        align={"anchor": "stem_tip_center", "to": "stopper.bottom", "dx": -5.0, "dy": 8.0},
        shape="pear",
        liquid_level=0.45,
        two_layers=False,
        stem_length=32.0,
    )

    gen_out = (sc.parts["stopper"].anchors["top"][0] + 6.0, sc.parts["stopper"].anchors["top"][1])
    if include_wash_bottle:
        sc.add_part("wash", "wash_bottle", x=275, y=base_y, width=68, height=104, liquid_level=0.45)
        sc.add_part("bottle", "gas_bottle", x=390, y=base_y, width=54, height=92, with_glass_plate=False)
        sc.add_tube(
            [
                (gen_out[0], gen_out[1] + 10.0),
                (gen_out[0], gen_out[1] - 18.0),
                (sc.parts["wash"].anchors["inlet_top"][0], gen_out[1] - 18.0),
                "wash.inlet_top",
            ],
            corner_radius=8.0,
        )
        sc.add_tube(
            [
                "wash.outlet_top",
                (sc.parts["wash"].anchors["outlet_top"][0], gen_out[1] - 18.0),
                (390.0, gen_out[1] - 18.0),
                "bottle.inside_bottom",
            ],
            corner_radius=8.0,
        )
    else:
        sc.add_part("bottle", "gas_bottle", x=285, y=base_y, width=54, height=92, with_glass_plate=False)
        sc.add_tube(
            [
                (gen_out[0], gen_out[1] + 10.0),
                (gen_out[0], gen_out[1] - 18.0),
                (285.0, gen_out[1] - 18.0),
                "bottle.inside_bottom",
            ],
            corner_radius=8.0,
        )
    return sc


def preset_titration(
    theme: str = "exam-bw",
    background: str = "white",
    burette_kind: str = "acid",
) -> ChemistryScene:
    """酸碱中和滴定装置（铁架台 + 滴定管 + 锥形瓶）."""
    sc = ChemistryScene(theme=theme, background=background, padding=16.0)
    sc.add_part("burette", "burette", x=210, y=135, kind=burette_kind, height=168, liquid_level=0.65)
    sc.add_part(
        "flask",
        "conical_flask",
        align={"anchor": "mouth", "to": "burette.tip", "dy": -8.0},
        base_width=84,
        height=106,
        neck_width=24,
        neck_height=26,
        liquid_level=0.28,
    )
    stand_y = sc.parts["flask"].anchors["base_center"][1] + 11.0
    clamp_pt = sc.parts["burette"].anchors["clamp_mid"]
    stand_base_w = 175.0
    stand_x = (clamp_pt[0] - 88.0) - (-stand_base_w / 2.0 + 26.0)
    sc.add_part(
        "stand",
        "retort_stand",
        x=stand_x,
        y=stand_y,
        base_width=stand_base_w,
        rod_height=268,
        rod_side="left",
        attachments=[{"type": "clamp", "y": clamp_pt[1] - stand_y, "reach": 88.0, "jaw_radius": 5.5}],
    )
    return sc


PRESET_REGISTRY: Dict[str, Callable[..., ChemistryScene]] = {
    "extraction_separatory": preset_extraction_separatory,
    "filtration": preset_filtration,
    "evaporation": preset_evaporation,
    "distillation": preset_distillation,
    "gas_solid_heat": preset_gas_solid_heat,
    "gas_solid_liquid": preset_gas_solid_liquid,
    "titration": preset_titration,
}


def list_presets() -> List[str]:
    return sorted(PRESET_REGISTRY.keys())


def create_preset(name: str, **kwargs: Any) -> ChemistryScene:
    if name not in PRESET_REGISTRY:
        raise ValueError(f"Unknown preset '{name}'. Available: {list_presets()}")
    return PRESET_REGISTRY[name](**kwargs)
