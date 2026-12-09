"""Parametric Chinese exam-style chemical apparatus library (6 core categories)."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from .svg_primitives import (
    LAYER_ORDER,
    el_circle,
    el_ellipse,
    el_line,
    el_path,
    el_polygon,
    el_rect,
    fmt,
    render_granules,
    render_liquid_region,
)
from .theme import DiagramTheme


@dataclass
class PlacedPart:
    part_type: str
    layers: Dict[str, List[str]]
    anchors: Dict[str, Tuple[float, float]]
    bbox: Tuple[float, float, float, float]  # xmin, ymin, xmax, ymax
    meta: Dict[str, Any] = field(default_factory=dict)


def _empty_layers() -> Dict[str, List[str]]:
    return {k: [] for k in LAYER_ORDER}


def _transform_point(px: float, py: float, x: float, y: float, rotate_deg: float) -> Tuple[float, float]:
    if abs(rotate_deg) > 1e-6:
        rad = math.radians(rotate_deg)
        c, s = math.cos(rad), math.sin(rad)
        rx = px * c - py * s
        ry = px * s + py * c
        return (x + rx, y + ry)
    return (x + px, y + py)


def _finalize_part(
    part_type: str,
    raw_layers: Dict[str, List[str]],
    raw_anchors: Dict[str, Tuple[float, float]],
    raw_bbox: Tuple[float, float, float, float],
    x: float,
    y: float,
    rotate_deg: float = 0.0,
    meta: Optional[Dict[str, Any]] = None,
) -> PlacedPart:
    t_str = f"translate({fmt(x)},{fmt(y)})"
    if abs(rotate_deg) > 1e-6:
        t_str += f" rotate({fmt(rotate_deg)})"

    layers = _empty_layers()
    for lname, elems in raw_layers.items():
        if elems:
            layers[lname].append(f'<g transform="{t_str}">' + "".join(elems) + "</g>")

    anchors = {k: _transform_point(ax, ay, x, y, rotate_deg) for k, (ax, ay) in raw_anchors.items()}

    xmin, ymin, xmax, ymax = raw_bbox
    corners = [
        _transform_point(xmin, ymin, x, y, rotate_deg),
        _transform_point(xmax, ymin, x, y, rotate_deg),
        _transform_point(xmin, ymax, x, y, rotate_deg),
        _transform_point(xmax, ymax, x, y, rotate_deg),
    ]
    wbbox = (
        min(c[0] for c in corners),
        min(c[1] for c in corners),
        max(c[0] for c in corners),
        max(c[1] for c in corners),
    )
    return PlacedPart(
        part_type=part_type,
        layers=layers,
        anchors=anchors,
        bbox=wbbox,
        meta=meta or {},
    )


# ---------------------------------------------------------------------------
# 1. 夹持与加热支架类 (Stands, Clamps, Heating Supports)
# ---------------------------------------------------------------------------

def build_retort_stand(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    base_width: float = 176.0,
    rod_height: float = 246.0,
    rod_side: str = "left",
    attachments: Optional[List[Dict[str, Any]]] = None,
) -> PlacedPart:
    """铁架台 (base_center at local (0, 0), upward is negative y)."""
    L = _empty_layers()
    sc = theme.stroke_color
    sm = theme.stroke_main
    st = theme.stroke_thin

    bw = base_width
    hb = bw / 2.0
    # Stepped cast-iron base matching exam print style
    base_h = 11.0
    foot_w = 18.0
    arch_h = 3.5
    base_d = (
        f"M {fmt(-hb)},{fmt(0)} "
        f"L {fmt(-hb + foot_w)},{fmt(0)} "
        f"L {fmt(-hb + foot_w + 2)},{fmt(-arch_h)} "
        f"L {fmt(hb - foot_w - 2)},{fmt(-arch_h)} "
        f"L {fmt(hb - foot_w)},{fmt(0)} "
        f"L {fmt(hb)},{fmt(0)} "
        f"L {fmt(hb - 3)},{fmt(-base_h)} "
        f"L {fmt(-hb + 3)},{fmt(-base_h)} Z"
    )
    L["stand_back"].append(el_path(base_d, sc, sm, fill=theme.stand_fill))
    # Inner stepped top line on base
    L["stand_back"].append(el_line(-hb + 7, -base_h + 3.5, hb - 7, -base_h + 3.5, sc, st))

    # Vertical rod
    rod_offset = (-hb + 26.0) if rod_side == "left" else (hb - 26.0)
    rod_w = 5.0
    rw2 = rod_w / 2.0
    rod_top = -rod_height
    rod_d = (
        f"M {fmt(rod_offset - rw2)},{fmt(-base_h)} "
        f"L {fmt(rod_offset - rw2)},{fmt(rod_top + 2)} "
        f"Q {fmt(rod_offset)},{fmt(rod_top - 1)} {fmt(rod_offset + rw2)},{fmt(rod_top + 2)} "
        f"L {fmt(rod_offset + rw2)},{fmt(-base_h)} Z"
    )
    L["stand_back"].append(el_path(rod_d, sc, sm, fill=theme.stand_metal_fill))
    # Collar on rod base
    L["stand_back"].append(el_rect(rod_offset - 5.5, -base_h - 4.0, 11.0, 4.0, sc, st, fill=theme.stand_metal_fill))

    dir_sign = 1.0 if rod_side == "left" else -1.0
    anchors: Dict[str, Tuple[float, float]] = {
        "base_center": (0.0, 0.0),
        "base_top": (0.0, -base_h),
        "rod_top": (rod_offset, rod_top),
        "rod_base": (rod_offset, -base_h),
    }

    max_reach = hb
    min_reach = -hb
    for idx, att in enumerate(attachments or []):
        atype = att.get("type", "ring")
        ay = float(att.get("y", -145.0))
        reach = float(att.get("reach", 104.0))
        arm_end = rod_offset + dir_sign * reach

        # Bosshead (十字螺母) on rod
        L["stand_front"].append(el_circle(rod_offset, ay, 6.2, sc, sm, fill=theme.stand_metal_fill))
        L["stand_front"].append(el_circle(rod_offset, ay, 2.4, sc, st, fill=theme.stand_metal_fill))
        # Tightening screw on outer side
        sx1 = rod_offset - dir_sign * 6.2
        sx2 = rod_offset - dir_sign * 13.0
        L["stand_front"].append(el_line(sx1, ay, sx2, ay, sc, sm))
        L["stand_front"].append(el_circle(sx2, ay, 2.0, sc, st, fill=theme.stand_metal_fill))

        if atype == "ring":
            # Iron ring side-view bar extending across glassware (front occlusion!)
            ring_w = float(att.get("ring_width", 52.0))
            bar_x1 = rod_offset + dir_sign * 6.0
            bar_x2 = rod_offset + dir_sign * 20.0
            bar_x3 = arm_end + dir_sign * (ring_w / 2.0 + 3.0)
            # Ensure left->right ordering for path
            xs = min(bar_x1, bar_x3)
            xe = max(bar_x1, bar_x3)
            # Tapered arm neck + thick ring band
            h_arm = 4.2
            h_ring = 4.8
            if dir_sign > 0:
                arm_d = (
                    f"M {fmt(bar_x1)},{fmt(ay - 2.6)} "
                    f"L {fmt(bar_x2)},{fmt(ay - h_arm)} "
                    f"L {fmt(bar_x3)},{fmt(ay - h_ring)} "
                    f"L {fmt(bar_x3)},{fmt(ay + h_ring)} "
                    f"L {fmt(bar_x2)},{fmt(ay + h_arm)} "
                    f"L {fmt(bar_x1)},{fmt(ay + 2.6)} Z"
                )
            else:
                arm_d = (
                    f"M {fmt(bar_x1)},{fmt(ay - 2.6)} "
                    f"L {fmt(bar_x2)},{fmt(ay - h_arm)} "
                    f"L {fmt(bar_x3)},{fmt(ay - h_ring)} "
                    f"L {fmt(bar_x3)},{fmt(ay + h_ring)} "
                    f"L {fmt(bar_x2)},{fmt(ay + h_arm)} "
                    f"L {fmt(bar_x1)},{fmt(ay + 2.6)} Z"
                )
            L["stand_front"].append(el_path(arm_d, sc, sm, fill=theme.occlusion_fill))
            # Subtle right-end ring thickness cap
            L["stand_front"].append(el_line(bar_x3 - dir_sign * 4.0, ay - h_ring, bar_x3 - dir_sign * 4.0, ay + h_ring, sc, st))
            anchors[f"attach_{idx}"] = (arm_end, ay)
            max_reach = max(max_reach, xe)
            min_reach = min(min_reach, xs)

        elif atype == "clamp":
            # Iron clamp (铁夹 / 蝴蝶夹) gripping test tube, flask neck, or burette
            jaw_r = float(att.get("jaw_radius", 8.0))
            bar_x1 = rod_offset + dir_sign * 6.0
            bar_x2 = arm_end - dir_sign * (jaw_r + 2.0)
            # Back jaw (behind glass)
            L["stand_back"].append(
                el_path(
                    f"M {fmt(bar_x2)},{fmt(ay - 3.0)} "
                    f"Q {fmt(arm_end)},{fmt(ay - jaw_r - 3)} {fmt(arm_end + dir_sign * (jaw_r + 2))},{fmt(ay - 2.5)}",
                    sc, sm, fill="none"
                )
            )
            # Arm rod + front jaw (in front of glass)
            arm_d = (
                f"M {fmt(bar_x1)},{fmt(ay - 2.4)} "
                f"L {fmt(bar_x2)},{fmt(ay - 2.4)} "
                f"L {fmt(bar_x2)},{fmt(ay + 2.4)} "
                f"L {fmt(bar_x1)},{fmt(ay + 2.4)} Z"
            )
            L["stand_front"].append(el_path(arm_d, sc, sm, fill=theme.occlusion_fill))
            # Front gripping band across neck
            front_d = (
                f"M {fmt(arm_end - dir_sign * (jaw_r + 2))},{fmt(ay - 3.2)} "
                f"L {fmt(arm_end + dir_sign * (jaw_r + 2))},{fmt(ay - 3.2)} "
                f"L {fmt(arm_end + dir_sign * (jaw_r + 2))},{fmt(ay + 3.2)} "
                f"L {fmt(arm_end - dir_sign * (jaw_r + 2))},{fmt(ay + 3.2)} Z"
            )
            L["stand_front"].append(el_path(front_d, sc, sm, fill=theme.occlusion_fill))
            anchors[f"attach_{idx}"] = (arm_end, ay)
            max_reach = max(max_reach, arm_end + jaw_r + 4)
            min_reach = min(min_reach, arm_end - jaw_r - 4)

    bbox = (min(min_reach, rod_offset - 15), rod_top - 4, max_reach, 2.0)
    return _finalize_part("retort_stand", L, anchors, bbox, x, y)


def build_alcohol_lamp(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    lit: bool = True,
    liquid_level: float = 0.55,
    scale: float = 1.0,
) -> PlacedPart:
    """酒精灯 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin

    w = 64.0 * scale
    h_body = 42.0 * scale
    neck_y = -h_body - 8.0 * scale
    hw = w / 2.0

    # Body contour
    body_d = (
        f"M {fmt(-hw * 0.72)},{fmt(0)} "
        f"L {fmt(hw * 0.72)},{fmt(0)} "
        f"Q {fmt(hw * 1.05)},{fmt(-h_body * 0.45)} {fmt(9 * scale)},{fmt(-h_body)} "
        f"L {fmt(9 * scale)},{fmt(neck_y)} "
        f"L {fmt(-9 * scale)},{fmt(neck_y)} "
        f"L {fmt(-9 * scale)},{fmt(-h_body)} "
        f"Q {fmt(-hw * 1.05)},{fmt(-h_body * 0.45)} {fmt(-hw * 0.72)},{fmt(0)} Z"
    )
    L["glass_body"].append(el_path(body_d, sc, sm, fill=theme.glass_fill))
    # Flat base rim
    L["glass_detail"].append(el_line(-hw * 0.72, -3 * scale, hw * 0.72, -3 * scale, sc, st))

    # Liquid inside
    def _lamp_w(yy: float) -> Tuple[float, float]:
        t = max(0.0, min(1.0, -yy / h_body))
        half = (hw * 0.72) * (1.0 - t * 0.55) + (hw * 0.25) * math.sin(t * math.pi)
        return (-half + 1.5, half - 1.5)

    y_liq_top = -h_body * max(0.2, min(0.75, liquid_level))
    L["liquid"].extend(render_liquid_region(_lamp_w, y_liq_top, -4.0 * scale, theme, tint=theme.liquid_tint_1))

    # Ceramic wick holder
    holder_y = neck_y - 5.0 * scale
    L["glass_detail"].append(el_rect(-11 * scale, neck_y - 2 * scale, 22 * scale, 4.5 * scale, sc, sm, fill=theme.occlusion_fill, rx=1.5))
    L["glass_detail"].append(el_rect(-4 * scale, holder_y - 4 * scale, 8 * scale, 7 * scale, sc, st, fill=theme.occlusion_fill))
    # Wick inside
    L["glass_detail"].append(el_line(0, neck_y + 2, 0, -4 * scale, sc, st, dasharray="3,3"))

    flame_top = holder_y - 4 * scale
    if lit:
        wick_tip = holder_y - 8 * scale
        L["glass_detail"].append(el_line(0, holder_y - 4 * scale, 0, wick_tip, sc, sm))
        # Outer flame + inner cone (classic print line art)
        outer_f = (
            f"M 0,{fmt(wick_tip + 2)} "
            f"C {fmt(-9 * scale)},{fmt(wick_tip - 5 * scale)} {fmt(-5 * scale)},{fmt(wick_tip - 18 * scale)} 0,{fmt(wick_tip - 25 * scale)} "
            f"C {fmt(5 * scale)},{fmt(wick_tip - 18 * scale)} {fmt(9 * scale)},{fmt(wick_tip - 5 * scale)} 0,{fmt(wick_tip + 2)} Z"
        )
        inner_f = (
            f"M 0,{fmt(wick_tip + 1)} "
            f"C {fmt(-4 * scale)},{fmt(wick_tip - 3 * scale)} {fmt(-2.5 * scale)},{fmt(wick_tip - 11 * scale)} 0,{fmt(wick_tip - 15 * scale)} "
            f"C {fmt(2.5 * scale)},{fmt(wick_tip - 11 * scale)} {fmt(4 * scale)},{fmt(wick_tip - 3 * scale)} 0,{fmt(wick_tip + 1)} Z"
        )
        L["glass_detail"].append(el_path(outer_f, sc, st, fill="none"))
        L["glass_detail"].append(el_path(inner_f, sc, 0.9, fill="none", dasharray="2,2"))
        flame_top = wick_tip - 25 * scale

    anchors = {
        "base_center": (0.0, 0.0),
        "wick_top": (0.0, holder_y - 6 * scale),
        "flame_top": (0.0, flame_top),
    }
    bbox = (-hw - 2, flame_top - 2, hw + 2, 2.0)
    return _finalize_part("alcohol_lamp", L, anchors, bbox, x, y)


