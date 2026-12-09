(function (global) {
  "use strict";

  const { LAYER_ORDER, fmt, elPath, elLine, elCircle, elPolygon, formatChemicalText } = global.ChemSVG;

  function emptyLayers() {
    const obj = {};
    for (const k of LAYER_ORDER) obj[k] = [];
    return obj;
  }

  function roundedPolylinePath(points, radius = 9) {
    if (!points || points.length < 2) return "";
    if (points.length === 2 || radius <= 0.5) {
      return `M ${fmt(points[0][0])},${fmt(points[0][1])} ` + points.slice(1).map(([x, y]) => `L ${fmt(x)},${fmt(y)}`).join(" ");
    }
    const cmds = [`M ${fmt(points[0][0])},${fmt(points[0][1])}`];
    for (let i = 1; i < points.length - 1; i++) {
      const pPrev = points[i - 1], pCurr = points[i], pNext = points[i + 1];
      const v1x = pPrev[0] - pCurr[0], v1y = pPrev[1] - pCurr[1];
      const v2x = pNext[0] - pCurr[0], v2y = pNext[1] - pCurr[1];
      const len1 = Math.hypot(v1x, v1y), len2 = Math.hypot(v2x, v2y);
      if (len1 < 1e-3 || len2 < 1e-3) {
        cmds.push(`L ${fmt(pCurr[0])},${fmt(pCurr[1])}`);
        continue;
      }
      const r = Math.min(radius, len1 * 0.45, len2 * 0.45);
      const sx = pCurr[0] + (v1x / len1) * r, sy = pCurr[1] + (v1y / len1) * r;
      const ex = pCurr[0] + (v2x / len2) * r, ey = pCurr[1] + (v2y / len2) * r;
      cmds.push(`L ${fmt(sx)},${fmt(sy)}`);
      cmds.push(`Q ${fmt(pCurr[0])},${fmt(pCurr[1])} ${fmt(ex)},${fmt(ey)}`);
    }
    const last = points[points.length - 1];
    cmds.push(`L ${fmt(last[0])},${fmt(last[1])}`);
    return cmds.join(" ");
  }

  function buildDeliveryTube(points, theme, opts = {}) {
    const L = emptyLayers();
    const cornerRadius = Number(opts.corner_radius ?? 9);
    const outerWidth = Number(opts.outer_width ?? 5.4);
    const innerWidth = Number(opts.inner_width ?? 3.0);
    const rubberAt = opts.rubber_joint_at || [];

    const d = roundedPolylinePath(points, cornerRadius);
    if (d) {
      L.connectors.push(elPath(d, theme.strokeColor, outerWidth, "none", { linecap: innerWidth > 0.2 ? "butt" : "round", linejoin: "round" }));
      if (innerWidth > 0.2) {
        L.connectors.push(elPath(d, theme.occlusionFill, innerWidth, "none", { linecap: "butt", linejoin: "round" }));
      }
    }

    for (const idx of rubberAt) {
      if (idx >= 0 && idx < points.length - 1) {
        const p1 = points[idx], p2 = points[idx + 1];
        const mx = (p1[0] + p2[0]) * 0.5, my = (p1[1] + p2[1]) * 0.5;
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
        const segLen = Math.hypot(dx, dy);
        if (segLen > 6) {
          const ux = dx / segLen, uy = dy / segLen;
          const nx = -uy, ny = ux;
          const halfL = Math.min(8, segLen * 0.35), halfW = outerWidth * 0.68;
          L.connectors.push(
            elPolygon(
              [
                [mx - ux * halfL + nx * halfW, my - uy * halfL + ny * halfW],
                [mx + ux * halfL + nx * halfW, my + uy * halfL + ny * halfW],
                [mx + ux * halfL - nx * halfW, my + uy * halfL - ny * halfW],
                [mx - ux * halfL - nx * halfW, my - uy * halfL - ny * halfW],
              ],
              theme.strokeColor,
              1.1,
              theme.rubberFill
            )
          );
        }
      }
    }

    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    return {
      layers: L,
      bbox: [Math.min(...xs) - outerWidth, Math.min(...ys) - outerWidth, Math.max(...xs) + outerWidth, Math.max(...ys) + outerWidth],
    };
  }

  function estimateTextBbox(text, x, y, anchor, fs) {
    let w = 0;
    for (const ch of text) {
      if ("_{}^".includes(ch)) continue;
      w += fs * (ch >= "\u4e00" && ch <= "\u9fff" ? 1.02 : 0.64);
    }
    w = Math.max(w, fs * 0.8) + 8;
    const h = fs * 1.4;
    if (anchor === "start") return [x, y - h * 0.55, x + w, y + h * 0.55];
    if (anchor === "end") return [x - w, y - h * 0.55, x, y + h * 0.55];
    return [x - w * 0.5, y - h * 0.55, x + w * 0.5, y + h * 0.55];
  }

  function buildCallout(startPt, endPt, text, theme, opts = {}) {
    const L = emptyLayers();
    const [ax, ay] = startPt;
    const [ex, ey] = endPt;
    const fs = Number(opts.font_size || theme.fontSize);
    const dx = ex - ax, dy = ey - ay;

    let tAnchor = "start", tx = ex + 5, ty = ey;
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx >= 0) {
        tAnchor = "start";
        tx = ex + 5;
      } else {
        tAnchor = "end";
        tx = ex - 5;
      }
    } else {
      tAnchor = "middle";
      tx = ex;
      ty = dy < 0 ? ey - fs * 0.65 : ey + fs * 0.65;
    }

    if (Math.abs(dy) > 3 && Math.abs(dx) > 14) {
      const midX = ax + dx * 0.45;
      L.annotations.push(elPath(`M ${fmt(ax)},${fmt(ay)} L ${fmt(midX)},${fmt(ey)} L ${fmt(ex)},${fmt(ey)}`, theme.strokeColor, theme.strokeCallout));
    } else {
      L.annotations.push(elLine(ax, ay, ex, ey, theme.strokeColor, theme.strokeCallout));
    }
    if (opts.dot) L.annotations.push(elCircle(ax, ay, 1.8, theme.strokeColor, 1, theme.strokeColor));
    L.annotations.push(formatChemicalText(text || "CCl_4", tx, ty, theme, tAnchor, fs));

    const tb = estimateTextBbox(text || "CCl_4", tx, ty, tAnchor, fs);
    return {
      layers: L,
      bbox: [Math.min(ax, ex, tb[0]) - 2, Math.min(ay, ey, tb[1]) - 2, Math.max(ax, ex, tb[2]) + 2, Math.max(ay, ey, tb[3]) + 2],
    };
  }

  function buildLabel(pos, text, theme, opts = {}) {
    const L = emptyLayers();
    const fs = Number(opts.font_size || theme.labelFontSize);
    const anchor = opts.anchor || "middle";
    L.annotations.push(formatChemicalText(text || "①", pos[0], pos[1], theme, anchor, fs));
    return {
      layers: L,
      bbox: estimateTextBbox(text || "①", pos[0], pos[1], anchor, fs),
    };
  }

  global.ChemConnectors = {
    buildDeliveryTube,
    buildCallout,
    buildLabel,
  };
})(window);
