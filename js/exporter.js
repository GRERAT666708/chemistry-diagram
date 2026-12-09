(function (global) {
  "use strict";

  const { LAYER_ORDER, fmt, esc, elRect } = global.ChemSVG;
  const { getTheme } = global.ChemTheme;
  const { createApparatus } = global.ChemApparatus;
  const { buildMoleculePart } = global.ChemMolecule;
  const { buildDeliveryTube, buildCallout, buildLabel } = global.ChemConnectors;

  function renderSceneElements(state, theme) {
    const items = [];
    for (const p of state.parts) {
      const rendered = createApparatus(p.type, p.x, p.y, theme, p.params);
      p.rendered = rendered;
      items.push(rendered);
    }
    for (const m of state.molecules || []) {
      const rendered = buildMoleculePart(m.x, m.y, theme, m.data);
      m.rendered = rendered;
      items.push(rendered);
    }
    for (const t of state.tubes) {
      const rendered = buildDeliveryTube(t.points, theme, t);
      t.rendered = rendered;
      items.push(rendered);
    }
    for (const c of state.callouts) {
      const rendered = buildCallout(c.start, c.end, c.text, theme, c);
      c.rendered = rendered;
      items.push(rendered);
    }
    for (const lb of state.labels) {
      const rendered = buildLabel(lb.pos, lb.text, theme, lb);
      lb.rendered = rendered;
      items.push(rendered);
    }
    return items;
  }

  function buildExportSvg(state, padding = 16) {
    const theme = getTheme(state.themeName);
    const items = renderSceneElements(state, theme);

    let xmin = 0, ymin = 0, xmax = 240, ymax = 200;
    if (items.length > 0) {
      xmin = Math.min(...items.map((i) => i.bbox[0])) - padding;
      ymin = Math.min(...items.map((i) => i.bbox[1])) - padding;
      xmax = Math.max(...items.map((i) => i.bbox[2])) + padding;
      ymax = Math.max(...items.map((i) => i.bbox[3])) + padding;
    }
    const w = Math.max(20, xmax - xmin);
    const h = Math.max(20, ymax - ymin);

    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}" height="${fmt(h)}" viewBox="${fmt(xmin)} ${fmt(ymin)} ${fmt(w)} ${fmt(h)}">`,
    ];
    if (state.background !== "transparent") {
      lines.push(`  <g id="layer-background">${elRect(xmin, ymin, w, h, "none", 0, theme.bgColor)}</g>`);
    }
    for (const lname of LAYER_ORDER) {
      if (lname === "background") continue;
      const elems = [];
      for (const item of items) {
        if (item.layers[lname]) elems.push(...item.layers[lname]);
      }
      if (elems.length) {
        lines.push(`  <g id="layer-${lname}">${elems.join("")}</g>`);
      }
    }
    lines.push("</svg>");
    return { svgText: lines.join("\n"), width: w, height: h, viewBox: [xmin, ymin, w, h] };
  }

  function buildQuadExportSvg(quadPanels, themeName = "exam-bw", background = "white", layout = "2x2") {
    const theme = getTheme(themeName);
    const keys = ["A", "B", "C", "D"];
    const cellW = 280;
    const cellH = 240;
    const pad = 16;
    const cols = layout === "1x4" ? 4 : 2;
    const rows = layout === "1x4" ? 1 : 2;
    const totalW = cols * cellW;
    const totalH = rows * cellH;

    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(totalW)}" height="${fmt(totalH)}" viewBox="0 0 ${fmt(totalW)} ${fmt(totalH)}">`,
    ];
    if (background !== "transparent") {
      lines.push(`  <g id="layer-background">${elRect(0, 0, totalW, totalH, "none", 0, theme.bgColor)}</g>`);
    }

    keys.forEach((key, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ox = col * cellW;
      const oy = row * cellH;
      const panel = quadPanels[key] || { parts: [], molecules: [], tubes: [], callouts: [], labels: [] };
      const pState = { themeName, background: "transparent", ...panel };
      const items = renderSceneElements(pState, theme);

      // Cell divider border (subtle light-gray or clean exam frame)
      lines.push(`  <rect x="${fmt(ox + 0.5)}" y="${fmt(oy + 0.5)}" width="${fmt(cellW - 1)}" height="${fmt(cellH - 1)}" fill="none" stroke="#d1d5db" stroke-width="0.9"/>`);
      // Bold exam option label A / B / C / D
      lines.push(
        `  <text x="${fmt(ox + 14)}" y="${fmt(oy + 24)}" font-family="${esc(theme.fontLatin)}" font-size="20" font-weight="bold" fill="${theme.strokeColor}">${key}</text>`
      );

      if (items.length > 0) {
        const xmin = Math.min(...items.map((i) => i.bbox[0]));
        const ymin = Math.min(...items.map((i) => i.bbox[1]));
        const xmax = Math.max(...items.map((i) => i.bbox[2]));
        const ymax = Math.max(...items.map((i) => i.bbox[3]));
        const bw = Math.max(20, xmax - xmin);
        const bh = Math.max(20, ymax - ymin);
        const availW = cellW - pad * 2 - 12;
        const availH = cellH - pad * 2 - 16;
        const sc = Math.min(1.0, availW / bw, availH / bh);
        const cx = ox + cellW * 0.5 + 4;
        const cy = oy + cellH * 0.5 + 6;
        const bcx = (xmin + xmax) * 0.5;
        const bcy = (ymin + ymax) * 0.5;

        const inner = [];
        for (const lname of LAYER_ORDER) {
          if (lname === "background") continue;
          for (const item of items) {
            if (item.layers[lname]) inner.push(...item.layers[lname]);
          }
        }
        lines.push(
          `  <g transform="translate(${fmt(cx)},${fmt(cy)}) scale(${fmt(sc)}) translate(${fmt(-bcx)},${fmt(-bcy)})">${inner.join("")}</g>`
        );
      }
    });

    lines.push("</svg>");
    return { svgText: lines.join("\n"), width: totalW, height: totalH };
  }

  function svgToPngBlob(svgText, width, height, scale = 3, background = "white") {
    return new Promise((resolve, reject) => {
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext("2d");
          if (background !== "transparent") {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, width, height);
          URL.revokeObjectURL(url);
          canvas.toBlob((pngBlob) => {
            if (pngBlob) resolve(pngBlob);
            else reject(new Error("Canvas PNG encoding failed"));
          }, "image/png");
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to load SVG into Image for rasterization"));
      };
      img.src = url;
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function buildCompatibleJson(state) {
    return {
      theme: state.themeName,
      background: state.background,
      padding: 16,
      parts: state.parts.map((p) => ({
        id: p.id,
        type: p.type,
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        params: p.params,
      })),
      molecules: (state.molecules || []).map((m) => ({
        id: m.id,
        x: Number(m.x.toFixed(2)),
        y: Number(m.y.toFixed(2)),
        data: m.data,
      })),
      tubes: state.tubes.map((t) => ({
        points: t.points.map(([x, y]) => [Number(x.toFixed(2)), Number(y.toFixed(2))]),
        corner_radius: t.corner_radius,
        outer_width: t.outer_width,
        inner_width: t.inner_width,
        rubber_joint_at: t.rubber_joint_at || [],
      })),
      callouts: state.callouts.map((c) => {
        const dx = c.end[0] - c.start[0], dy = c.end[1] - c.start[1];
        let direction = "right", length = Math.abs(dx), elbow_dy = dy;
        if (Math.abs(dx) >= Math.abs(dy)) {
          direction = dx >= 0 ? "right" : "left";
          length = Math.max(8, Math.abs(dx));
          elbow_dy = dy;
        } else {
          direction = dy < 0 ? "up" : "down";
          length = Math.max(8, Math.abs(dy));
          elbow_dy = dx;
        }
        return {
          target: [Number(c.start[0].toFixed(2)), Number(c.start[1].toFixed(2))],
          text: c.text,
          direction,
          length: Number(length.toFixed(2)),
          elbow_dy: Number(elbow_dy.toFixed(2)),
          dot: Boolean(c.dot),
          font_size: c.font_size || undefined,
        };
      }),
      labels: state.labels.map((lb) => ({
        target: [Number(lb.pos[0].toFixed(2)), Number(lb.pos[1].toFixed(2))],
        text: lb.text,
        anchor: lb.anchor || "middle",
        font_size: lb.font_size || undefined,
      })),
    };
  }

  global.ChemExporter = {
    renderSceneElements,
    buildExportSvg,
    buildQuadExportSvg,
    svgToPngBlob,
    downloadBlob,
    buildCompatibleJson,
  };
})(window);