def build_tripod(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 96.0,
    height: float = 82.0,
) -> PlacedPart:
    """三脚架 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = width / 2.0
    top_hw = width * 0.36
    # Top ring bar
    L["stand_front"].append(el_rect(-top_hw, -height, top_hw * 2, 5.0, sc, sm, fill=theme.stand_metal_fill))
    # Three legs (left, center-back, right)
    L["stand_back"].append(el_line(-top_hw + 5, -height + 5, -hw, 0, sc, 2.2))
    L["stand_back"].append(el_line(top_hw - 5, -height + 5, hw, 0, sc, 2.2))
    L["stand_back"].append(el_line(0, -height + 5, 0, -4, sc, 1.8))
    anchors = {
        "base_center": (0.0, 0.0),
        "top_center": (0.0, -height),
    }
    return _finalize_part("tripod", L, anchors, (-hw - 2, -height - 2, hw + 2, 2), x, y)


def build_wire_gauze(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 84.0,
) -> PlacedPart:
    """石棉网 / 陶土网 (center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = width / 2.0
    L["stand_front"].append(el_rect(-hw, -2.5, width, 5.0, sc, sm, fill=theme.occlusion_fill))
    # Central asbestos/ceramic pad highlight
    L["stand_front"].append(el_rect(-hw * 0.52, -3.2, width * 0.52, 6.4, sc, st, fill=theme.solid_fill))
    anchors = {"center": (0.0, 0.0), "top": (0.0, -3.2), "bottom": (0.0, 3.2)}
    return _finalize_part("wire_gauze", L, anchors, (-hw - 1, -4, hw + 1, 4), x, y)


# ---------------------------------------------------------------------------
# 2. 容器与反应类 (Beakers, Test Tubes, Flasks, Dishes)
# ---------------------------------------------------------------------------

def build_beaker(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 82.0,
    height: float = 96.0,
    spout: str = "left",
    liquid_level: float = 0.22,
    graduations: bool = False,
) -> PlacedPart:
    """烧杯 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = width / 2.0
    r = 7.0
    top_y = -height

    if spout == "left":
        d = (
            f"M {fmt(-hw - 5.5)},{fmt(top_y)} "
            f"Q {fmt(-hw)},{fmt(top_y + 2)} {fmt(-hw)},{fmt(top_y + 8)} "
            f"L {fmt(-hw)},{fmt(-r)} "
            f"Q {fmt(-hw)},0 {fmt(-hw + r)},0 "
            f"L {fmt(hw - r)},0 "
            f"Q {fmt(hw)},0 {fmt(hw)},{fmt(-r)} "
            f"L {fmt(hw)},{fmt(top_y + 6)} "
            f"Q {fmt(hw)},{fmt(top_y + 1)} {fmt(hw + 3.5)},{fmt(top_y)}"
        )
    else:
        d = (
            f"M {fmt(-hw - 3.5)},{fmt(top_y)} "
            f"Q {fmt(-hw)},{fmt(top_y + 1)} {fmt(-hw)},{fmt(top_y + 6)} "
            f"L {fmt(-hw)},{fmt(-r)} "
            f"Q {fmt(-hw)},0 {fmt(-hw + r)},0 "
            f"L {fmt(hw - r)},0 "
            f"Q {fmt(hw)},0 {fmt(hw)},{fmt(-r)} "
            f"L {fmt(hw)},{fmt(top_y + 8)} "
            f"Q {fmt(hw)},{fmt(top_y + 2)} {fmt(hw + 5.5)},{fmt(top_y)}"
        )

    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))

    if liquid_level > 0.02:
        y_liq = -height * min(0.9, liquid_level)

        def _bw(yy: float) -> Tuple[float, float]:
            if yy > -r:
                dy = yy + r
                inset_r = r - math.sqrt(max(0.0, r * r - dy * dy))
                return (-hw + inset_r + 1.0, hw - inset_r - 1.0)
            return (-hw + 1.0, hw - 1.0)

        L["liquid"].extend(render_liquid_region(_bw, y_liq, -1.5, theme, tint=theme.liquid_tint_1))
    else:
        y_liq = 0.0

    if graduations:
        for i in range(1, 4):
            gy = -height * (0.22 * i)
            L["glass_detail"].append(el_line(hw - 12, gy, hw - 4, gy, sc, 0.9))

    anchors = {
        "base_center": (0.0, 0.0),
        "top_center": (0.0, top_y),
        "inner_right_wall": (hw - 2.0, -height * 0.45),
        "inner_right_wall_low": (hw - 2.0, -height * 0.25),
        "inner_left_wall": (-hw + 2.0, -height * 0.45),
        "liquid_surface": (0.0, y_liq),
        "rim_left": (-hw, top_y),
        "rim_right": (hw, top_y),
    }
    return _finalize_part("beaker", L, anchors, (-hw - 7, top_y - 2, hw + 5, 2), x, y)


def build_test_tube(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 22.0,
    height: float = 118.0,
    tilt_deg: float = 0.0,
    liquid_level: float = 0.0,
    solid_bottom: bool = False,
) -> PlacedPart:
    """试管 (mouth_center at (0, 0), body extends downward +y; tilt_deg rotates clockwise)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = width / 2.0
    r = hw

    # Flared lip + straight body + hemispherical bottom
    d = (
        f"M {fmt(-hw - 2.5)},0 "
        f"Q {fmt(-hw)},{fmt(1.5)} {fmt(-hw)},{fmt(5)} "
        f"L {fmt(-hw)},{fmt(height - r)} "
        f"A {fmt(r)} {fmt(r)} 0 0 0 {fmt(hw)} {fmt(height - r)} "
        f"L {fmt(hw)},{fmt(5)} "
        f"Q {fmt(hw)},{fmt(1.5)} {fmt(hw + 2.5)},0"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))

    def _tw(yy: float) -> Tuple[float, float]:
        if yy > height - r:
            dy = yy - (height - r)
            dx = math.sqrt(max(0.0, r * r - dy * dy))
            return (-dx + 1.0, dx - 1.0)
        return (-hw + 1.0, hw - 1.0)

    if solid_bottom:
        L["liquid"].extend(render_granules(_tw, height - 24.0, height - 2.0, theme, inset=2.5, spacing=4.2))
    if liquid_level > 0.02:
        y_top = height * (1.0 - min(0.85, liquid_level))
        L["liquid"].extend(render_liquid_region(_tw, y_top, height - 1.5, theme, inset=2.2, tint=theme.liquid_tint_1))

    anchors = {
        "mouth": (0.0, 0.0),
        "clamp_mid": (0.0, height * 0.32),
        "body_mid": (0.0, height * 0.55),
        "bottom": (0.0, height),
    }
    return _finalize_part("test_tube", L, anchors, (-hw - 3, -2, hw + 3, height + 2), x, y, rotate_deg=tilt_deg)


