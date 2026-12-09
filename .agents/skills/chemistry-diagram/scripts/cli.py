"""Command-line interface for generating chemistry exam diagrams (SVG + PNG)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict

# Allow running directly as `python3 scripts/cli.py ...`
_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR.parent) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR.parent))

from scripts.apparatus_lib import list_apparatus
from scripts.presets import create_preset, list_presets
from scripts.render_png import svg_to_png
from scripts.scene import ChemistryScene


def _export(scene: ChemistryScene, out_prefix: Path, scale: float, png: bool) -> None:
    svg_path = out_prefix.with_suffix(".svg")
    scene.save_svg(svg_path)
    print(f"SVG written: {svg_path}")
    if png:
        png_path = out_prefix.with_suffix(".png")
        svg_to_png(svg_path, png_path, scale=scale, background=scene.background)
        print(f"PNG written: {png_path}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Chinese chemistry exam apparatus diagrams.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    # list
    sub.add_parser("list", help="List available single apparatus types and preset setups.")

    # single
    p_single = sub.add_parser("single", help="Generate a single apparatus icon.")
    p_single.add_argument("--type", required=True, help="Apparatus type name")
    p_single.add_argument("--out", required=True, help="Output path prefix (without extension)")
    p_single.add_argument("--params", default="{}", help="JSON dict of apparatus kwargs")
    p_single.add_argument("--label", default="", help="Optional label below or beside icon")
    p_single.add_argument("--theme", default="exam-bw", choices=["exam-bw", "slide-tint"])
    p_single.add_argument("--bg", default="white", help="'white' or 'transparent'")
    p_single.add_argument("--scale", type=float, default=3.0)
    p_single.add_argument("--no-png", action="store_true")

    # preset
    p_preset = sub.add_parser("preset", help="Generate a classic experiment apparatus preset.")
    p_preset.add_argument("--name", required=True, help="Preset name")
    p_preset.add_argument("--out", required=True, help="Output path prefix (without extension)")
    p_preset.add_argument("--params", default="{}", help="JSON dict of preset kwargs")
    p_preset.add_argument("--theme", default="exam-bw", choices=["exam-bw", "slide-tint"])
    p_preset.add_argument("--bg", default="white", help="'white' or 'transparent'")
    p_preset.add_argument("--scale", type=float, default=3.0)
    p_preset.add_argument("--no-png", action="store_true")

    # build
    p_build = sub.add_parser("build", help="Build a custom assembled apparatus from a JSON spec.")
    p_build.add_argument("--spec", required=True, help="Path to JSON scene spec")
    p_build.add_argument("--out", required=True, help="Output path prefix (without extension)")
    p_build.add_argument("--bg", default=None, help="Override background ('white' or 'transparent')")
    p_build.add_argument("--theme", default=None, choices=["exam-bw", "slide-tint"])
    p_build.add_argument("--scale", type=float, default=3.0)
    p_build.add_argument("--no-png", action="store_true")

    args = parser.parse_args()

    if args.cmd == "list":
        print("Apparatus:", ", ".join(list_apparatus()))
        print("Presets:  ", ", ".join(list_presets()))
        return 0

    if args.cmd == "single":
        kwargs: Dict[str, Any] = json.loads(args.params)
        scene = ChemistryScene(theme=args.theme, background=args.bg, padding=14.0)
        part = scene.add_part("item", args.type, x=0.0, y=0.0, **kwargs)
        if args.label:
            cx = (part.bbox[0] + part.bbox[2]) * 0.5
            by = part.bbox[3] + 16.0
            scene.add_label((cx, by), args.label)
        _export(scene, Path(args.out), args.scale, not args.no_png)
        return 0

    if args.cmd == "preset":
        kwargs = json.loads(args.params)
        kwargs["theme"] = args.theme
        kwargs["background"] = args.bg
        scene = create_preset(args.name, **kwargs)
        _export(scene, Path(args.out), args.scale, not args.no_png)
        return 0

    if args.cmd == "build":
        spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
        if args.bg is not None:
            spec["background"] = args.bg
        if args.theme is not None:
            spec["theme"] = args.theme
        scene = ChemistryScene.from_spec(spec)
        _export(scene, Path(args.out), args.scale, not args.no_png)
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
