"""Theme definitions for Chinese chemistry exam diagrams."""

from dataclasses import dataclass


@dataclass(frozen=True)
class DiagramTheme:
    name: str
    stroke_color: str = "#000000"
    bg_color: str = "#FFFFFF"
    # Stroke weights (in SVG px)
    stroke_main: float = 1.6       # Outer glassware & main contours
    stroke_thin: float = 1.1       # Inner walls, stopcock details, graduations
    stroke_dash: float = 1.0       # Liquid dash lines
    stroke_callout: float = 1.1    # Leader lines
    # Fills
    glass_fill: str = "none"
    occlusion_fill: str = "#FFFFFF"
    stand_fill: str = "#FFFFFF"
    stand_metal_fill: str = "#FFFFFF"
    stopper_fill: str = "#FFFFFF"
    rubber_fill: str = "#E6E6E6"
    liquid_tint_1: str = "none"
    liquid_tint_2: str = "none"
    solid_fill: str = "#D9D9D9"
    # Typography
    font_latin: str = '"Times New Roman", "STIX Two Text", Times, serif'
    font_cjk: str = '"Songti SC", "SimSun", "Noto Serif CJK SC", serif'
    font_size: float = 16.0
    label_font_size: float = 15.0


EXAM_BW = DiagramTheme(
    name="exam-bw",
    stroke_color="#000000",
    bg_color="#FFFFFF",
    stand_fill="#FFFFFF",
    stand_metal_fill="#FFFFFF",
    stopper_fill="#FFFFFF",
    rubber_fill="#E8E8E8",
    liquid_tint_1="none",
    liquid_tint_2="none",
    solid_fill="#E0E0E0",
)

SLIDE_TINT = DiagramTheme(
    name="slide-tint",
    stroke_color="#111827",
    bg_color="#FFFFFF",
    stand_fill="#E5E7EB",
    stand_metal_fill="#D1D5DB",
    stopper_fill="#F3F4F6",
    rubber_fill="#9CA3AF",
    liquid_tint_1="#E0F2FE",
    liquid_tint_2="#FEF3C7",
    solid_fill="#FDE68A",
)

THEMES = {
    "exam-bw": EXAM_BW,
    "slide-tint": SLIDE_TINT,
}


def get_theme(name: str = "exam-bw") -> DiagramTheme:
    if name not in THEMES:
        raise ValueError(f"Unknown theme '{name}'. Available: {list(THEMES.keys())}")
    return THEMES[name]