def build_conical_flask(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    base_width: float = 88.0,
    height: float = 114.0,
    neck_width: float = 24.0,
    neck_height: float = 28.0,
    liquid_level: float = 0.32,
) -> PlacedPart:
    """锥形瓶 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hb = base_width / 2.0
    hn = neck_width / 2.0
    top_y = -height
    shoulder_y = top_y + neck_height
    r = 7.0

    d = (
        f"M {fmt(-hn - 2.8)},{fmt(top_y)} "
        f"Q {fmt(-hn)},{fmt(top_y + 1.5)} {fmt(-hn)},{fmt(top_y + 5)} "
        f"L {fmt(-hn)},{fmt(shoulder_y)} "
        f"L {fmt(-hb + 1)},{fmt(-r)} "
        f"Q {fmt(-hb)},0 {fmt(-hb + r)},0 "
        f"L {fmt(hb - r)},0 "
        f"Q {fmt(hb)},0 {fmt(hb - 1)},{fmt(-r)} "
        f"L {fmt(hn)},{fmt(shoulder_y)} "
        f"L {fmt(hn)},{fmt(top_y + 5)} "
        f"Q {fmt(hn)},{fmt(top_y + 1.5)} {fmt(hn + 2.8)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))

    def _cw(yy: float) -> Tuple[float, float]:
        if yy <= shoulder_y:
            return (-hn + 1.0, hn - 1.0)
        t = (yy - shoulder_y) / max(1.0, (-r - shoulder_y))
        t = max(0.0, min(1.0, t))
        half = hn + (hb - 1 - hn) * t
        if yy > -r:
            half -= (yy + r) * 0.4
        return (-half + 1.2, half - 1.2)

    y_liq = -height * min(0.68, liquid_level) if liquid_level > 0.02 else 0.0
    if liquid_level > 0.02:
        L["liquid"].extend(render_liquid_region(_cw, y_liq, -1.5, theme, tint=theme.liquid_tint_1))

    anchors = {
        "base_center": (0.0, 0.0),
        "mouth": (0.0, top_y),
        "neck_mid": (0.0, top_y + neck_height * 0.5),
        "liquid_surface": (0.0, y_liq),
    }
    return _finalize_part("conical_flask", L, anchors, (-hb - 2, top_y - 2, hb + 2, 2), x, y)


def _build_spherical_flask(
    part_type: str,
    x: float,
    y: float,
    theme: DiagramTheme,
    bulb_r: float = 40.0,
    neck_w: float = 22.0,
    neck_h: float = 42.0,
    flat_bottom: bool = False,
    sidearm: bool = False,
    sidearm_side: str = "right",
    liquid_level: float = 0.35,
) -> PlacedPart:
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hn = neck_w / 2.0
    cy = -bulb_r
    sy = cy - math.sqrt(max(1.0, bulb_r * bulb_r - hn * hn))
    top_y = sy - neck_h

    if flat_bottom:
        flat_half = bulb_r * 0.48
        by = -bulb_r + math.sqrt(bulb_r * bulb_r - flat_half * flat_half)
        # Shift so bottom touches y=0
        dy_shift = -by
        cy += dy_shift
        sy += dy_shift
        top_y += dy_shift
        bulb_d = (
            f"M {fmt(-hn)},{fmt(sy)} "
            f"A {fmt(bulb_r)} {fmt(bulb_r)} 0 1 0 {fmt(-flat_half)},0 "
            f"L {fmt(flat_half)},0 "
            f"A {fmt(bulb_r)} {fmt(bulb_r)} 0 1 0 {fmt(hn)},{fmt(sy)}"
        )
    else:
        bulb_d = (
            f"M {fmt(-hn)},{fmt(sy)} "
            f"A {fmt(bulb_r)} {fmt(bulb_r)} 0 1 0 {fmt(hn)},{fmt(sy)}"
        )

    neck_d = (
        f"M {fmt(-hn - 2.6)},{fmt(top_y)} "
        f"Q {fmt(-hn)},{fmt(top_y + 1.5)} {fmt(-hn)},{fmt(top_y + 5)} "
        f"L {fmt(-hn)},{fmt(sy)} "
        f"M {fmt(hn)},{fmt(sy)} "
        f"L {fmt(hn)},{fmt(top_y + 5)} "
        f"Q {fmt(hn)},{fmt(top_y + 1.5)} {fmt(hn + 2.6)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(bulb_d, sc, sm, fill=theme.glass_fill))
    L["glass_body"].append(el_path(neck_d, sc, sm, fill=theme.glass_fill))

    sa_tip = (hn, top_y + neck_h * 0.48)
    sa_y = top_y + neck_h * 0.45
    if sidearm:
        sdir = 1.0 if sidearm_side == "right" else -1.0
        arm_len = 38.0
        arm_dy = 16.0  # downward slant (15-25 deg)
        sx0 = sdir * hn
        ex = sx0 + sdir * arm_len
        ey = sa_y + arm_dy
        # Open hole on neck wall + parallel slanted sidearm tube
        perp_dx = -sdir * 0.35 * 3.0
        perp_dy = 3.0
        # Cover small gap on neck line
        L["glass_body"].append(el_line(sx0, sa_y - 2.5, sx0, sa_y + 3.5, theme.occlusion_fill, 2.4))
        L["glass_body"].append(el_line(sx0, sa_y - 2.6, ex, ey - 2.6, sc, sm))
        L["glass_body"].append(el_line(sx0, sa_y + 2.8, ex - sdir * 2.0, ey + 2.8, sc, sm))
        sa_tip = (ex - sdir * 1.0, ey)

    def _sw(yy: float) -> Tuple[float, float]:
        if yy < sy:
            return (-hn + 1.0, hn - 1.0)
        dy = yy - cy
        dx = math.sqrt(max(0.0, bulb_r * bulb_r - dy * dy))
        return (-dx + 1.2, dx - 1.2)

    y_liq = -bulb_r * 2 * min(0.7, liquid_level) if liquid_level > 0.02 else 0.0
    if liquid_level > 0.02:
        L["liquid"].extend(render_liquid_region(_sw, y_liq, -1.8, theme, tint=theme.liquid_tint_1))

    anchors = {
        "base_center": (0.0, 0.0),
        "mouth": (0.0, top_y),
        "neck_mid": (0.0, (top_y + sy) / 2.0),
        "bulb_center": (0.0, cy),
        "liquid_surface": (0.0, y_liq),
    }
    if sidearm:
        anchors["sidearm_level"] = (0.0, sa_y)
        anchors["sidearm_tip"] = sa_tip
        xmax = max(bulb_r + 2, abs(sa_tip[0]) + 4)
    else:
        xmax = bulb_r + 2

    return _finalize_part(part_type, L, anchors, (-bulb_r - 2, top_y - 2, xmax, 2), x, y)


def build_round_flask(x: float = 0.0, y: float = 0.0, theme: DiagramTheme = DiagramTheme("exam-bw"), **kwargs) -> PlacedPart:
    """圆底烧瓶 (base_center at (0, 0))."""
    return _build_spherical_flask("round_flask", x, y, theme, flat_bottom=False, sidearm=False, **kwargs)


def build_flat_flask(x: float = 0.0, y: float = 0.0, theme: DiagramTheme = DiagramTheme("exam-bw"), **kwargs) -> PlacedPart:
    """平底烧瓶 (base_center at (0, 0))."""
    return _build_spherical_flask("flat_flask", x, y, theme, flat_bottom=True, sidearm=False, **kwargs)


def build_distillation_flask(x: float = 0.0, y: float = 0.0, theme: DiagramTheme = DiagramTheme("exam-bw"), **kwargs) -> PlacedPart:
    """蒸馏烧瓶 (base_center at (0, 0), 带支管锚点)."""
    kwargs.setdefault("neck_h", 54.0)
    return _build_spherical_flask("distillation_flask", x, y, theme, flat_bottom=False, sidearm=True, **kwargs)


def build_evaporating_dish(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 78.0,
    height: float = 28.0,
    liquid_level: float = 0.45,
) -> PlacedPart:
    """蒸发皿 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    hw = width / 2.0
    d = (
        f"M {fmt(-hw - 3)},{fmt(-height)} "
        f"Q {fmt(-hw + 4)},{fmt(-height + 2)} {fmt(-hw * 0.88)},{fmt(-height * 0.45)} "
        f"Q {fmt(-hw * 0.5)},0 0,0 "
        f"Q {fmt(hw * 0.5)},0 {fmt(hw * 0.88)},{fmt(-height * 0.45)} "
        f"Q {fmt(hw - 4)},{fmt(-height + 2)} {fmt(hw + 3)},{fmt(-height)}"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))
    if liquid_level > 0.05:
        y_liq = -height * min(0.75, liquid_level)

        def _dw(yy: float) -> Tuple[float, float]:
            t = max(0.0, min(1.0, -yy / height))
            half = hw * 0.85 * math.sqrt(t)
            return (-half + 1.5, half - 1.5)

        L["liquid"].extend(render_liquid_region(_dw, y_liq, -2.0, theme, tint=theme.liquid_tint_1))
    anchors = {"base_center": (0.0, 0.0), "top_center": (0.0, -height), "interior": (0.0, -height * 0.4)}
    return _finalize_part("evaporating_dish", L, anchors, (-hw - 4, -height - 2, hw + 4, 2), x, y)


