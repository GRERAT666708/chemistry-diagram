"""Low-level SVG primitives, liquid dash hatching, and chemical formula rendering."""

from __future__ import annotations

import html
import re
from typing import Callable, List, Optional, Tuple

from .theme import DiagramTheme

# Layers in strict render order (back -> front)
LAYER_ORDER = [
    "background",
    "stand_back",
    "liquid",
    "glass_body",
    "glass_detail",
    "connectors",
    "stand_front",
    "annotations",
]


def fmt(val: float) -> str:
    """Format float compactly for clean SVG paths."""
    if abs(val - round(val)) < 1e-6:
        return str(int(round(val)))
    return f"{val:.2f}".rstrip("0").rstrip(".")


def svg_attrs(**kwargs) -> str:
    parts = []
    for k, v in kwargs.items():
        if v is None:
            continue
        attr_name = k.replace("_", "-")
        parts.append(f'{attr_name}="{html.escape(str(v), quote=True)}"')
    return " ".join(parts)


def el_path(
    d: str,
    stroke: str = "#000000",
    stroke_width: float = 1.6,
    fill: str = "none",
    dasharray: Optional[str] = None,
    linecap: str = "round",
    linejoin: str = "round",
    opacity: Optional[float] = None,
) -> str:
    attrs = svg_attrs(
        d=d,
        stroke=stroke,
        stroke_width=fmt(stroke_width) if stroke != "none" else None,
        fill=fill,
        stroke_dasharray=dasharray,
        stroke_linecap=linecap,
        stroke_linejoin=linejoin,
        opacity=fmt(opacity) if opacity is not None else None,
    )
    return f"<path {attrs}/>"


def el_line(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    stroke: str = "#000000",
    stroke_width: float = 1.2,
    dasharray: Optional[str] = None,
    linecap: str = "round",
) -> str:
    attrs = svg_attrs(
        x1=fmt(x1),
        y1=fmt(y1),
        x2=fmt(x2),
        y2=fmt(y2),
        stroke=stroke,
        stroke_width=fmt(stroke_width),
        stroke_dasharray=dasharray,
        stroke_linecap=linecap,
    )
    return f"<line {attrs}/>"


def el_rect(
    x: float,
    y: float,
    w: float,
    h: float,
    stroke: str = "#000000",
    stroke_width: float = 1.6,
    fill: str = "none",
    rx: float = 0.0,
    ry: float = 0.0,
) -> str:
    attrs = svg_attrs(
        x=fmt(x),
        y=fmt(y),
        width=fmt(w),
        height=fmt(h),
        stroke=stroke,
        stroke_width=fmt(stroke_width) if stroke != "none" else None,
        fill=fill,
        rx=fmt(rx) if rx > 0 else None,
        ry=fmt(ry) if ry > 0 else None,
    )
    return f"<rect {attrs}/>"


def el_circle(
    cx: float,
    cy: float,
    r: float,
    stroke: str = "#000000",
    stroke_width: float = 1.5,
    fill: str = "none",
) -> str:
    attrs = svg_attrs(
        cx=fmt(cx),
        cy=fmt(cy),
        r=fmt(r),
        stroke=stroke,
        stroke_width=fmt(stroke_width) if stroke != "none" else None,
        fill=fill,
    )
    return f"<circle {attrs}/>"


def el_ellipse(
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    stroke: str = "#000000",
    stroke_width: float = 1.5,
    fill: str = "none",
) -> str:
    attrs = svg_attrs(
        cx=fmt(cx),
        cy=fmt(cy),
        rx=fmt(rx),
        ry=fmt(ry),
        stroke=stroke,
        stroke_width=fmt(stroke_width) if stroke != "none" else None,
        fill=fill,
    )
    return f"<ellipse {attrs}/>"


def el_polygon(
    points: List[Tuple[float, float]],
    stroke: str = "#000000",
    stroke_width: float = 1.5,
    fill: str = "none",
    linejoin: str = "round",
) -> str:
    pts = " ".join(f"{fmt(x)},{fmt(y)}" for x, y in points)
    attrs = svg_attrs(
        points=pts,
        stroke=stroke,
        stroke_width=fmt(stroke_width) if stroke != "none" else None,
        fill=fill,
        stroke_linejoin=linejoin,
    )
    return f"<polygon {attrs}/>"


