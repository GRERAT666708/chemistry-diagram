"""Scene composition engine with anchor-based alignment and auto viewBox."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

from .apparatus_lib import PlacedPart, create_apparatus
from .connectors import build_callout, build_delivery_tube, build_label
from .svg_primitives import LAYER_ORDER, el_rect, fmt
from .theme import DiagramTheme, get_theme


PointRef = Union[Tuple[float, float], List[float], str, Dict[str, Any]]


class ChemistryScene:
    """Composes apparatus parts, tubes, and annotations into a layered exam SVG."""

    def __init__(
        self,
        theme: Union[str, DiagramTheme] = "exam-bw",
        background: str = "white",
        padding: float = 16.0,
    ) -> None:
        self.theme: DiagramTheme = get_theme(theme) if isinstance(theme, str) else theme
        self.background = background
        self.padding = padding
        self.parts: Dict[str, PlacedPart] = {}
        self.extras: List[PlacedPart] = []

    def resolve_point(self, ref: PointRef) -> Tuple[float, float]:
        """Resolve either (x, y), 'part_id.anchor', or {'anchor': 'part_id.anchor', 'dx': ..., 'dy': ...}."""
        if isinstance(ref, (tuple, list)) and len(ref) == 2:
            return (float(ref[0]), float(ref[1]))
        if isinstance(ref, str):
            return self._lookup_anchor(ref)
        if isinstance(ref, dict):
            base = self._lookup_anchor(ref["anchor"])
            return (base[0] + float(ref.get("dx", 0.0)), base[1] + float(ref.get("dy", 0.0)))
        raise ValueError(f"Invalid point reference: {ref!r}")

    def _lookup_anchor(self, spec: str) -> Tuple[float, float]:
        if "." not in spec:
            raise ValueError(f"Anchor reference '{spec}' must be '<part_id>.<anchor_name>'")
        pid, aname = spec.split(".", 1)
        if pid not in self.parts:
            raise KeyError(f"Part '{pid}' not found in scene. Existing: {list(self.parts.keys())}")
        part = self.parts[pid]
        if aname not in part.anchors:
            raise KeyError(f"Anchor '{aname}' not found on '{pid}'. Available: {list(part.anchors.keys())}")
        return part.anchors[aname]

    def add_part(
        self,
        part_id: str,
        part_type: str,
        x: float = 0.0,
        y: float = 0.0,
        align: Optional[Dict[str, Any]] = None,
        **kwargs,
    ) -> PlacedPart:
        """Add an apparatus part, optionally aligning one of its anchors to an existing anchor."""
        if align:
            probe = create_apparatus(part_type, x=0.0, y=0.0, theme=self.theme, **kwargs)
            my_anchor = align["anchor"]
            if my_anchor not in probe.anchors:
                raise KeyError(f"Anchor '{my_anchor}' not found on '{part_type}'. Available: {list(probe.anchors.keys())}")
            ax, ay = probe.anchors[my_anchor]
            tx, ty = self.resolve_point(align["to"])
            x = tx - ax + float(align.get("dx", 0.0))
            y = ty - ay + float(align.get("dy", 0.0))

        part = create_apparatus(part_type, x=x, y=y, theme=self.theme, **kwargs)
        self.parts[part_id] = part
        return part

    def add_tube(
        self,
        points: List[PointRef],
        corner_radius: float = 9.0,
        outer_width: float = 5.4,
        inner_width: float = 3.0,
        rubber_joint_at: Optional[List[int]] = None,
        layer: str = "connectors",
    ) -> PlacedPart:
        resolved = [self.resolve_point(p) for p in points]
        tube = build_delivery_tube(
            resolved,
            theme=self.theme,
            corner_radius=corner_radius,
            outer_width=outer_width,
            inner_width=inner_width,
            rubber_joint_at=rubber_joint_at,
            layer=layer,
        )
        self.extras.append(tube)
        return tube

    def add_callout(
        self,
        target: PointRef,
        text: str,
        direction: str = "right",
        length: float = 42.0,
        elbow_dy: float = 0.0,
        gap: float = 4.0,
        dot: bool = False,
        font_size: Optional[float] = None,
    ) -> PlacedPart:
        pt = self.resolve_point(target)
        co = build_callout(
            pt,
            text=text,
            theme=self.theme,
            direction=direction,
            length=length,
            elbow_dy=elbow_dy,
            gap=gap,
            dot=dot,
            font_size=font_size,
        )
        self.extras.append(co)
        return co

    def add_label(
        self,
        target: PointRef,
        text: str,
        anchor: str = "middle",
        font_size: Optional[float] = None,
    ) -> PlacedPart:
        pt = self.resolve_point(target)
        lb = build_label(pt, text=text, theme=self.theme, anchor=anchor, font_size=font_size)
        self.extras.append(lb)
        return lb

    def compute_bbox(self) -> Tuple[float, float, float, float]:
        all_items = list(self.parts.values()) + self.extras
        if not all_items:
            return (0.0, 0.0, 200.0, 200.0)
        xmin = min(p.bbox[0] for p in all_items)
        ymin = min(p.bbox[1] for p in all_items)
        xmax = max(p.bbox[2] for p in all_items)
        ymax = max(p.bbox[3] for p in all_items)
        return (xmin - self.padding, ymin - self.padding, xmax + self.padding, ymax + self.padding)

    def to_svg(self) -> str:
        xmin, ymin, xmax, ymax = self.compute_bbox()
        w = max(20.0, xmax - xmin)
        h = max(20.0, ymax - ymin)

        lines = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{fmt(w)}" height="{fmt(h)}" '
            f'viewBox="{fmt(xmin)} {fmt(ymin)} {fmt(w)} {fmt(h)}">'
        ]
        if self.background and self.background != "transparent":
            bg_fill = self.theme.bg_color if self.background == "white" else self.background
            lines.append(f'  <g id="layer-background">{el_rect(xmin, ymin, w, h, stroke="none", fill=bg_fill)}</g>')

        all_items = list(self.parts.values()) + self.extras
        for lname in LAYER_ORDER:
            if lname == "background":
                continue
            elems: List[str] = []
            for item in all_items:
                elems.extend(item.layers.get(lname, []))
            if elems:
                lines.append(f'  <g id="layer-{lname}">' + "".join(elems) + "</g>")

        lines.append("</svg>")
        return "\n".join(lines)

    def save_svg(self, path: Union[str, Path]) -> Path:
        p = Path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(self.to_svg(), encoding="utf-8")
        return p

    @classmethod
    def from_spec(cls, spec: Dict[str, Any]) -> "ChemistryScene":
        """Build a ChemistryScene from a JSON/dict declarative specification."""
        scene = cls(
            theme=spec.get("theme", "exam-bw"),
            background=spec.get("background", "white"),
            padding=float(spec.get("padding", 16.0)),
        )
        for p in spec.get("parts", []):
            pid = p["id"]
            ptype = p["type"]
            x = float(p.get("x", 0.0))
            y = float(p.get("y", 0.0))
            align = p.get("align")
            params = dict(p.get("params", {}))
            scene.add_part(pid, ptype, x=x, y=y, align=align, **params)

        for t in spec.get("tubes", []):
            scene.add_tube(
                points=t["points"],
                corner_radius=float(t.get("corner_radius", 9.0)),
                outer_width=float(t.get("outer_width", 5.4)),
                inner_width=float(t.get("inner_width", 3.0)),
                rubber_joint_at=t.get("rubber_joint_at"),
            )

        for c in spec.get("callouts", []):
            scene.add_callout(
                target=c["target"],
                text=c["text"],
                direction=c.get("direction", "right"),
                length=float(c.get("length", 42.0)),
                elbow_dy=float(c.get("elbow_dy", 0.0)),
                dot=bool(c.get("dot", False)),
                font_size=c.get("font_size"),
            )

        for lb in spec.get("labels", []):
            scene.add_label(
                target=lb["target"],
                text=lb["text"],
                anchor=lb.get("anchor", "middle"),
                font_size=lb.get("font_size"),
            )

        return scene