def build_crucible(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 46.0,
    height: float = 42.0,
    with_lid: bool = False,
) -> PlacedPart:
    """坩埚 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = width / 2.0
    bhw = hw * 0.52
    d = (
        f"M {fmt(-hw - 2)},{fmt(-height)} "
        f"L {fmt(-bhw)},0 L {fmt(bhw)},0 L {fmt(hw + 2)},{fmt(-height)} Z"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.stand_fill))
    top_y = -height
    if with_lid:
        lid_d = (
            f"M {fmt(-hw - 4)},{fmt(-height - 1)} "
            f"Q 0,{fmt(-height - 10)} {fmt(hw + 4)},{fmt(-height - 1)} Z"
        )
        L["glass_detail"].append(el_path(lid_d, sc, sm, fill=theme.occlusion_fill))
        L["glass_detail"].append(el_circle(0, -height - 9, 3.0, sc, st, fill=theme.occlusion_fill))
        top_y = -height - 12
    anchors = {"base_center": (0.0, 0.0), "top_center": (0.0, top_y)}
    return _finalize_part("crucible", L, anchors, (-hw - 5, top_y - 2, hw + 5, 2), x, y)


# ---------------------------------------------------------------------------
# 3. 漏斗与分离类 (Separatory, Thistle, Ordinary Funnel, Condenser)
# ---------------------------------------------------------------------------

def build_separatory_funnel(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    shape: str = "pear",
    with_stopper: bool = True,
    stopcock_open: bool = False,
    liquid_level: float = 0.36,
    two_layers: bool = True,
    interface_frac: float = 0.62,
    stem_length: float = 54.0,
) -> PlacedPart:
    """分液漏斗 (origin (0, 0) at clamp_waist; faithful to reference exam image)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin

    # Local coordinates relative to clamp_waist = (0, 0):
    # Neck top = -62, Shoulder widest = -24, Waist = 0, Cone bottom = +54, Stopcock = +62, Stem tip = +62 + stem_length
    neck_top = -62.0
    neck_bot = -48.0
    neck_hw = 6.5
    max_hw = 30.0
    cone_bot = 54.0
    stem_hw = 3.2

    # Body profile function (piecewise smooth pear or sphere)
    def _body_hw(yy: float) -> float:
        if yy <= neck_bot:
            return neck_hw
        if shape == "spherical":
            cy = -14.0
            r = 28.0
            dy = yy - cy
            if abs(dy) < r:
                return max(stem_hw, math.sqrt(r * r - dy * dy))
            return stem_hw
        # Pear shape matching reference photo: rounded top bulb curving into straight cone
        if yy <= -18.0:
            # Smooth shoulder from (-48, 6.5) -> (-18, 30)
            t = (yy - neck_bot) / 30.0
            return neck_hw + (max_hw - neck_hw) * math.sin(t * math.pi * 0.5)
        elif yy <= 0.0:
            # Gentle upper-cone transition (-18, 30) -> (0, 26.5)
            t = (yy + 18.0) / 18.0
            return max_hw - 3.5 * (t ** 1.4)
        elif yy <= cone_bot:
            t = yy / cone_bot
            return 26.5 * (1.0 - t) + stem_hw * t
        return stem_hw

    # Build smooth SVG path by sampling left/right contour
    ys = [-48.0, -40.0, -30.0, -18.0, -8.0, 0.0, 18.0, 36.0, cone_bot]
    left_pts = [(-_body_hw(yy), yy) for yy in ys]
    right_pts = [(_body_hw(yy), yy) for yy in reversed(ys)]

    body_d = (
        f"M {fmt(-neck_hw - 2.2)},{fmt(neck_top)} "
        f"Q {fmt(-neck_hw)},{fmt(neck_top + 1.5)} {fmt(-neck_hw)},{fmt(neck_top + 4)} "
        f"L {fmt(-neck_hw)},{fmt(neck_bot)} "
    )
    # Left curve
    body_d += f"C {fmt(-18)},{fmt(-42)} {fmt(-max_hw)},{fmt(-34)} {fmt(-max_hw)},{fmt(-18)} "
    body_d += f"C {fmt(-max_hw)},{fmt(-8)} {fmt(-27.5)},{fmt(-3)} {fmt(-26.5)},0 "
    body_d += f"L {fmt(-stem_hw)},{fmt(cone_bot)} "
    # Stopcock stem continuation
    stopcock_y = cone_bot + 10.0
    stem_end = stopcock_y + stem_length
    body_d += f"L {fmt(-stem_hw)},{fmt(stem_end - 4)} "
    # Beveled stem tip
    body_d += f"L {fmt(stem_hw)},{fmt(stem_end)} "
    body_d += f"L {fmt(stem_hw)},{fmt(cone_bot)} "
    body_d += f"L {fmt(26.5)},0 "
    body_d += f"C {fmt(27.5)},{fmt(-3)} {fmt(max_hw)},{fmt(-8)} {fmt(max_hw)},{fmt(-18)} "
    body_d += f"C {fmt(max_hw)},{fmt(-34)} {fmt(18)},{fmt(-42)} {fmt(neck_hw)},{fmt(neck_bot)} "
    body_d += (
        f"L {fmt(neck_hw)},{fmt(neck_top + 4)} "
        f"Q {fmt(neck_hw)},{fmt(neck_top + 1.5)} {fmt(neck_hw + 2.2)},{fmt(neck_top)}"
    )
    L["glass_body"].append(el_path(body_d, sc, sm, fill=theme.glass_fill))

    # Stopper at top
    top_y = neck_top
    if with_stopper:
        # Rim collar + flat-top neck + round glass knob
        stopper_d = (
            f"M {fmt(-neck_hw - 1.5)},{fmt(neck_top)} "
            f"L {fmt(-neck_hw - 2.5)},{fmt(neck_top - 4.5)} "
            f"L {fmt(-3.2)},{fmt(neck_top - 5.5)} "
            f"L {fmt(-3.0)},{fmt(neck_top - 8.5)} "
            f"A 4.2 4.2 0 1 1 {fmt(3.0)},{fmt(neck_top - 8.5)} "
            f"L {fmt(3.2)},{fmt(neck_top - 5.5)} "
            f"L {fmt(neck_hw + 2.5)},{fmt(neck_top - 4.5)} "
            f"L {fmt(neck_hw + 1.5)},{fmt(neck_top)} Z"
        )
        L["glass_detail"].append(el_path(stopper_d, sc, sm, fill=theme.stopper_fill))
        top_y = neck_top - 16.0

    # Liquid layers inside funnel body (from neck_bot to cone_bot - 4)
    y_liq_start = neck_bot + (cone_bot - neck_bot) * max(0.15, min(0.85, liquid_level))
    y_liq_end = cone_bot - 4.0

    def _fw(yy: float) -> Tuple[float, float]:
        hw = _body_hw(yy)
        return (-hw + 1.2, hw - 1.2)

    if liquid_level < 0.92:
        if two_layers:
            y_mid = neck_bot + (cone_bot - neck_bot) * max(liquid_level + 0.12, min(0.82, interface_frac))
            L["liquid"].extend(
                render_liquid_region(_fw, y_liq_start, y_mid, theme, row_step=4.8, inset=2.4, draw_top_surface=True, draw_bottom_surface=True, tint=theme.liquid_tint_1)
            )
            L["liquid"].extend(
                render_liquid_region(_fw, y_mid, y_liq_end, theme, row_step=4.8, inset=2.4, draw_top_surface=False, draw_bottom_surface=False, tint=theme.liquid_tint_2)
            )
            lower_mid_y = (y_mid + y_liq_end) * 0.48
        else:
            L["liquid"].extend(
                render_liquid_region(_fw, y_liq_start, y_liq_end, theme, row_step=4.8, inset=2.4, draw_top_surface=True, tint=theme.liquid_tint_1)
            )
            y_mid = y_liq_start
            lower_mid_y = (y_liq_start + y_liq_end) * 0.5
    else:
        y_mid = y_liq_start
        lower_mid_y = 20.0

    # Stopcock assembly (活塞) at stopcock_y
    L["glass_detail"].append(
        el_rect(-5.0, stopcock_y - 5.5, 10.0, 11.0, sc, sm, fill=theme.occlusion_fill, rx=1.2)
    )
    if stopcock_open:
        # Vertical handle aligned with flow
        L["glass_detail"].append(el_rect(-2.0, stopcock_y - 10.0, 4.0, 20.0, sc, st, fill=theme.occlusion_fill, rx=1.0))
    else:
        # Closed horizontal plug + left wing knob (matching reference)
        L["glass_detail"].append(el_rect(-14.5, stopcock_y - 2.2, 24.0, 4.4, sc, st, fill=theme.occlusion_fill))
        L["glass_detail"].append(el_ellipse(-15.5, stopcock_y, 2.8, 5.2, sc, sm, fill=theme.occlusion_fill))
        L["glass_detail"].append(el_rect(8.5, stopcock_y - 1.6, 3.0, 3.2, sc, st, fill=sc))

    anchors = {
        "top": (0.0, top_y),
        "neck_top": (0.0, neck_top),
        "clamp_waist": (0.0, 0.0),
        "upper_liquid_mid": (0.0, (y_liq_start + y_mid) * 0.5),
        "lower_liquid_mid": (0.0, lower_mid_y),
        "interface": (0.0, y_mid),
        "stopcock": (0.0, stopcock_y),
        "stem_tip": (stem_hw, stem_end),
        "stem_tip_center": (0.0, stem_end - 2.0),
    }
    bbox = (-max_hw - 2, top_y - 2, max_hw + 2, stem_end + 2)
    return _finalize_part("separatory_funnel", L, anchors, bbox, x, y)