def render_liquid_region(
    width_at_y: Callable[[float], Tuple[float, float]],
    y_top: float,
    y_bottom: float,
    theme: DiagramTheme,
    row_step: float = 5.0,
    inset: float = 2.6,
    draw_top_surface: bool = True,
    draw_bottom_surface: bool = False,
    tint: str = "none",
    dash_len: float = 5.5,
    gap_len: float = 3.5,
) -> List[str]:
    """Render exam-style liquid: solid meniscus/interface line + staggered horizontal dashes."""
    if y_bottom <= y_top + 1.0:
        return []

    elems: List[str] = []

    # Optional subtle tint polygon (for slide-tint theme)
    if tint and tint != "none":
        samples = max(6, int((y_bottom - y_top) / 3))
        left_pts = []
        right_pts = []
        for i in range(samples + 1):
            yy = y_top + (y_bottom - y_top) * (i / samples)
            xl, xr = width_at_y(yy)
            left_pts.append((xl, yy))
            right_pts.append((xr, yy))
        poly = left_pts + list(reversed(right_pts))
        elems.append(el_polygon(poly, stroke="none", fill=tint))

    # Top liquid surface line
    if draw_top_surface:
        xl, xr = width_at_y(y_top)
        if xr - xl > 2.0:
            elems.append(el_line(xl + 0.6, y_top, xr - 0.6, y_top, theme.stroke_color, theme.stroke_thin))

    # Horizontal staggered short dashes matching reference exam style
    y = y_top + row_step * 0.85
    row_idx = 0
    while y < y_bottom - 1.5:
        xl, xr = width_at_y(y)
        x_start = xl + inset
        x_end = xr - inset
        span = x_end - x_start
        if span >= 3.0:
            if span <= dash_len + 1.5:
                elems.append(el_line(x_start, y, x_end, y, theme.stroke_color, theme.stroke_dash))
            else:
                # Stagger alternating rows for authentic print appearance
                offset = 0.0 if (row_idx % 2 == 0) else (dash_len * 0.55)
                cur = x_start + offset
                if offset > 1.5 and cur - gap_len > x_start + 1.5:
                    # Short leading dash
                    lead_end = min(cur - gap_len, x_end)
                    if lead_end - x_start >= 2.0:
                        elems.append(el_line(x_start, y, lead_end, y, theme.stroke_color, theme.stroke_dash))
                while cur < x_end - 1.5:
                    seg_end = min(cur + dash_len, x_end)
                    if seg_end - cur >= 2.0:
                        elems.append(el_line(cur, y, seg_end, y, theme.stroke_color, theme.stroke_dash))
                    cur += dash_len + gap_len
        y += row_step
        row_idx += 1

    if draw_bottom_surface:
        xl, xr = width_at_y(y_bottom)
        if xr - xl > 2.0:
            elems.append(el_line(xl + 0.6, y_bottom, xr - 0.6, y_bottom, theme.stroke_color, theme.stroke_thin))

    return elems


def render_granules(
    width_at_y: Callable[[float], Tuple[float, float]],
    y_top: float,
    y_bottom: float,
    theme: DiagramTheme,
    inset: float = 3.2,
    spacing: float = 5.5,
) -> List[str]:
    """Render solid granules / desiccant pellets (small circles & dots) inside drying tubes or flasks."""
    elems: List[str] = []
    y = y_top + spacing * 0.7
    row = 0
    while y < y_bottom - 2.0:
        xl, xr = width_at_y(y)
        x_start = xl + inset + (spacing * 0.45 if row % 2 else 0.0)
        x_end = xr - inset
        x = x_start
        idx = 0
        while x <= x_end:
            r = 1.4 if (row + idx) % 2 == 0 else 1.0
            fill = theme.solid_fill if r > 1.1 else theme.stroke_color
            elems.append(el_circle(x, y, r, stroke=theme.stroke_color, stroke_width=0.9, fill=fill))
            x += spacing
            idx += 1
        y += spacing * 0.85
        row += 1
    return elems


