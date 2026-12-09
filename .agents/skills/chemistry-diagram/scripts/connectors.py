"""Delivery tubes, rubber connectors, and exam-style callout annotations."""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

from .apparatus_lib import PlacedPart, _empty_layers
from .svg_primitives import (
    el_circle,
    el_line,
    el_path,
    el_polygon,
    fmt,
    format_chemical_text,
)
from .theme import DiagramTheme


def _rounded_polyline_path(points: List[Tuple[float, float]], radius: float = 8.0) -> str:
    if len(points) < 2:
        return ""
    if len(points) == 2 or radius <= 0.5:
        cmds = [f"M {fmt(points[0][0])},{fmt(points[0][1])}"]
        for px, py in points[1:]:
            cmds.append(f"L {fmt(px)},{fmt(py)}")
        return " ".join(cmds)

    cmds = [f"M {fmt(points[0][0])},{fmt(points[0][1])}"]
    for i in range(1, len(points) - 1):
        p_prev = points[i - 1]
        p_curr = points[i]
        p_next = points[i + 1]

        v1x, v1y = p_prev[0] - p_curr[0], p_prev[1] - p_curr[1]
        v2x, v2y = p_next[0] - p_curr[0], p_next[1] - p_curr[1]
        len1 = math.hypot(v1x, v1y)
        len2 = math.hypot(v2x, v2y)
        if len1 < 1e-3 or len2 < 1e-3:
            cmds.append(f"L {fmt(p_curr[0])},{fmt(p_curr[1])}")
            continue

        r = min(radius, len1 * 0.45, len2 * 0.45)
        sx = p_curr[0] + (v1x / len1) * r
        sy = p_curr[1] + (v1y / len1) * r
        ex = p_curr[0] + (v2x / len2) * r
        ey = p_curr[1] + (v2y / len2) * r
        cmds.append(f"L {fmt(sx)},{fmt(sy)}")
        cmds.append(f"Q {fmt(p_curr[0])},{fmt(p_curr[1])} {fmt(ex)},{fmt(ey)}")

    cmds.append(f"L {fmt(points[-1][0])},{fmt(points[-1][1])}")
    return " ".join(cmds)