def build_thistle_funnel(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    stem_length: float = 135.0,
    liquid_in_stem: bool = True,
) -> PlacedPart:
    """长颈漏斗 (origin (0, 0) at funnel cup top)."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    cup_hw = 21.0
    cup_h = 30.0
    stem_hw = 2.8
    end_y = cup_h + stem_length

    d = (
        f"M {fmt(-cup_hw)},0 "
        f"Q {fmt(-cup_hw + 3)},{fmt(cup_h * 0.72)} {fmt(-stem_hw)},{fmt(cup_h)} "
        f"L {fmt(-stem_hw)},{fmt(end_y)} "
        f"L {fmt(stem_hw)},{fmt(end_y)} "
        f"L {fmt(stem_hw)},{fmt(cup_h)} "
        f"Q {fmt(cup_hw - 3)},{fmt(cup_h * 0.72)} {fmt(cup_hw)},0 Z"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))
    if liquid_in_stem:
        L["liquid"].append(el_line(0, end_y - 25, 0, end_y - 2, sc, 1.0, dasharray="3,3"))
    anchors = {
        "top": (0.0, 0.0),
        "stem_mid": (0.0, cup_h + stem_length * 0.35),
        "stem_tip": (0.0, end_y),
    }
    return _finalize_part("thistle_funnel", L, anchors, (-cup_hw - 2, -2, cup_hw + 2, end_y + 2), x, y)


def build_funnel(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    cup_width: float = 54.0,
    cup_height: float = 42.0,
    stem_length: float = 52.0,
    filter_paper: bool = True,
) -> PlacedPart:
    """普通漏斗 (origin (0, 0) at cone waist/center y=cup_height*0.55)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = cup_width / 2.0
    stem_hw = 3.0
    top_y = -cup_height * 0.55
    cone_bot = cup_height * 0.45
    stem_end = cone_bot + stem_length

    d = (
        f"M {fmt(-hw)},{fmt(top_y)} "
        f"L {fmt(-stem_hw)},{fmt(cone_bot)} "
        f"L {fmt(-stem_hw)},{fmt(stem_end - 4)} "
        f"L {fmt(stem_hw)},{fmt(stem_end)} "
        f"L {fmt(stem_hw)},{fmt(cone_bot)} "
        f"L {fmt(hw)},{fmt(top_y)} Z"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))
    if filter_paper:
        # Filter paper edge slightly below funnel rim (操作规范：滤纸边缘低于漏斗边缘)
        L["glass_detail"].append(el_line(-hw + 3.5, top_y + 3.5, hw - 3.5, top_y + 3.5, sc, st))
        L["glass_detail"].append(el_line(-hw + 3.5, top_y + 3.5, -stem_hw + 1, cone_bot - 4, sc, 0.9, dasharray="3,2"))
        # Liquid inside filter
        L["liquid"].extend(
            render_liquid_region(
                lambda yy: (
                    -(hw - 4) * (1.0 - (yy - top_y) / cup_height) - 1,
                    (hw - 4) * (1.0 - (yy - top_y) / cup_height) + 1,
                ),
                top_y + 11.0,
                cone_bot - 5.0,
                theme,
                row_step=4.5,
                inset=2.0,
                tint=theme.liquid_tint_1,
            )
        )
    anchors = {
        "top_center": (0.0, top_y),
        "rim_left": (-hw, top_y),
        "rim_right": (hw, top_y),
        "clamp_waist": (0.0, 0.0),
        "stem_tip": (stem_hw, stem_end),
    }
    return _finalize_part("funnel", L, anchors, (-hw - 2, top_y - 2, hw + 2, stem_end + 2), x, y)