# Matches explicit _{...}, ^{...}, _d, ^x, or common chemical element + digit like CCl4, H2O, SO4
_TOKEN_RE = re.compile(
    r"(_\{[^}]+\}|\^\{[^}]+\}|_[0-9a-zA-Z+\-]+|\^[0-9+\-]+|(?<=[A-Za-z\)\]])(\d+))"
)

_UNICODE_SUB = str.maketrans("₀₁₂₃₄₅₆₇₈₉", "0123456789")
_UNICODE_SUP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", "0123456789+-")


def _normalize_unicode_scripts(text: str) -> str:
    """Convert unicode sub/superscripts into explicit _{...} / ^{...} tokens for crisp SVG tspan."""
    out = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch in "₀₁₂₃₄₅₆₇₈₉":
            buf = [ch.translate(_UNICODE_SUB)]
            i += 1
            while i < len(text) and text[i] in "₀₁₂₃₄₅₆₇₈₉":
                buf.append(text[i].translate(_UNICODE_SUB))
                i += 1
            out.append("_{" + "".join(buf) + "}")
        elif ch in "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻":
            buf = [ch.translate(_UNICODE_SUP)]
            i += 1
            while i < len(text) and text[i] in "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻":
                buf.append(text[i].translate(_UNICODE_SUP))
                i += 1
            out.append("^{" + "".join(buf) + "}")
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def _has_cjk(s: str) -> bool:
    return any("\u4e00" <= c <= "\u9fff" for c in s)


def format_chemical_text(
    text: str,
    x: float,
    y: float,
    theme: DiagramTheme,
    anchor: str = "start",
    font_size: Optional[float] = None,
    dominant_baseline: str = "central",
) -> str:
    """Render chemical formulas & Chinese labels with proper SVG <tspan> sub/superscripts."""
    fs = font_size or theme.font_size
    normalized = _normalize_unicode_scripts(text)
    font_family = f"{theme.font_latin}, {theme.font_cjk}"

    parts: List[str] = []
    last = 0
    for m in _TOKEN_RE.finditer(normalized):
        if m.start() > last:
            plain = html.escape(normalized[last:m.start()])
            parts.append(plain)
        tok = m.group(0)
        if tok.startswith("_{"):
            content = html.escape(tok[2:-1])
            parts.append(f'<tspan font-size="{fmt(fs * 0.72)}" dy="{fmt(fs * 0.26)}">{content}</tspan><tspan dy="{fmt(-fs * 0.26)}">&#8203;</tspan>')
        elif tok.startswith("^{"):
            content = html.escape(tok[2:-1])
            parts.append(f'<tspan font-size="{fmt(fs * 0.72)}" dy="{fmt(-fs * 0.34)}">{content}</tspan><tspan dy="{fmt(fs * 0.34)}">&#8203;</tspan>')
        elif tok.startswith("_"):
            content = html.escape(tok[1:])
            parts.append(f'<tspan font-size="{fmt(fs * 0.72)}" dy="{fmt(fs * 0.26)}">{content}</tspan><tspan dy="{fmt(-fs * 0.26)}">&#8203;</tspan>')
        elif tok.startswith("^"):
            content = html.escape(tok[1:])
            parts.append(f'<tspan font-size="{fmt(fs * 0.72)}" dy="{fmt(-fs * 0.34)}">{content}</tspan><tspan dy="{fmt(fs * 0.34)}">&#8203;</tspan>')
        else:
            # Auto-matched trailing digits after element symbol e.g. CCl4 -> CCl_4
            content = html.escape(tok)
            parts.append(f'<tspan font-size="{fmt(fs * 0.72)}" dy="{fmt(fs * 0.26)}">{content}</tspan><tspan dy="{fmt(-fs * 0.26)}">&#8203;</tspan>')
        last = m.end()

    if last < len(normalized):
        parts.append(html.escape(normalized[last:]))

    inner = "".join(parts)
    # Remove trailing zero-width space reset if at end
    if inner.endswith("&#8203;</tspan>"):
        # keep valid XML; zero-width space is harmless, or just trim empty reset
        pass

    attrs = svg_attrs(
        x=fmt(x),
        y=fmt(y),
        fill=theme.stroke_color,
        font_family=font_family,
        font_size=fmt(fs),
        text_anchor=anchor,
        dominant_baseline=dominant_baseline,
    )
    return f"<text {attrs}>{inner}</text>"
