(function (global) {
  "use strict";

  const LAYER_ORDER = [
    "background",
    "stand_back",
    "liquid",
    "glass_body",
    "glass_detail",
    "connectors",
    "stand_front",
    "annotations",
  ];

  function fmt(val) {
    if (Math.abs(val - Math.round(val)) < 1e-6) {
      return String(Math.round(val));
    }
    return Number(val.toFixed(2)).toString();
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function attrs(obj) {
    const out = [];
    for (const [k, v] of Object.entries(obj)) {
      if (v === null || v === undefined) continue;
      out.push(`${k.replace(/_/g, "-")}="${esc(v)}"`);
    }
    return out.join(" ");
  }

  function elPath(d, stroke = "#000000", strokeWidth = 1.6, fill = "none", opts = {}) {
    return `<path ${attrs({
      d,
      stroke,
      stroke_width: stroke !== "none" ? fmt(strokeWidth) : null,
      fill,
      stroke_dasharray: opts.dasharray || null,
      stroke_linecap: opts.linecap || "round",
      stroke_linejoin: opts.linejoin || "round",
      opacity: opts.opacity !== undefined ? fmt(opts.opacity) : null,
    })}/>`;
  }

  function elLine(x1, y1, x2, y2, stroke = "#000000", strokeWidth = 1.2, dasharray = null) {
    return `<line ${attrs({
      x1: fmt(x1),
      y1: fmt(y1),
      x2: fmt(x2),
      y2: fmt(y2),
      stroke,
      stroke_width: fmt(strokeWidth),
      stroke_dasharray: dasharray,
      stroke_linecap: "round",
    })}/>`;
  }

  function elRect(x, y, w, h, stroke = "#000000", strokeWidth = 1.6, fill = "none", rx = 0, ry = 0) {
    return `<rect ${attrs({
      x: fmt(x),
      y: fmt(y),
      width: fmt(w),
      height: fmt(h),
      stroke,
      stroke_width: stroke !== "none" ? fmt(strokeWidth) : null,
      fill,
      rx: rx > 0 ? fmt(rx) : null,
      ry: ry > 0 ? fmt(ry) : null,
    })}/>`;
  }

  function elCircle(cx, cy, r, stroke = "#000000", strokeWidth = 1.5, fill = "none") {
    return `<circle ${attrs({
      cx: fmt(cx),
      cy: fmt(cy),
      r: fmt(r),
      stroke,
      stroke_width: stroke !== "none" ? fmt(strokeWidth) : null,
      fill,
    })}/>`;
  }

  function elEllipse(cx, cy, rx, ry, stroke = "#000000", strokeWidth = 1.5, fill = "none") {
    return `<ellipse ${attrs({
      cx: fmt(cx),
      cy: fmt(cy),
      rx: fmt(rx),
      ry: fmt(ry),
      stroke,
      stroke_width: stroke !== "none" ? fmt(strokeWidth) : null,
      fill,
    })}/>`;
  }

  function elPolygon(points, stroke = "#000000", strokeWidth = 1.5, fill = "none") {
    const pts = points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ");
    return `<polygon ${attrs({
      points: pts,
      stroke,
      stroke_width: stroke !== "none" ? fmt(strokeWidth) : null,
      fill,
      stroke_linejoin: "round",
    })}/>`;
  }

  function renderLiquidRegion(widthAtY, yTop, yBottom, theme, opts = {}) {
    if (yBottom <= yTop + 1.0) return [];
    const rowStep = opts.rowStep ?? 5.0;
    const inset = opts.inset ?? 2.6;
    const drawTop = opts.drawTopSurface ?? true;
    const wavyTop = Boolean(opts.wavyTop);
    const drawBottom = opts.drawBottomSurface ?? false;
    const tint = opts.tint ?? "none";
    const dashLen = opts.dashLen ?? 5.5;
    const gapLen = opts.gapLen ?? 3.5;

    function buildWaveD(x0, x1, yMid, amp = 2.0) {
      const span = Math.max(4, x1 - x0);
      const halfWaves = Math.max(4, Math.min(10, Math.round(span / 8)));
      const seg = span / halfWaves;
      let d = `M ${fmt(x0)},${fmt(yMid)}`;
      for (let i = 0; i < halfWaves; i++) {
        const sx = x0 + i * seg;
        const ex = sx + seg;
        const mx = (sx + ex) * 0.5;
        const dir = i % 2 === 0 ? -1 : 1;
        d += ` Q ${fmt(mx)},${fmt(yMid + dir * amp)} ${fmt(ex)},${fmt(yMid)}`;
      }
      return d;
    }

    const elems = [];
    if (tint && tint !== "none") {
      const samples = Math.max(6, Math.floor((yBottom - yTop) / 3));
      const leftPts = [];
      const rightPts = [];
      for (let i = 0; i <= samples; i++) {
        const yy = yTop + (yBottom - yTop) * (i / samples);
        const [xl, xr] = widthAtY(yy);
        leftPts.push([xl, yy]);
        rightPts.push([xr, yy]);
      }
      elems.push(elPolygon(leftPts.concat(rightPts.reverse()), "none", 0, tint));
    }

    if (drawTop) {
      const [xl, xr] = widthAtY(yTop);
      if (xr - xl > 2.0) {
        if (wavyTop && xr - xl > 12) {
          elems.push(elPath(buildWaveD(xl + 0.6, xr - 0.6, yTop, opts.waveAmp ?? 1.8), theme.strokeColor, theme.strokeThin, "none"));
        } else {
          elems.push(elLine(xl + 0.6, yTop, xr - 0.6, yTop, theme.strokeColor, theme.strokeThin));
        }
      }
    }

    let y = yTop + rowStep * 0.85;
    let rowIdx = 0;
    while (y < yBottom - 1.5) {
      const [xl, xr] = widthAtY(y);
      const xStart = xl + inset;
      const xEnd = xr - inset;
      const span = xEnd - xStart;
      if (span >= 3.0) {
        if (span <= dashLen + 1.5) {
          elems.push(elLine(xStart, y, xEnd, y, theme.strokeColor, theme.strokeDash));
        } else {
          const offset = rowIdx % 2 === 0 ? 0.0 : dashLen * 0.55;
          let cur = xStart + offset;
          if (offset > 1.5 && cur - gapLen > xStart + 1.5) {
            const leadEnd = Math.min(cur - gapLen, xEnd);
            if (leadEnd - xStart >= 2.0) {
              elems.push(elLine(xStart, y, leadEnd, y, theme.strokeColor, theme.strokeDash));
            }
          }
          while (cur < xEnd - 1.5) {
            const segEnd = Math.min(cur + dashLen, xEnd);
            if (segEnd - cur >= 2.0) {
              elems.push(elLine(cur, y, segEnd, y, theme.strokeColor, theme.strokeDash));
            }
            cur += dashLen + gapLen;
          }
        }
      }
      y += rowStep;
      rowIdx += 1;
    }

    if (drawBottom) {
      const [xl, xr] = widthAtY(yBottom);
      if (xr - xl > 2.0) {
        elems.push(elLine(xl + 0.6, yBottom, xr - 0.6, yBottom, theme.strokeColor, theme.strokeThin));
      }
    }
    return elems;
  }

  function renderGranules(widthAtY, yTop, yBottom, theme, inset = 3.2, spacing = 5.5) {
    const elems = [];
    let y = yTop + spacing * 0.7;
    let row = 0;
    while (y < yBottom - 2.0) {
      const [xl, xr] = widthAtY(y);
      const xStart = xl + inset + (row % 2 ? spacing * 0.45 : 0.0);
      const xEnd = xr - inset;
      let x = xStart;
      let idx = 0;
      while (x <= xEnd) {
        const r = (row + idx) % 2 === 0 ? 1.4 : 1.0;
        const fill = r > 1.1 ? theme.solidFill : theme.strokeColor;
        elems.push(elCircle(x, y, r, theme.strokeColor, 0.9, fill));
        x += spacing;
        idx += 1;
      }
      y += spacing * 0.85;
      row += 1;
    }
    return elems;
  }

  const UNI_SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
  const UNI_SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-" };

  function normalizeScripts(text) {
    let out = "";
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (UNI_SUB[ch]) {
        let buf = "";
        while (i < text.length && UNI_SUB[text[i]]) buf += UNI_SUB[text[i++]];
        out += `_{${buf}}`;
      } else if (UNI_SUP[ch]) {
        let buf = "";
        while (i < text.length && UNI_SUP[text[i]]) buf += UNI_SUP[text[i++]];
        out += `^{${buf}}`;
      } else {
        out += ch;
        i++;
      }
    }
    return out;
  }

  function parseFormulaRuns(text) {
    const norm = normalizeScripts(String(text || ""));
    const tokenRe = /(_\{[^}]+\}|\^\{[^}]+\}|_[0-9a-zA-Z+\-]+|\^[0-9+\-]+|(?<=[A-Za-z\)\]])(\d+))/g;
    const runs = [];
    let last = 0;
    let m;
    while ((m = tokenRe.exec(norm)) !== null) {
      if (m.index > last) {
        runs.push({ text: norm.slice(last, m.index), script: "normal" });
      }
      const tok = m[0];
      if (tok.startsWith("_{")) runs.push({ text: tok.slice(2, -1), script: "sub" });
      else if (tok.startsWith("^{")) runs.push({ text: tok.slice(2, -1), script: "sup" });
      else if (tok.startsWith("_")) runs.push({ text: tok.slice(1), script: "sub" });
      else if (tok.startsWith("^")) runs.push({ text: tok.slice(1), script: "sup" });
      else runs.push({ text: tok, script: "sub" });
      last = m.index + tok.length;
    }
    if (last < norm.length) {
      runs.push({ text: norm.slice(last), script: "normal" });
    }
    return runs;
  }

  function formatChemicalText(text, x, y, theme, anchor = "start", fontSize = null, domBaseline = "central") {
    const fs = fontSize || theme.fontSize;
    const fontFamily = `${theme.fontLatin}, ${theme.fontCjk}`;
    const runs = parseFormulaRuns(text);

    let inner = "";
    for (const run of runs) {
      if (run.script === "normal") {
        inner += esc(run.text);
      } else if (run.script === "sub") {
        inner += `<tspan font-size="${fmt(fs * 0.72)}" dy="${fmt(fs * 0.26)}">${esc(run.text)}</tspan><tspan dy="${fmt(-fs * 0.26)}">&#8203;</tspan>`;
      } else {
        inner += `<tspan font-size="${fmt(fs * 0.72)}" dy="${fmt(-fs * 0.34)}">${esc(run.text)}</tspan><tspan dy="${fmt(fs * 0.34)}">&#8203;</tspan>`;
      }
    }

    return `<text ${attrs({
      x: fmt(x),
      y: fmt(y),
      fill: theme.strokeColor,
      font_family: fontFamily,
      font_size: fmt(fs),
      text_anchor: anchor,
      dominant_baseline: domBaseline,
    })}>${inner}</text>`;
  }

  global.ChemSVG = {
    LAYER_ORDER,
    fmt,
    esc,
    elPath,
    elLine,
    elRect,
    elCircle,
    elEllipse,
    elPolygon,
    renderLiquidRegion,
    renderGranules,
    parseFormulaRuns,
    formatChemicalText,
  };
})(window);
