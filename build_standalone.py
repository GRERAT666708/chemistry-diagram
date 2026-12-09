#!/usr/bin/env python3
"""Bundle index.html, styles.css, and js/*.js into a single offline HTML file."""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INDEX_PATH = ROOT / "index.html"
OUT_PATH = ROOT / "chem-diagram-standalone.html"


def build_standalone() -> Path:
    html = INDEX_PATH.read_text(encoding="utf-8")

    # Inline stylesheet(s)
    def _replace_css(match: re.Match[str]) -> str:
        href = match.group(1).split("?", 1)[0]
        css_path = ROOT / href
        css_text = css_path.read_text(encoding="utf-8")
        return f"<style>\n{css_text}\n  </style>"

    html = re.sub(
        r'<link\s+rel=["\']stylesheet["\']\s+href=["\']([^"\']+)["\']\s*/?>',
        _replace_css,
        html,
    )

    # Inline local script(s)
    def _replace_js(match: re.Match[str]) -> str:
        src = match.group(1).split("?", 1)[0]
        js_path = ROOT / src
        js_text = js_path.read_text(encoding="utf-8").replace("</script>", r"<\/script>")
        return f"<script>\n/* --- {src} --- */\n{js_text}\n  </script>"

    html = re.sub(
        r'<script\s+src=["\']([^"\']+)["\']\s*></script>',
        _replace_js,
        html,
    )

    OUT_PATH.write_text(html, encoding="utf-8")
    return OUT_PATH


if __name__ == "__main__":
    out = build_standalone()
    size_kb = out.stat().st_size / 1024.0
    print(f"Standalone HTML generated: {out} ({size_kb:.1f} KB)")