def build_condenser(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    length: float = 165.0,
    tilt_deg: float = 18.0,
    kind: str = "straight",
) -> PlacedPart:
    """冷凝管 (origin (0, 0) at center; horizontal before tilt_deg, left=inlet, right=outlet)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hl = length / 2.0
    jacket_hl = length * 0.34
    jr = 12.0
    ir = 3.2

    # Inner vapor tube
    L["glass_body"].append(el_line(-hl, -ir, hl, -ir, sc, sm))
    L["glass_body"].append(el_line(-hl, ir, hl, ir, sc, sm))

    # Outer cooling jacket
    if kind == "spherical":
        # Bulbous Liebig/Allihn style
        pts = []
        n_bulbs = 4
        seg = (jacket_hl * 2) / n_bulbs
        d_top = f"M {fmt(-jacket_hl)},{fmt(-ir)} L {fmt(-jacket_hl)},{fmt(-jr)} "
        d_bot = f"M {fmt(-jacket_hl)},{fmt(ir)} L {fmt(-jacket_hl)},{fmt(jr)} "
        for i in range(n_bulbs):
            x0 = -jacket_hl + i * seg
            xm = x0 + seg * 0.5
            x1 = x0 + seg
            d_top += f"Q {fmt(xm)},{fmt(-jr - 4)} {fmt(x1)},{fmt(-jr)} "
            d_bot += f"Q {fmt(xm)},{fmt(jr + 4)} {fmt(x1)},{fmt(jr)} "
        d_top += f"L {fmt(jacket_hl)},{fmt(-ir)}"
        d_bot += f"L {fmt(jacket_hl)},{fmt(ir)}"
        L["glass_body"].append(el_path(d_top, sc, sm, fill=theme.glass_fill))
        L["glass_body"].append(el_path(d_bot, sc, sm, fill=theme.glass_fill))
    else:
        jacket_d = (
            f"M {fmt(-jacket_hl)},{fmt(-ir)} L {fmt(-jacket_hl)},{fmt(-jr)} "
            f"L {fmt(jacket_hl)},{fmt(-jr)} L {fmt(jacket_hl)},{fmt(-ir)} "
            f"M {fmt(-jacket_hl)},{fmt(ir)} L {fmt(-jacket_hl)},{fmt(jr)} "
            f"L {fmt(jacket_hl)},{fmt(jr)} L {fmt(jacket_hl)},{fmt(ir)}"
        )
        L["glass_body"].append(el_path(jacket_d, sc, sm, fill=theme.glass_fill))

    # Cooling water ports: lower-right inlet, upper-left outlet (下进上出规范)
    in_x = jacket_hl - 16.0
    out_x = -jacket_hl + 16.0
    L["glass_detail"].append(el_line(in_x - 2.5, jr, in_x - 2.5, jr + 14.0, sc, sm))
    L["glass_detail"].append(el_line(in_x + 2.5, jr, in_x + 2.5, jr + 14.0, sc, sm))
    L["glass_detail"].append(el_line(out_x - 2.5, -jr, out_x - 2.5, -jr - 14.0, sc, sm))
    L["glass_detail"].append(el_line(out_x + 2.5, -jr, out_x + 2.5, -jr - 14.0, sc, sm))

    anchors = {
        "center": (0.0, 0.0),
        "inlet": (-hl, 0.0),
        "outlet": (hl, 0.0),
        "water_in": (in_x, jr + 14.0),
        "water_out": (out_x, -jr - 14.0),
    }
    return _finalize_part("condenser", L, anchors, (-hl - 2, -jr - 16, hl + 2, jr + 16), x, y, rotate_deg=tilt_deg)


# ---------------------------------------------------------------------------
# 4. 集气、洗气与干燥类 (Gas Bottle, Wash Bottle, Trough, Drying Tube, U-Tube)
# ---------------------------------------------------------------------------

def build_gas_bottle(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 54.0,
    height: float = 92.0,
    inverted: bool = False,
    with_glass_plate: bool = True,
    liquid_level: float = 0.0,
) -> PlacedPart:
    """集气瓶 (base_center at (0, 0) when upright; rotated 180 if inverted=True)."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    hw = width / 2.0
    nhw = width * 0.28
    top_y = -height
    shoulder_y = top_y + 18.0
    r = 6.0

    d = (
        f"M {fmt(-nhw - 3.0)},{fmt(top_y)} "
        f"L {fmt(-nhw)},{fmt(top_y + 4)} "
        f"L {fmt(-nhw)},{fmt(shoulder_y - 6)} "
        f"Q {fmt(-hw)},{fmt(shoulder_y)} {fmt(-hw)},{fmt(shoulder_y + 10)} "
        f"L {fmt(-hw)},{fmt(-r)} "
        f"Q {fmt(-hw)},0 {fmt(-hw + r)},0 "
        f"L {fmt(hw - r)},0 "
        f"Q {fmt(hw)},0 {fmt(hw)},{fmt(-r)} "
        f"L {fmt(hw)},{fmt(shoulder_y + 10)} "
        f"Q {fmt(hw)},{fmt(shoulder_y)} {fmt(nhw)},{fmt(shoulder_y - 6)} "
        f"L {fmt(nhw)},{fmt(top_y + 4)} "
        f"L {fmt(nhw + 3.0)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))

    if with_glass_plate:
        L["glass_detail"].append(el_line(-nhw - 8, top_y - 1.5, nhw + 8, top_y - 1.5, sc, sm))

    if liquid_level > 0.02:
        if inverted:
            # When inverted (e.g. water displacement), water sits near the mouth (top_y .. y_liq)
            # and collected gas occupies the upper dome (which in local coords is near y=0).
            y_liq = top_y + height * min(0.75, liquid_level)
            L["liquid"].extend(
                render_liquid_region(
                    lambda yy: (-nhw + 1.0, nhw - 1.0) if yy < shoulder_y else (-hw + 1.2, hw - 1.2),
                    top_y + 2.0,
                    y_liq,
                    theme,
                    draw_top_surface=False,
                    draw_bottom_surface=True,
                    tint=theme.liquid_tint_1,
                )
            )
        else:
            y_liq = -height * min(0.7, liquid_level)
            L["liquid"].extend(
                render_liquid_region(lambda yy: (-hw + 1.2, hw - 1.2), y_liq, -1.5, theme, tint=theme.liquid_tint_1)
            )

    anchors = {
        "base_center": (0.0, 0.0),
        "mouth": (0.0, top_y),
        "inside_bottom": (0.0, -8.0),
        "inside_top": (0.0, top_y + 18.0),
    }
    rot = 180.0 if inverted else 0.0
    return _finalize_part("gas_bottle", L, anchors, (-hw - 4, top_y - 4, hw + 4, 2), x, y, rotate_deg=rot)


def build_wash_bottle(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 68.0,
    height: float = 104.0,
    liquid_level: float = 0.45,
    flow: str = "left_to_right",
) -> PlacedPart:
    """洗气瓶 / 广口瓶配双孔长短导管 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    hw = width / 2.0
    nhw = width * 0.28
    top_y = -height
    shoulder_y = top_y + 20.0
    r = 7.0

    d = (
        f"M {fmt(-nhw - 2.5)},{fmt(top_y)} "
        f"L {fmt(-nhw)},{fmt(top_y + 4)} "
        f"L {fmt(-nhw)},{fmt(shoulder_y - 6)} "
        f"Q {fmt(-hw)},{fmt(shoulder_y)} {fmt(-hw)},{fmt(shoulder_y + 10)} "
        f"L {fmt(-hw)},{fmt(-r)} "
        f"Q {fmt(-hw)},0 {fmt(-hw + r)},0 "
        f"L {fmt(hw - r)},0 "
        f"Q {fmt(hw)},0 {fmt(hw)},{fmt(-r)} "
        f"L {fmt(hw)},{fmt(shoulder_y + 10)} "
        f"Q {fmt(hw)},{fmt(shoulder_y)} {fmt(nhw)},{fmt(shoulder_y - 6)} "
        f"L {fmt(nhw)},{fmt(top_y + 4)} "
        f"L {fmt(nhw + 2.5)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))

    # Rubber stopper inside mouth
    stopper_top = top_y - 7.0
    stopper_bot = top_y + 9.0
    L["connectors"].append(
        el_polygon(
            [(-nhw - 1.5, stopper_top), (nhw + 1.5, stopper_top), (nhw - 1.0, stopper_bot), (-nhw + 1.0, stopper_bot)],
            sc, sm, fill=theme.rubber_fill,
        )
    )

    # Long & short tubes (长进短出)
    tx_l, tx_r = -6.5, 6.5
    long_y = -10.0
    short_y = shoulder_y + 4.0
    if flow == "left_to_right":
        in_x, out_x = tx_l, tx_r
    else:
        in_x, out_x = tx_r, tx_l

    tube_top = stopper_top - 14.0
    for tx, ty in [(in_x, long_y), (out_x, short_y)]:
        L["connectors"].append(el_rect(tx - 2.2, tube_top, 4.4, ty - tube_top, sc, 1.3, fill=theme.occlusion_fill))

    y_liq = -height * min(0.65, liquid_level)
    if liquid_level > 0.02:
        L["liquid"].extend(
            render_liquid_region(lambda yy: (-hw + 1.2, hw - 1.2), y_liq, -1.5, theme, tint=theme.liquid_tint_1)
        )

    anchors = {
        "base_center": (0.0, 0.0),
        "inlet_top": (in_x, tube_top),
        "outlet_top": (out_x, tube_top),
        "liquid_surface": (0.0, y_liq),
    }
    return _finalize_part("wash_bottle", L, anchors, (-hw - 2, tube_top - 2, hw + 2, 2), x, y)


def build_water_trough(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 128.0,
    height: float = 58.0,
    water_level: float = 0.72,
) -> PlacedPart:
    """水槽 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    hw = width / 2.0
    top_y = -height
    d = f"M {fmt(-hw)},{fmt(top_y)} L {fmt(-hw)},0 L {fmt(hw)},0 L {fmt(hw)},{fmt(top_y)}"
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))
    y_water = -height * water_level
    L["liquid"].extend(
        render_liquid_region(lambda yy: (-hw + 1.2, hw - 1.2), y_water, -1.5, theme, row_step=6.0, tint=theme.liquid_tint_1)
    )
    anchors = {
        "base_center": (0.0, 0.0),
        "water_surface": (0.0, y_water),
        "inside_bottom": (0.0, -3.0),
    }
    return _finalize_part("water_trough", L, anchors, (-hw - 2, top_y - 2, hw + 2, 2), x, y)