def build_delivery_tube(
    points: List[Tuple[float, float]],
    theme: DiagramTheme,
    corner_radius: float = 9.0,
    outer_width: float = 5.4,
    inner_width: float = 3.0,
    rubber_joint_at: Optional[List[int]] = None,
    layer: str = "connectors",
) -> PlacedPart:
    """Build a double-walled glass delivery tube along polyline points."""
    L = _empty_layers()
    d = _rounded_polyline_path(points, radius=corner_radius)
    if d:
        L[layer].append(
            el_path(d, stroke=theme.stroke_color, stroke_width=outer_width, fill="none", linecap="butt", linejoin="round")
        )
        L[layer].append(
            el_path(d, stroke=theme.occlusion_fill, stroke_width=inner_width, fill="none", linecap="butt", linejoin="round")
        )

    # Optional short latex/rubber connector sleeve at specified segment start indices
    for idx in rubber_joint_at or []:
        if 0 <= idx < len(points) - 1:
            p1, p2 = points[idx], points[idx + 1]
            mx, my = (p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5
            dx, dy = p2[0] - p1[0], p2[1] - p1[1]
            seg_len = math.hypot(dx, dy)
            if seg_len > 6.0:
                ux, uy = dx / seg_len, dy / seg_len
                nx, ny = -uy, ux
                half_l = min(8.0, seg_len * 0.35)
                half_w = outer_width * 0.68
                poly = [
                    (mx - ux * half_l + nx * half_w, my - uy * half_l + ny * half_w),
                    (mx + ux * half_l + nx * half_w, my + uy * half_l + ny * half_w),
                    (mx + ux * half_l - nx * half_w, my + uy * half_l - ny * half_w),
                    (mx - ux * half_l - nx * half_w, my - uy * half_l - ny * half_w),
                ]
                L[layer].append(el_polygon(poly, theme.stroke_color, 1.1, fill=theme.rubber_fill))

    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    pad = outer_width
    bbox = (min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad)
    return PlacedPart(
        part_type="delivery_tube",
        layers=L,
        anchors={"start": points[0], "end": points[-1]},
        bbox=bbox,
    )


def _estimate_text_bbox(text: str, x: float, y: float, anchor: str, font_size: float) -> Tuple[float, float, float, float]:
    # Approximate width conservatively (CJK ~1.0em, Latin ~0.6em)
    w = 0.0
    for ch in text:
        if ch in "_{}^":
            continue
        w += font_size * (1.02 if "\u4e00" <= ch <= "\u9fff" else 0.64)
    w = max(w, font_size * 0.8) + 6.0
    h = font_size * 1.35
    if anchor == "start":
        return (x, y - h * 0.55, x + w, y + h * 0.55)
    if anchor == "end":
        return (x - w, y - h * 0.55, x, y + h * 0.55)
    return (x - w * 0.5, y - h * 0.55, x + w * 0.5, y + h * 0.55)


def build_callout(
    anchor_pt: Tuple[float, float],
    text: str,
    theme: DiagramTheme,
    direction: str = "right",
    length: float = 42.0,
    elbow_dy: float = 0.0,
    gap: float = 4.0,
    dot: bool = False,
    font_size: Optional[float] = None,
) -> PlacedPart:
    """Leader line + chemical/exam text annotation."""
    L = _empty_layers()
    ax, ay = anchor_pt
    fs = font_size or theme.font_size

    if direction == "right":
        ex, ey = ax + length, ay + elbow_dy
        tx, ty = ex + gap, ey
        t_anchor = "start"
    elif direction == "left":
        ex, ey = ax - length, ay + elbow_dy
        tx, ty = ex - gap, ey
        t_anchor = "end"
    elif direction == "up":
        ex, ey = ax + elbow_dy, ay - length
        tx, ty = ex, ey - gap - fs * 0.3
        t_anchor = "middle"
    else:
        ex, ey = ax + elbow_dy, ay + length
        tx, ty = ex, ey + gap + fs * 0.3
        t_anchor = "middle"

    if abs(elbow_dy) > 0.5 and direction in ("left", "right"):
        mid_x = ax + (length * 0.45 if direction == "right" else -length * 0.45)
        L["annotations"].append(
            el_path(f"M {fmt(ax)},{fmt(ay)} L {fmt(mid_x)},{fmt(ey)} L {fmt(ex)},{fmt(ey)}", theme.stroke_color, theme.stroke_callout)
        )
    else:
        L["annotations"].append(el_line(ax, ay, ex, ey, theme.stroke_color, theme.stroke_callout))

    if dot:
        L["annotations"].append(el_circle(ax, ay, 1.8, theme.stroke_color, 1.0, fill=theme.stroke_color))

    L["annotations"].append(format_chemical_text(text, tx, ty, theme, anchor=t_anchor, font_size=fs))

    tb = _estimate_text_bbox(text, tx, ty, t_anchor, fs)
    bbox = (min(ax, ex, tb[0]) - 2, min(ay, ey, tb[1]) - 2, max(ax, ex, tb[2]) + 2, max(ay, ey, tb[3]) + 2)
    return PlacedPart(part_type="callout", layers=L, anchors={"anchor": anchor_pt, "tip": (ex, ey)}, bbox=bbox)


def build_label(
    pos: Tuple[float, float],
    text: str,
    theme: DiagramTheme,
    anchor: str = "middle",
    font_size: Optional[float] = None,
) -> PlacedPart:
    """Standalone label (e.g. ①, ②, a, b, 加热)."""
    L = _empty_layers()
    fs = font_size or theme.label_font_size
    L["annotations"].append(format_chemical_text(text, pos[0], pos[1], theme, anchor=anchor, font_size=fs))
    tb = _estimate_text_bbox(text, pos[0], pos[1], anchor, fs)
    return PlacedPart(part_type="label", layers=L, anchors={"pos": pos}, bbox=tb)