def build_drying_tube(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    length: float = 110.0,
    tilt_deg: float = 0.0,
    filled: bool = True,
) -> PlacedPart:
    """球形干燥管 (origin (0, 0) at center; big mouth left, thin tip right)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hl = length / 2.0
    # Left mouth -> wide bulb -> tapered tip right
    d = (
        f"M {fmt(-hl)},{fmt(-9.0)} "
        f"L {fmt(-hl + 22)},{fmt(-9.0)} "
        f"C {fmt(-hl + 34)},{fmt(-22)}, {fmt(6)},{fmt(-22)}, {fmt(22)},{fmt(-4.5)} "
        f"L {fmt(hl)},{fmt(-3.0)} "
        f"M {fmt(-hl)},{fmt(9.0)} "
        f"L {fmt(-hl + 22)},{fmt(9.0)} "
        f"C {fmt(-hl + 34)},{fmt(22)}, {fmt(6)},{fmt(22)}, {fmt(22)},{fmt(4.5)} "
        f"L {fmt(hl)},{fmt(3.0)}"
    )
    L["glass_body"].append(el_path(d, sc, sm, fill=theme.glass_fill))
    L["glass_detail"].append(el_line(-hl, -10.5, -hl, 10.5, sc, sm))
    if filled:
        # Cotton plugs + desiccant granules inside bulb
        L["liquid"].extend(
            render_granules(lambda yy: (-hl + 26.0, 14.0), -13.0, 13.0, theme, inset=2.0, spacing=6.0)
        )
    anchors = {"center": (0.0, 0.0), "wide_inlet": (-hl, 0.0), "narrow_outlet": (hl, 0.0)}
    return _finalize_part("drying_tube", L, anchors, (-hl - 2, -22, hl + 2, 22), x, y, rotate_deg=tilt_deg)


def build_u_tube(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 64.0,
    height: float = 86.0,
    filled: bool = True,
) -> PlacedPart:
    """U 形管 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    r_out = width / 2.0
    tube_w = 13.0
    r_in = r_out - tube_w
    top_y = -height
    bend_cy = -r_out

    outer_d = (
        f"M {fmt(-r_out)},{fmt(top_y)} L {fmt(-r_out)},{fmt(bend_cy)} "
        f"A {fmt(r_out)} {fmt(r_out)} 0 0 0 {fmt(r_out)},{fmt(bend_cy)} "
        f"L {fmt(r_out)},{fmt(top_y)}"
    )
    inner_d = (
        f"M {fmt(-r_in)},{fmt(top_y)} L {fmt(-r_in)},{fmt(bend_cy)} "
        f"A {fmt(r_in)} {fmt(r_in)} 0 0 0 {fmt(r_in)},{fmt(bend_cy)} "
        f"L {fmt(r_in)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(outer_d, sc, sm, fill=theme.glass_fill))
    L["glass_body"].append(el_path(inner_d, sc, sm, fill=theme.glass_fill))
    # Flared lips
    L["glass_detail"].append(el_line(-r_out - 2, top_y, -r_in + 2, top_y, sc, sm))
    L["glass_detail"].append(el_line(r_in - 2, top_y, r_out + 2, top_y, sc, sm))

    if filled:
        for side_x in [-(r_out + r_in) * 0.5, (r_out + r_in) * 0.5]:
            L["liquid"].extend(
                render_granules(lambda yy, sx=side_x: (sx - 4.5, sx + 4.5), top_y + 18, bend_cy, theme, inset=1.0, spacing=4.5)
            )
    anchors = {
        "base_center": (0.0, 0.0),
        "left_mouth": (-(r_out + r_in) * 0.5, top_y),
        "right_mouth": ((r_out + r_in) * 0.5, top_y),
    }
    return _finalize_part("u_tube", L, anchors, (-r_out - 3, top_y - 2, r_out + 3, 2), x, y)


# ---------------------------------------------------------------------------
# 5. 计量与滴定类 (Burette, Graduated Cylinder, Dropper)
# ---------------------------------------------------------------------------

def build_burette(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    kind: str = "acid",
    height: float = 165.0,
    liquid_level: float = 0.65,
) -> PlacedPart:
    """滴定管 (acid=酸式带玻璃旋塞, alkali=碱式带乳胶管玻璃珠; origin (0,0) at clamp_mid)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = 4.2
    top_y = -height * 0.5
    bot_body = height * 0.34
    tip_end = height * 0.5

    # Main graduated barrel
    d = (
        f"M {fmt(-hw - 2)},{fmt(top_y)} L {fmt(-hw)},{fmt(top_y + 4)} "
        f"L {fmt(-hw)},{fmt(bot_body)} "
        f"M {fmt(hw)},{fmt(bot_body)} L {fmt(hw)},{fmt(top_y + 4)} L {fmt(hw + 2)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(d, sc, sm))

    # Graduations
    for i in range(1, 13):
        gy = top_y + 14.0 + i * ((bot_body - top_y - 22.0) / 13.0)
        tick_w = 4.2 if i % 5 == 0 else 2.4
        L["glass_detail"].append(el_line(-hw, gy, -hw + tick_w, gy, sc, 0.85))

    # Liquid inside barrel (clean meniscus + sparse dashes so graduations stay legible)
    y_liq = bot_body - (bot_body - top_y - 12.0) * min(0.9, liquid_level)
    L["liquid"].extend(
        render_liquid_region(lambda yy: (-hw + 0.8, hw - 0.8), y_liq, bot_body - 2, theme, row_step=7.5, inset=2.2)
    )

    if kind == "acid":
        # Glass stopcock
        sy = bot_body + 8.0
        L["glass_body"].append(el_line(-hw, bot_body, -2.2, tip_end - 8, sc, sm))
        L["glass_body"].append(el_line(hw, bot_body, 2.2, tip_end - 8, sc, sm))
        L["glass_body"].append(el_line(-2.2, tip_end - 8, -0.9, tip_end, sc, sm))
        L["glass_body"].append(el_line(2.2, tip_end - 8, 0.9, tip_end, sc, sm))
        L["glass_detail"].append(el_rect(-4.5, sy - 4.5, 9.0, 9.0, sc, sm, fill=theme.occlusion_fill))
        L["glass_detail"].append(el_rect(-12.0, sy - 1.8, 20.0, 3.6, sc, st, fill=theme.occlusion_fill))
        L["glass_detail"].append(el_ellipse(-12.5, sy, 2.2, 4.2, sc, sm, fill=theme.occlusion_fill))
    else:
        # Alkali burette: latex tubing + glass bead + tapered glass tip
        sy = bot_body + 9.0
        L["connectors"].append(el_rect(-4.6, bot_body, 9.2, 18.0, sc, sm, fill=theme.rubber_fill))
        L["glass_detail"].append(el_circle(0.0, sy, 3.3, sc, st, fill=theme.occlusion_fill))
        L["glass_body"].append(el_line(-2.6, bot_body + 18.0, -0.9, tip_end, sc, sm))
        L["glass_body"].append(el_line(2.6, bot_body + 18.0, 0.9, tip_end, sc, sm))

    anchors = {
        "top": (0.0, top_y),
        "clamp_mid": (0.0, 0.0),
        "tip": (0.0, tip_end),
    }
    return _finalize_part("burette", L, anchors, (-16, top_y - 2, 12, tip_end + 2), x, y)


def build_graduated_cylinder(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    width: float = 24.0,
    height: float = 128.0,
    liquid_level: float = 0.45,
) -> PlacedPart:
    """量筒 (base_center at (0, 0))."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    hw = width / 2.0
    top_y = -height
    # Hexagonal foot
    L["glass_body"].append(el_polygon([(-hw - 7, 0), (hw + 7, 0), (hw + 4, -6), (-hw - 4, -6)], sc, sm, fill=theme.stand_fill))
    # Cylinder body with spout left
    d = (
        f"M {fmt(-hw - 4)},{fmt(top_y)} "
        f"Q {fmt(-hw)},{fmt(top_y + 2)} {fmt(-hw)},{fmt(top_y + 6)} "
        f"L {fmt(-hw)},-6 L {fmt(hw)},-6 L {fmt(hw)},{fmt(top_y + 5)} "
        f"Q {fmt(hw)},{fmt(top_y + 1)} {fmt(hw + 2)},{fmt(top_y)}"
    )
    L["glass_body"].append(el_path(d, sc, sm))
    for i in range(1, 11):
        gy = -14.0 - i * ((height - 26.0) / 10.0)
        tw = 6.0 if i % 5 == 0 else 3.2
        L["glass_detail"].append(el_line(-hw, gy, -hw + tw, gy, sc, 0.85))

    y_liq = -height * min(0.82, liquid_level)
    if liquid_level > 0.02:
        L["liquid"].extend(render_liquid_region(lambda yy: (-hw + 1.0, hw - 1.0), y_liq, -7.0, theme, tint=theme.liquid_tint_1))
    anchors = {"base_center": (0.0, 0.0), "top": (0.0, top_y), "liquid_surface": (0.0, y_liq)}
    return _finalize_part("graduated_cylinder", L, anchors, (-hw - 8, top_y - 2, hw + 8, 2), x, y)


def build_dropper(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    length: float = 84.0,
) -> PlacedPart:
    """胶头滴管 (origin (0, 0) at tip)."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    # Rubber bulb at top (-length .. -length+26)
    bulb_top = -length
    bulb_bot = -length + 26.0
    bulb_d = (
        f"M -4.2,{fmt(bulb_bot)} L -4.8,{fmt(bulb_bot - 14)} "
        f"C -5.2,{fmt(bulb_top)} 5.2,{fmt(bulb_top)} 4.8,{fmt(bulb_bot - 14)} "
        f"L 4.2,{fmt(bulb_bot)} Z"
    )
    L["connectors"].append(el_path(bulb_d, sc, sm, fill=theme.rubber_fill))
    # Glass tube tapering to fine tip
    tube_d = (
        f"M -3.5,{fmt(bulb_bot)} L -3.2,{fmt(-16)} L -0.9,0 L 0.9,0 L 3.2,{fmt(-16)} L 3.5,{fmt(bulb_bot)}"
    )
    L["glass_body"].append(el_path(tube_d, sc, sm, fill=theme.glass_fill))
    anchors = {"tip": (0.0, 0.0), "top": (0.0, bulb_top)}
    return _finalize_part("dropper", L, anchors, (-6, bulb_top - 2, 6, 2), x, y)


# ---------------------------------------------------------------------------
# 6. 辅助部件 (Thermometer, Glass Rod, Rubber Stopper)
# ---------------------------------------------------------------------------

def build_thermometer(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    length: float = 135.0,
    mercury_frac: float = 0.45,
) -> PlacedPart:
    """温度计 (origin (0, 0) at bulb_center — aligns directly to distillation flask sidearm!)."""
    L = _empty_layers()
    sc, sm, st = theme.stroke_color, theme.stroke_main, theme.stroke_thin
    top_y = -length
    # Outer glass stem
    L["glass_body"].append(el_rect(-2.4, top_y, 4.8, length - 3.0, sc, 1.2, fill=theme.occlusion_fill, rx=2.2))
    # Mercury bulb
    L["glass_detail"].append(el_circle(0.0, 0.0, 4.2, sc, 1.3, fill=sc))
    # Mercury column
    col_top = top_y + (length - 10.0) * (1.0 - mercury_frac)
    L["glass_detail"].append(el_line(0.0, -3.0, 0.0, col_top, sc, 1.5))
    # Scale ticks
    for i in range(1, 9):
        ty = top_y + 12.0 + i * ((length - 28.0) / 9.0)
        L["glass_detail"].append(el_line(-2.4, ty, 0.5, ty, sc, 0.7))
    anchors = {"bulb": (0.0, 0.0), "top": (0.0, top_y)}
    return _finalize_part("thermometer", L, anchors, (-5, top_y - 2, 5, 5), x, y)


def build_glass_rod(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    length: float = 128.0,
    tilt_deg: float = -28.0,
) -> PlacedPart:
    """玻璃棒 (origin (0, 0) at midpoint; default angled for filtration pouring)."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    hl = length / 2.0
    L["connectors"].append(el_rect(-2.0, -hl, 4.0, length, sc, 1.2, fill=theme.occlusion_fill, rx=2.0))
    anchors = {"center": (0.0, 0.0), "top": (0.0, -hl), "bottom": (0.0, hl)}
    return _finalize_part("glass_rod", L, anchors, (-3, -hl - 1, 3, hl + 1), x, y, rotate_deg=tilt_deg)


def build_rubber_stopper(
    x: float = 0.0,
    y: float = 0.0,
    theme: DiagramTheme = DiagramTheme("exam-bw"),
    top_width: float = 28.0,
    bot_width: float = 22.0,
    height: float = 16.0,
    tilt_deg: float = 0.0,
) -> PlacedPart:
    """橡皮塞 (origin (0, 0) at bottom center)."""
    L = _empty_layers()
    sc, sm = theme.stroke_color, theme.stroke_main
    ht = top_width / 2.0
    hb = bot_width / 2.0
    pts = [(-ht, -height), (ht, -height), (hb, 0.0), (-hb, 0.0)]
    L["connectors"].append(el_polygon(pts, sc, sm, fill=theme.rubber_fill))
    anchors = {"bottom": (0.0, 0.0), "top": (0.0, -height), "center": (0.0, -height * 0.5)}
    return _finalize_part("rubber_stopper", L, anchors, (-ht - 1, -height - 1, ht + 1, 1), x, y, rotate_deg=tilt_deg)


APPARATUS_REGISTRY: Dict[str, Callable[..., PlacedPart]] = {
    "retort_stand": build_retort_stand,
    "alcohol_lamp": build_alcohol_lamp,
    "tripod": build_tripod,
    "wire_gauze": build_wire_gauze,
    "beaker": build_beaker,
    "test_tube": build_test_tube,
    "conical_flask": build_conical_flask,
    "round_flask": build_round_flask,
    "flat_flask": build_flat_flask,
    "distillation_flask": build_distillation_flask,
    "evaporating_dish": build_evaporating_dish,
    "crucible": build_crucible,
    "separatory_funnel": build_separatory_funnel,
    "thistle_funnel": build_thistle_funnel,
    "funnel": build_funnel,
    "condenser": build_condenser,
    "gas_bottle": build_gas_bottle,
    "wash_bottle": build_wash_bottle,
    "water_trough": build_water_trough,
    "drying_tube": build_drying_tube,
    "u_tube": build_u_tube,
    "burette": build_burette,
    "graduated_cylinder": build_graduated_cylinder,
    "dropper": build_dropper,
    "thermometer": build_thermometer,
    "glass_rod": build_glass_rod,
    "rubber_stopper": build_rubber_stopper,
}


def list_apparatus() -> List[str]:
    return sorted(APPARATUS_REGISTRY.keys())


def create_apparatus(part_type: str, x: float = 0.0, y: float = 0.0, theme: Optional[DiagramTheme] = None, **kwargs) -> PlacedPart:
    if part_type not in APPARATUS_REGISTRY:
        raise ValueError(f"Unknown apparatus '{part_type}'. Available: {list_apparatus()}")
    return APPARATUS_REGISTRY[part_type](x=x, y=y, theme=theme or DiagramTheme("exam-bw"), **kwargs)
