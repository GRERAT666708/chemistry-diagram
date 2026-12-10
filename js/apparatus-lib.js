(function (global) {
  "use strict";

  const {
    LAYER_ORDER,
    fmt,
    elPath,
    elLine,
    elRect,
    elCircle,
    elEllipse,
    elPolygon,
    renderLiquidRegion,
    renderGranules,
  } = global.ChemSVG;

  function emptyLayers() {
    const obj = {};
    for (const k of LAYER_ORDER) obj[k] = [];
    return obj;
  }

  function transformPt(px, py, x, y, rotateDeg) {
    if (Math.abs(rotateDeg) > 1e-6) {
      const rad = (rotateDeg * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      return [x + px * c - py * s, y + px * s + py * c];
    }
    return [x + px, y + py];
  }

  // Render strictly horizontal liquid surface & dashes inside any tilted closed interior polygon
  function renderTiltedLiquid(polyPts, tiltDeg, levelVal, theme, opts = {}) {
    if (!polyPts || polyPts.length < 3) return [];
    const wPoly = polyPts.map((pt) => transformPt(pt[0], pt[1], 0, 0, tiltDeg));
    const minY = Math.min(...wPoly.map((p) => p[1]));
    const maxY = Math.max(...wPoly.map((p) => p[1]));
    if (maxY - minY < 2) return [];

    const cutY = opts.fromTop
      ? minY + (maxY - minY) * Math.max(0.08, Math.min(0.92, levelVal))
      : maxY - (maxY - minY) * Math.max(0.04, Math.min(0.92, levelVal));
    if (maxY - cutY < 2) return [];

    const inv = (pt) => transformPt(pt[0], pt[1], 0, 0, -tiltDeg);
    const elems = [];

    function scanSpans(y) {
      const xs = [];
      for (let i = 0; i < wPoly.length; i++) {
        const a = wPoly[i];
        const b = wPoly[(i + 1) % wPoly.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
          const t = (y - a[1]) / (b[1] - a[1]);
          xs.push(a[0] + t * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      const spans = [];
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] > 2) spans.push([xs[i], xs[i + 1]]);
      }
      return spans;
    }

    const tint = opts.tint ?? "none";
    if (tint && tint !== "none") {
      // Clip polygon below y >= cutY
      const clipped = [];
      for (let i = 0; i < wPoly.length; i++) {
        const cur = wPoly[i];
        const nxt = wPoly[(i + 1) % wPoly.length];
        const curIn = cur[1] >= cutY;
        const nxtIn = nxt[1] >= cutY;
        if (curIn && nxtIn) {
          clipped.push(nxt);
        } else if (curIn && !nxtIn) {
          const t = (cutY - cur[1]) / (nxt[1] - cur[1]);
          clipped.push([cur[0] + t * (nxt[0] - cur[0]), cutY]);
        } else if (!curIn && nxtIn) {
          const t = (cutY - cur[1]) / (nxt[1] - cur[1]);
          clipped.push([cur[0] + t * (nxt[0] - cur[0]), cutY]);
          clipped.push(nxt);
        }
      }
      if (clipped.length >= 3) {
        elems.push(elPolygon(clipped.map(inv), "none", 0, tint));
      }
    }

    // Horizontal top meniscus
    for (const [xl, xr] of scanSpans(cutY + 0.4)) {
      const p1 = inv([xl + 0.6, cutY]);
      const p2 = inv([xr - 0.6, cutY]);
      elems.push(elLine(p1[0], p1[1], p2[0], p2[1], theme.strokeColor, theme.strokeThin));
    }

    // Horizontal dashed rows
    const rowStep = opts.rowStep ?? 4.8;
    const inset = opts.inset ?? 2.4;
    const dashLen = opts.dashLen ?? 5.5;
    const gapLen = opts.gapLen ?? 3.5;
    let y = cutY + rowStep * 0.85;
    let rowIdx = 0;
    while (y < maxY - 1.5) {
      for (const [xl, xr] of scanSpans(y)) {
        const xStart = xl + inset;
        const xEnd = xr - inset;
        if (xEnd - xStart < 3.0) continue;
        if (xEnd - xStart <= dashLen + 1.5) {
          const p1 = inv([xStart, y]), p2 = inv([xEnd, y]);
          elems.push(elLine(p1[0], p1[1], p2[0], p2[1], theme.strokeColor, theme.strokeDash));
        } else {
          const offset = rowIdx % 2 === 0 ? 0.0 : dashLen * 0.55;
          let cur = xStart + offset;
          if (offset > 1.5 && cur - gapLen > xStart + 1.5) {
            const le = Math.min(cur - gapLen, xEnd);
            if (le - xStart >= 2.0) {
              const p1 = inv([xStart, y]), p2 = inv([le, y]);
              elems.push(elLine(p1[0], p1[1], p2[0], p2[1], theme.strokeColor, theme.strokeDash));
            }
          }
          while (cur < xEnd - 1.5) {
            const se = Math.min(cur + dashLen, xEnd);
            if (se - cur >= 2.0) {
              const p1 = inv([cur, y]), p2 = inv([se, y]);
              elems.push(elLine(p1[0], p1[1], p2[0], p2[1], theme.strokeColor, theme.strokeDash));
            }
            cur += dashLen + gapLen;
          }
        }
      }
      y += rowStep;
      rowIdx += 1;
    }
    return elems;
  }

  function finalizePart(partType, rawLayers, rawAnchors, rawBbox, x, y, rotateDeg = 0, meta = {}) {
    let tStr = `translate(${fmt(x)},${fmt(y)})`;
    if (Math.abs(rotateDeg) > 1e-6) tStr += ` rotate(${fmt(rotateDeg)})`;

    const layers = emptyLayers();
    for (const [lname, elems] of Object.entries(rawLayers)) {
      if (elems && elems.length) {
        layers[lname].push(`<g transform="${tStr}">${elems.join("")}</g>`);
      }
    }

    const anchors = {};
    for (const [k, [ax, ay]] of Object.entries(rawAnchors)) {
      anchors[k] = transformPt(ax, ay, x, y, rotateDeg);
    }

    const [xmin, ymin, xmax, ymax] = rawBbox;
    const corners = [
      transformPt(xmin, ymin, x, y, rotateDeg),
      transformPt(xmax, ymin, x, y, rotateDeg),
      transformPt(xmin, ymax, x, y, rotateDeg),
      transformPt(xmax, ymax, x, y, rotateDeg),
    ];
    const bbox = [
      Math.min(...corners.map((c) => c[0])),
      Math.min(...corners.map((c) => c[1])),
      Math.max(...corners.map((c) => c[0])),
      Math.max(...corners.map((c) => c[1])),
    ];
    return { partType, layers, anchors, bbox, meta };
  }

  // 1. 铁架台
  function buildRetortStand(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const bw = Number(p.base_width ?? 176);
    const rodH = Number(p.rod_height ?? 246);
    const rodSide = p.rod_side || "left";
    const attachments = Array.isArray(p.attachments) ? p.attachments : [{ type: "ring", y: -145, reach: 96, ring_width: 52 }];

    const hb = bw / 2;
    const baseH = 11, footW = 18, archH = 3.5;
    const baseD =
      `M ${fmt(-hb)},0 L ${fmt(-hb + footW)},0 L ${fmt(-hb + footW + 2)},${fmt(-archH)} ` +
      `L ${fmt(hb - footW - 2)},${fmt(-archH)} L ${fmt(hb - footW)},0 L ${fmt(hb)},0 ` +
      `L ${fmt(hb - 3)},${fmt(-baseH)} L ${fmt(-hb + 3)},${fmt(-baseH)} Z`;
    L.stand_back.push(elPath(baseD, sc, sm, theme.standFill));
    L.stand_back.push(elLine(-hb + 7, -baseH + 3.5, hb - 7, -baseH + 3.5, sc, st));

    const rodOffset = rodSide === "left" ? -hb + 26 : hb - 26;
    const rw2 = 2.5;
    const rodTop = -rodH;
    const rodD =
      `M ${fmt(rodOffset - rw2)},${fmt(-baseH)} L ${fmt(rodOffset - rw2)},${fmt(rodTop + 2)} ` +
      `Q ${fmt(rodOffset)},${fmt(rodTop - 1)} ${fmt(rodOffset + rw2)},${fmt(rodTop + 2)} ` +
      `L ${fmt(rodOffset + rw2)},${fmt(-baseH)} Z`;
    L.stand_back.push(elPath(rodD, sc, sm, theme.standMetalFill));
    L.stand_back.push(elRect(rodOffset - 5.5, -baseH - 4, 11, 4, sc, st, theme.standMetalFill));

    const dir = rodSide === "left" ? 1 : -1;
    const anchors = {
      base_center: [0, 0],
      base_top: [0, -baseH],
      rod_top: [rodOffset, rodTop],
      rod_base: [rodOffset, -baseH],
    };

    let minReach = -hb, maxReach = hb;
    attachments.forEach((att, idx) => {
      const atype = att.type || "ring";
      const ay = Number(att.y ?? -145);
      const reach = Number(att.reach ?? 96);
      const armEnd = rodOffset + dir * reach;

      L.stand_front.push(elCircle(rodOffset, ay, 6.2, sc, sm, theme.standMetalFill));
      L.stand_front.push(elCircle(rodOffset, ay, 2.4, sc, st, theme.standMetalFill));
      const sx1 = rodOffset - dir * 6.2;
      const sx2 = rodOffset - dir * 13;
      L.stand_front.push(elLine(sx1, ay, sx2, ay, sc, sm));
      L.stand_front.push(elCircle(sx2, ay, 2.0, sc, st, theme.standMetalFill));

      if (atype === "ring") {
        const ringW = Number(att.ring_width ?? 52);
        const bx1 = rodOffset + dir * 6;
        const bx2 = rodOffset + dir * 20;
        const bx3 = armEnd + dir * (ringW / 2 + 3);
        const armD =
          `M ${fmt(bx1)},${fmt(ay - 2.6)} L ${fmt(bx2)},${fmt(ay - 4.2)} L ${fmt(bx3)},${fmt(ay - 4.8)} ` +
          `L ${fmt(bx3)},${fmt(ay + 4.8)} L ${fmt(bx2)},${fmt(ay + 4.2)} L ${fmt(bx1)},${fmt(ay + 2.6)} Z`;
        L.stand_front.push(elPath(armD, sc, sm, theme.occlusionFill));
        L.stand_front.push(elLine(bx3 - dir * 4, ay - 4.8, bx3 - dir * 4, ay + 4.8, sc, st));
        anchors[`attach_${idx}`] = [armEnd, ay];
        minReach = Math.min(minReach, bx1, bx3);
        maxReach = Math.max(maxReach, bx1, bx3);
      } else {
        const jawR = Number(att.jaw_radius ?? 8);
        const bx1 = rodOffset + dir * 6;
        const bx2 = armEnd - dir * (jawR + 2);
        L.stand_back.push(
          elPath(`M ${fmt(bx2)},${fmt(ay - 3)} Q ${fmt(armEnd)},${fmt(ay - jawR - 3)} ${fmt(armEnd + dir * (jawR + 2))},${fmt(ay - 2.5)}`, sc, sm, "none")
        );
        const armD =
          `M ${fmt(bx1)},${fmt(ay - 2.4)} L ${fmt(bx2)},${fmt(ay - 2.4)} ` +
          `L ${fmt(bx2)},${fmt(ay + 2.4)} L ${fmt(bx1)},${fmt(ay + 2.4)} Z`;
        L.stand_front.push(elPath(armD, sc, sm, theme.occlusionFill));
        const frontD =
          `M ${fmt(armEnd - dir * (jawR + 2))},${fmt(ay - 3.2)} L ${fmt(armEnd + dir * (jawR + 2))},${fmt(ay - 3.2)} ` +
          `L ${fmt(armEnd + dir * (jawR + 2))},${fmt(ay + 3.2)} L ${fmt(armEnd - dir * (jawR + 2))},${fmt(ay + 3.2)} Z`;
        L.stand_front.push(elPath(frontD, sc, sm, theme.occlusionFill));
        anchors[`attach_${idx}`] = [armEnd, ay];
        minReach = Math.min(minReach, armEnd - jawR - 4);
        maxReach = Math.max(maxReach, armEnd + jawR + 4);
      }
    });

    const bbox = [Math.min(minReach, rodOffset - 15), rodTop - 4, Math.max(maxReach, rodOffset + 15), 2];
    return finalizePart("retort_stand", L, anchors, bbox, x, y);
  }

  // 2. 酒精灯 (1:1 复刻教材标准：宽肩弧底玻璃壶 + 瓷套 + 编织弯曲灯芯 + 三层焰心火焰 + 可选右侧灯帽)
  function buildAlcoholLamp(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const scale = Number(p.scale ?? 1.0);
    const lit = p.lit !== false;
    const withCap = p.with_cap !== false;
    const liq = Number(p.liquid_level ?? 0.55);
    const hw = 34 * scale, hBody = 38 * scale, neckY = -hBody - 9 * scale;
    const baseHw = hw * 0.58;

    // 1) Rounded-corner wide-shouldered conical-trapezoid glass lamp body + flared neck mouth
    const bodyD =
      `M ${fmt(-baseHw)},0 L ${fmt(baseHw)},0 ` +
      `Q ${fmt(baseHw + 4 * scale)},0 ${fmt(baseHw + 6.5 * scale)},${fmt(-4.5 * scale)} ` +
      `C ${fmt(hw * 1.12)},${fmt(-hBody * 0.52)} ${fmt(hw * 0.96)},${fmt(-hBody * 0.78)} ${fmt(9.2 * scale)},${fmt(-hBody)} ` +
      `L ${fmt(9.2 * scale)},${fmt(neckY + 2 * scale)} Q ${fmt(12.2 * scale)},${fmt(neckY - 0.5 * scale)} ${fmt(12.5 * scale)},${fmt(neckY - 2.5 * scale)} ` +
      `L ${fmt(-12.5 * scale)},${fmt(neckY - 2.5 * scale)} Q ${fmt(-12.2 * scale)},${fmt(neckY - 0.5 * scale)} ${fmt(-9.2 * scale)},${fmt(neckY + 2 * scale)} ` +
      `L ${fmt(-9.2 * scale)},${fmt(-hBody)} ` +
      `C ${fmt(-hw * 0.96)},${fmt(-hBody * 0.78)} ${fmt(-hw * 1.12)},${fmt(-hBody * 0.52)} ${fmt(-baseHw - 6.5 * scale)},${fmt(-4.5 * scale)} ` +
      `Q ${fmt(-baseHw - 4 * scale)},0 ${fmt(-baseHw)},0 Z`;
    L.glass_body.push(elPath(bodyD, sc, sm, theme.glassFill));
    // Thick recessed glass floor line
    L.glass_detail.push(elPath(`M ${fmt(-baseHw - 1 * scale)},${fmt(-3 * scale)} L ${fmt(baseHw + 1 * scale)},${fmt(-3 * scale)}`, sc, 0.9, "none"));

    // 2) Liquid inside curved trapezoid body
    const lampW = (yy) => {
      const t = Math.max(0, Math.min(1, (-yy - 3 * scale) / (hBody - 3 * scale)));
      let half;
      if (t < 0.62) {
        half = (baseHw + 3 * scale) + (hw * 0.95 - (baseHw + 3 * scale)) * Math.sin((t / 0.62) * (Math.PI * 0.5));
      } else {
        const u = (t - 0.62) / 0.38;
        half = hw * 0.95 * (1 - u) + 9.2 * scale * u;
      }
      return [-half + 1.8, half - 1.8];
    };
    const yLiq = -3 * scale - (hBody - 5 * scale) * Math.max(0.18, Math.min(0.75, liq));
    L.liquid.push(...renderLiquidRegion(lampW, yLiq, -4 * scale, theme, { tint: theme.liquidTint1, rowStep: 4.8 * scale }));

    // 3) Thick braided cotton wick curving gently into tapered tail inside floor
    const holderTopY = neckY - 6 * scale;
    const holderBotY = neckY + 5 * scale;
    const wickPathD =
      `M ${fmt(-1.8 * scale)},${fmt(holderTopY - 3 * scale)} L ${fmt(-1.8 * scale)},${fmt(-8.5 * scale)} ` +
      `Q ${fmt(-1.8 * scale)},${fmt(-3.2 * scale)} ${fmt(3.8 * scale)},${fmt(-3.2 * scale)} ` +
      `L ${fmt(12.5 * scale)},${fmt(-3.2 * scale)} Q ${fmt(14.8 * scale)},${fmt(-3.4 * scale)} ${fmt(13.5 * scale)},${fmt(-5.2 * scale)} ` +
      `Q ${fmt(11.5 * scale)},${fmt(-6.2 * scale)} ${fmt(4.6 * scale)},${fmt(-6.2 * scale)} ` +
      `Q ${fmt(1.8 * scale)},${fmt(-6.2 * scale)} ${fmt(1.8 * scale)},${fmt(-9 * scale)} ` +
      `L ${fmt(1.8 * scale)},${fmt(holderTopY - 3 * scale)} Z`;
    L.glass_detail.push(elPath(wickPathD, sc, 1.0, theme.occlusionFill));
    for (let wy = holderTopY + 3 * scale; wy < -7 * scale; wy += 4.2 * scale) {
      L.glass_detail.push(elLine(-1.4 * scale, wy, 1.4 * scale, wy + 2.0 * scale, sc, 0.8));
    }

    // 4) Flared porcelain wick sleeve resting on glass collar
    const sleeveD =
      `M ${fmt(-6.4 * scale)},${fmt(holderTopY)} L ${fmt(6.4 * scale)},${fmt(holderTopY)} ` +
      `Q ${fmt(5.4 * scale)},${fmt(holderTopY + 3 * scale)} ${fmt(4.6 * scale)},${fmt(holderBotY)} ` +
      `L ${fmt(-4.6 * scale)},${fmt(holderBotY)} Q ${fmt(-5.4 * scale)},${fmt(holderTopY + 3 * scale)} ${fmt(-6.4 * scale)},${fmt(holderTopY)} Z`;
    L.glass_detail.push(elPath(sleeveD, sc, 1.25, theme.occlusionFill));
    L.glass_detail.push(elLine(-6.8 * scale, neckY - 2.5 * scale, 6.8 * scale, neckY - 2.5 * scale, sc, 1.1));

    // 5) Three-layer textbook flame (外焰 / 内焰 / 焰心)
    let flameTop = holderTopY - 4 * scale;
    const wickTipY = holderTopY - 4.5 * scale;
    if (lit) {
      const wt = wickTipY;
      const outerF =
        `M 0,${fmt(wt + 1.5 * scale)} C ${fmt(-10.5 * scale)},${fmt(wt - 5 * scale)} ${fmt(-6 * scale)},${fmt(wt - 20 * scale)} 0,${fmt(wt - 29 * scale)} ` +
        `C ${fmt(6 * scale)},${fmt(wt - 20 * scale)} ${fmt(10.5 * scale)},${fmt(wt - 5 * scale)} 0,${fmt(wt + 1.5 * scale)} Z`;
      const midF =
        `M 0,${fmt(wt + 0.8 * scale)} C ${fmt(-6.5 * scale)},${fmt(wt - 3.5 * scale)} ${fmt(-3.8 * scale)},${fmt(wt - 13.5 * scale)} 0,${fmt(wt - 19.5 * scale)} ` +
        `C ${fmt(3.8 * scale)},${fmt(wt - 13.5 * scale)} ${fmt(6.5 * scale)},${fmt(wt - 3.5 * scale)} 0,${fmt(wt + 0.8 * scale)} Z`;
      const coreF =
        `M 0,${fmt(wt + 0.2 * scale)} C ${fmt(-3.4 * scale)},${fmt(wt - 2 * scale)} ${fmt(-2 * scale)},${fmt(wt - 7.5 * scale)} 0,${fmt(wt - 11.5 * scale)} ` +
        `C ${fmt(2 * scale)},${fmt(wt - 7.5 * scale)} ${fmt(3.4 * scale)},${fmt(wt - 2 * scale)} 0,${fmt(wt + 0.2 * scale)} Z`;
      L.glass_detail.push(elPath(outerF, sc, 1.15, theme.name === "slide-tint" ? "rgba(251,146,60,0.22)" : "rgba(0,0,0,0.08)"));
      L.glass_detail.push(elPath(midF, sc, 0.9, theme.name === "slide-tint" ? "rgba(250,204,21,0.38)" : "rgba(0,0,0,0.16)", { dasharray: "2.2,1.8" }));
      L.glass_detail.push(elPath(coreF, sc, 0.9, theme.name === "slide-tint" ? "#3b82f6" : "#4b5563"));
      flameTop = wt - 29 * scale;
    }

    // 6) Optional glass cap beside the lamp (图4 右侧立放玻璃灯帽)
    let xmax = hw + 3 * scale;
    if (withCap) {
      const capCx = hw + 13.5 * scale;
      const capR = 8.0 * scale, capH = 25 * scale;
      const capD =
        `M ${fmt(capCx - capR - 2.4 * scale)},0 L ${fmt(capCx + capR + 2.4 * scale)},0 ` +
        `Q ${fmt(capCx + capR)},${fmt(-2.2 * scale)} ${fmt(capCx + capR)},${fmt(-4.5 * scale)} ` +
        `L ${fmt(capCx + capR * 0.96)},${fmt(-capH + capR)} ` +
        `A ${fmt(capR * 0.96)} ${fmt(capR)} 0 0 0 ${fmt(capCx - capR * 0.96)},${fmt(-capH + capR)} ` +
        `L ${fmt(capCx - capR)},${fmt(-4.5 * scale)} ` +
        `Q ${fmt(capCx - capR)},${fmt(-2.2 * scale)} ${fmt(capCx - capR - 2.4 * scale)},0 Z`;
      L.glass_body.push(elPath(capD, sc, sm * 0.88, theme.glassFill));
      L.glass_detail.push(elPath(`M ${fmt(capCx - capR * 0.65)},${fmt(-capH + capR)} L ${fmt(capCx - capR * 0.65)},${fmt(-5 * scale)}`, sc, 0.7, "none", { opacity: 0.45 }));
      xmax = capCx + capR + 4 * scale;
    }

    return finalizePart(
      "alcohol_lamp",
      L,
      { base_center: [0, 0], wick_top: [0, wickTipY], flame_top: [0, flameTop] },
      [-hw - 3 * scale, flameTop - 2, xmax, 2],
      x,
      y
    );
  }

  // 3. 三脚架
  function buildTripod(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 96), height = Number(p.height ?? 84);
    const hw = width / 2, topHw = width * 0.36;
    L.stand_front.push(elRect(-topHw, -height, topHw * 2, 5, sc, sm, theme.standMetalFill));
    L.stand_back.push(elLine(-topHw + 5, -height + 5, -hw, 0, sc, 2.2));
    L.stand_back.push(elLine(topHw - 5, -height + 5, hw, 0, sc, 2.2));
    L.stand_back.push(elLine(0, -height + 5, 0, -4, sc, 1.8));
    return finalizePart("tripod", L, { base_center: [0, 0], top_center: [0, -height] }, [-hw - 2, -height - 2, hw + 2, 2], x, y);
  }

  // 4. 石棉网
  function buildWireGauze(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const width = Number(p.width ?? 84), hw = width / 2;
    L.stand_front.push(elRect(-hw, -2.5, width, 5, sc, sm, theme.occlusionFill));
    L.stand_front.push(elRect(-hw * 0.52, -3.2, width * 0.52, 6.4, sc, st, theme.solidFill));
    return finalizePart("wire_gauze", L, { center: [0, 0], top: [0, -3.2], bottom: [0, 3.2] }, [-hw - 1, -4, hw + 1, 4], x, y);
  }

  // 5. 烧杯
  function buildBeaker(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 82), height = Number(p.height ?? 94);
    const spout = p.spout || "left";
    const liq = Number(p.liquid_level ?? 0.22);
    const graduations = Boolean(p.graduations);
    const hw = width / 2, r = 7, topY = -height;

    const d =
      spout === "left"
        ? `M ${fmt(-hw - 5.5)},${fmt(topY)} Q ${fmt(-hw)},${fmt(topY + 2)} ${fmt(-hw)},${fmt(topY + 8)} L ${fmt(-hw)},${fmt(-r)} Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} L ${fmt(hw)},${fmt(topY + 6)} Q ${fmt(hw)},${fmt(topY + 1)} ${fmt(hw + 3.5)},${fmt(topY)}`
        : `M ${fmt(-hw - 3.5)},${fmt(topY)} Q ${fmt(-hw)},${fmt(topY + 1)} ${fmt(-hw)},${fmt(topY + 6)} L ${fmt(-hw)},${fmt(-r)} Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} L ${fmt(hw)},${fmt(topY + 8)} Q ${fmt(hw)},${fmt(topY + 2)} ${fmt(hw + 5.5)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    let yLiq = 0;
    if (liq > 0.02) {
      yLiq = -height * Math.min(0.9, liq);
      const bw = (yy) => {
        if (yy > -r) {
          const dy = yy + r;
          const ir = r - Math.sqrt(Math.max(0, r * r - dy * dy));
          return [-hw + ir + 1, hw - ir - 1];
        }
        return [-hw + 1, hw - 1];
      };
      L.liquid.push(...renderLiquidRegion(bw, yLiq, -1.5, theme, { tint: theme.liquidTint1 }));
    }
    if (graduations) {
      for (let i = 1; i <= 3; i++) {
        const gy = -height * (0.22 * i);
        L.glass_detail.push(elLine(hw - 12, gy, hw - 4, gy, sc, 0.9));
      }
    }
    return finalizePart(
      "beaker",
      L,
      {
        base_center: [0, 0],
        top_center: [0, topY],
        inner_right_wall: [hw - 2, -height * 0.45],
        inner_right_wall_low: [hw - 2, -height * 0.25],
        inner_left_wall: [-hw + 2, -height * 0.45],
        liquid_surface: [0, yLiq],
        rim_left: [-hw, topY],
        rim_right: [hw, topY],
      },
      [-hw - 7, topY - 2, hw + 5, 2],
      x,
      y
    );
  }

  // 6. 试管 (可选多孔隔板 / 具支管)
  function buildTestTube(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 22), height = Number(p.height ?? 118);
    const tilt = Number(p.tilt_deg ?? 0), liq = Number(p.liquid_level ?? 0);
    const solid = Boolean(p.solid_bottom);
    const plate = Boolean(p.perforated_plate);
    const sidearm = p.sidearm || "none"; // none | right | left
    const hw = width / 2, r = hw;

    const d =
      `M ${fmt(-hw - 2.5)},0 Q ${fmt(-hw)},1.5 ${fmt(-hw)},5 L ${fmt(-hw)},${fmt(height - r)} ` +
      `A ${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(hw)} ${fmt(height - r)} L ${fmt(hw)},5 Q ${fmt(hw)},1.5 ${fmt(hw + 2.5)},0`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    const armY = 24;
    let armTip = [hw, armY];
    if (sidearm !== "none") {
      const s = sidearm === "right" ? 1 : -1;
      L.glass_body.push(elLine(s * hw, armY - 2.5, s * (hw + 24), armY - 2.5, sc, sm));
      L.glass_body.push(elLine(s * hw, armY + 2.5, s * (hw + 24), armY + 2.5, sc, sm));
      armTip = [s * (hw + 24), armY];
    }

    const tw = (yy) => {
      if (yy > height - r) {
        const dy = yy - (height - r);
        const dx = Math.sqrt(Math.max(0, r * r - dy * dy));
        return [-dx + 1, dx - 1];
      }
      return [-hw + 1, hw - 1];
    };
    if (solid) L.liquid.push(...renderGranules(tw, height - 24, height - 2, theme, 2.5, 4.2));
    if (liq > 0.02) {
      const yTop = height * (1 - Math.min(0.85, liq));
      L.liquid.push(...renderLiquidRegion(tw, yTop, height - 1.5, theme, { inset: 2.2, tint: theme.liquidTint1 }));
    }
    if (plate) {
      const py = height * 0.56;
      L.glass_detail.push(elLine(-hw + 1.5, py, hw - 1.5, py, sc, 2.0, "3,2.5"));
      L.liquid.push(...renderGranules(tw, py - 14, py - 1.5, theme, 2.5, 4.0));
    }

    return finalizePart(
      "test_tube",
      L,
      { mouth: [0, 0], clamp_mid: [0, height * 0.32], body_mid: [0, height * 0.55], bottom: [0, height], sidearm_tip: armTip },
      [-hw - (sidearm === "left" ? 26 : 3), -2, hw + (sidearm === "right" ? 26 : 3), height + 2],
      x,
      y,
      tilt
    );
  }

  // 7. 锥形瓶
  function buildConicalFlask(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const bw = Number(p.base_width ?? 88), height = Number(p.height ?? 114);
    const nw = Number(p.neck_width ?? 24), nh = Number(p.neck_height ?? 28);
    const liq = Number(p.liquid_level ?? 0.32);
    const hb = bw / 2, hn = nw / 2, topY = -height, shoulderY = topY + nh, r = 7;

    const d =
      `M ${fmt(-hn - 2.8)},${fmt(topY)} Q ${fmt(-hn)},${fmt(topY + 1.5)} ${fmt(-hn)},${fmt(topY + 5)} ` +
      `L ${fmt(-hn)},${fmt(shoulderY)} L ${fmt(-hb + 1)},${fmt(-r)} Q ${fmt(-hb)},0 ${fmt(-hb + r)},0 ` +
      `L ${fmt(hb - r)},0 Q ${fmt(hb)},0 ${fmt(hb - 1)},${fmt(-r)} L ${fmt(hn)},${fmt(shoulderY)} ` +
      `L ${fmt(hn)},${fmt(topY + 5)} Q ${fmt(hn)},${fmt(topY + 1.5)} ${fmt(hn + 2.8)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    let yLiq = 0;
    if (liq > 0.02) {
      yLiq = -height * Math.min(0.68, liq);
      const cw = (yy) => {
        if (yy <= shoulderY) return [-hn + 1, hn - 1];
        const t = Math.max(0, Math.min(1, (yy - shoulderY) / Math.max(1, -r - shoulderY)));
        let half = hn + (hb - 1 - hn) * t;
        if (yy > -r) half -= (yy + r) * 0.4;
        return [-half + 1.2, half - 1.2];
      };
      L.liquid.push(...renderLiquidRegion(cw, yLiq, -1.5, theme, { tint: theme.liquidTint1 }));
    }

    return finalizePart(
      "conical_flask",
      L,
      { base_center: [0, 0], mouth: [0, topY], neck_mid: [0, topY + nh * 0.5], liquid_surface: [0, yLiq] },
      [-hb - 2, topY - 2, hb + 2, 2],
      x,
      y
    );
  }

  // 8/9/10. 圆底烧瓶 / 平底烧瓶 / 蒸馏烧瓶 (平底烧瓶1:1复刻参考图3：平直颈口+圆润平底过渡+波浪液面+可选瓶塞)
  function buildSphericalFlask(partType, x, y, theme, p = {}, flatBottom = false, sidearm = false) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const bulbR = Number(p.bulb_r ?? 40);
    const neckW = Number(p.neck_w ?? (flatBottom ? 18 : 22));
    const neckH = Number(p.neck_h ?? (sidearm ? 54 : (flatBottom ? 44 : 42)));
    const sidearmSide = p.sidearm_side || "right";
    const liq = Number(p.liquid_level ?? 0.35);
    const inverted = Boolean(p.inverted);
    const fountain = Boolean(p.fountain);
    const withStopper = Boolean(p.with_stopper);

    const hn = neckW / 2;
    let cy = -bulbR;
    let sy = cy - Math.sqrt(Math.max(1, bulbR * bulbR - hn * hn));
    let topY = sy - neckH;

    let bulbD;
    if (flatBottom) {
      // Exact circular sphere smoothly rounded at bottom into clean flat base (图3 平底烧瓶)
      const cornerHalf = bulbR * 0.44;
      const flatHalf = cornerHalf - 5.5;
      const by = -bulbR + Math.sqrt(Math.max(4, bulbR * bulbR - cornerHalf * cornerHalf));
      cy -= by; sy -= by; topY -= by;
      const arcPtY = cy + Math.sqrt(Math.max(4, bulbR * bulbR - cornerHalf * cornerHalf));
      bulbD =
        `M ${fmt(-hn)},${fmt(sy)} ` +
        `A ${fmt(bulbR)} ${fmt(bulbR)} 0 0 0 ${fmt(-cornerHalf)},${fmt(arcPtY)} ` +
        `Q ${fmt(-cornerHalf + 1.5)},0 ${fmt(-flatHalf)},0 L ${fmt(flatHalf)},0 ` +
        `Q ${fmt(cornerHalf - 1.5)},0 ${fmt(cornerHalf)},${fmt(arcPtY)} ` +
        `A ${fmt(bulbR)} ${fmt(bulbR)} 0 0 0 ${fmt(hn)},${fmt(sy)}`;
    } else {
      bulbD = `M ${fmt(-hn)},${fmt(sy)} A ${fmt(bulbR)} ${fmt(bulbR)} 0 1 0 ${fmt(hn)},${fmt(sy)}`;
    }
    const neckD =
      `M ${fmt(-hn - 2.6)},${fmt(topY)} Q ${fmt(-hn)},${fmt(topY + 1.5)} ${fmt(-hn)},${fmt(topY + 5)} L ${fmt(-hn)},${fmt(sy)} ` +
      `M ${fmt(hn)},${fmt(sy)} L ${fmt(hn)},${fmt(topY + 5)} Q ${fmt(hn)},${fmt(topY + 1.5)} ${fmt(hn + 2.6)},${fmt(topY)}`;
    L.glass_body.push(elPath(bulbD, sc, sm, theme.glassFill));
    L.glass_body.push(elPath(neckD, sc, sm, theme.glassFill));
    if (flatBottom && !withStopper) {
      L.glass_detail.push(elLine(-hn - 2.2, topY, hn + 2.2, topY, sc, 1.1));
      L.glass_detail.push(elLine(-hn + 0.6, topY + 3.5, hn - 0.6, topY + 3.5, sc, 0.75, null));
    }
    if (withStopper) {
      L.glass_detail.push(
        elPolygon([[-hn + 1, topY + 8], [hn - 1, topY + 8], [hn + 0.5, topY - 4], [-hn - 0.5, topY - 4]], sc, 1.25, theme.stopperFill),
        elLine(-hn - 0.5, topY - 4, hn + 0.5, topY - 4, sc, 1.2),
        elLine(-hn + 0.5, topY + 2, hn - 0.5, topY + 2, sc, 0.9)
      );
    }

    const saY = topY + neckH * 0.45;
    let saTip = [hn, saY];
    if (sidearm) {
      const sdir = sidearmSide === "right" ? 1 : -1;
      const sx0 = sdir * hn, ex = sx0 + sdir * 38, ey = saY + 16;
      L.glass_body.push(elLine(sx0, saY - 2.5, sx0, saY + 3.5, theme.occlusionFill, 2.4));
      L.glass_body.push(elLine(sx0, saY - 2.6, ex, ey - 2.6, sc, sm));
      L.glass_body.push(elLine(sx0, saY + 2.8, ex - sdir * 2, ey + 2.8, sc, sm));
      saTip = [ex - sdir, ey];
    }

    let yLiq = 0;
    if (liq > 0.02 && !inverted) {
      yLiq = -bulbR * 2 * Math.min(0.7, liq);
      const sw = (yy) => {
        if (yy < sy) return [-hn + 1, hn - 1];
        const dy = yy - cy;
        const dx = Math.sqrt(Math.max(0, bulbR * bulbR - dy * dy));
        return [-dx + 1.2, dx - 1.2];
      };
      L.liquid.push(...renderLiquidRegion(sw, yLiq, -1.8, theme, { tint: theme.liquidTint1, wavyTop: flatBottom }));
    }
    if (fountain) {
      // Fountain spray curves inside flask (drawn in local upright coords before 180 flip -> goes toward dome)
      L.glass_detail.push(elPath(`M 0,${fmt(sy + 4)} L 0,${fmt(cy - 6)}`, sc, 1.1, "none", { dasharray: "3,2" }));
      L.glass_detail.push(elPath(`M 0,${fmt(cy - 6)} Q ${fmt(-14)},${fmt(cy - 18)} ${fmt(-22)},${fmt(cy + 8)}`, sc, 1.0, "none", { dasharray: "3,2" }));
      L.glass_detail.push(elPath(`M 0,${fmt(cy - 6)} Q ${fmt(14)},${fmt(cy - 18)} ${fmt(22)},${fmt(cy + 8)}`, sc, 1.0, "none", { dasharray: "3,2" }));
      L.glass_detail.push(elPath(`M 0,${fmt(cy - 6)} Q ${fmt(-7)},${fmt(cy - 22)} ${fmt(-11)},${fmt(cy + 14)}`, sc, 0.9, "none", { dasharray: "2,2" }));
      L.glass_detail.push(elPath(`M 0,${fmt(cy - 6)} Q ${fmt(7)},${fmt(cy - 22)} ${fmt(11)},${fmt(cy + 14)}`, sc, 0.9, "none", { dasharray: "2,2" }));
    }

    const anchors = {
      base_center: [0, 0],
      mouth: [0, topY],
      neck_mid: [0, (topY + sy) / 2],
      bulb_center: [0, cy],
      liquid_surface: [0, yLiq],
    };
    let xmax = bulbR + 2;
    if (sidearm) {
      anchors.sidearm_level = [0, saY];
      anchors.sidearm_tip = saTip;
      xmax = Math.max(xmax, Math.abs(saTip[0]) + 4);
    }
    return finalizePart(partType, L, anchors, [-bulbR - 2, topY - 2, xmax, 2], x, y, inverted ? 180 : 0);
  }

  // 11. 蒸发皿
  function buildEvaporatingDish(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 78), height = Number(p.height ?? 28), liq = Number(p.liquid_level ?? 0.45);
    const hw = width / 2;
    const d =
      `M ${fmt(-hw - 3)},${fmt(-height)} Q ${fmt(-hw + 4)},${fmt(-height + 2)} ${fmt(-hw * 0.88)},${fmt(-height * 0.45)} ` +
      `Q ${fmt(-hw * 0.5)},0 0,0 Q ${fmt(hw * 0.5)},0 ${fmt(hw * 0.88)},${fmt(-height * 0.45)} ` +
      `Q ${fmt(hw - 4)},${fmt(-height + 2)} ${fmt(hw + 3)},${fmt(-height)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    if (liq > 0.05) {
      const yLiq = -height * Math.min(0.75, liq);
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => {
            const t = Math.max(0, Math.min(1, -yy / height));
            const half = hw * 0.85 * Math.sqrt(t);
            return [-half + 1.5, half - 1.5];
          },
          yLiq,
          -2,
          theme,
          { tint: theme.liquidTint1 }
        )
      );
    }
    return finalizePart("evaporating_dish", L, { base_center: [0, 0], top_center: [0, -height], interior: [0, -height * 0.4] }, [-hw - 4, -height - 2, hw + 4, 2], x, y);
  }

  // 12. 坩埚
  function buildCrucible(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const width = Number(p.width ?? 46), height = Number(p.height ?? 42), withLid = Boolean(p.with_lid);
    const hw = width / 2, bhw = hw * 0.52;
    L.glass_body.push(elPath(`M ${fmt(-hw - 2)},${fmt(-height)} L ${fmt(-bhw)},0 L ${fmt(bhw)},0 L ${fmt(hw + 2)},${fmt(-height)} Z`, sc, sm, theme.standFill));
    let topY = -height;
    if (withLid) {
      L.glass_detail.push(elPath(`M ${fmt(-hw - 4)},${fmt(-height - 1)} Q 0,${fmt(-height - 10)} ${fmt(hw + 4)},${fmt(-height - 1)} Z`, sc, sm, theme.occlusionFill));
      L.glass_detail.push(elCircle(0, -height - 9, 3, sc, st, theme.occlusionFill));
      topY = -height - 12;
    }
    return finalizePart("crucible", L, { base_center: [0, 0], top_center: [0, topY] }, [-hw - 5, topY - 2, hw + 5, 2], x, y);
  }

  // 13. 分液漏斗 (梨形 / 球形，支持倾斜与水平液面重绘)
  function buildSeparatoryFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const shape = p.shape || "pear";
    const withStopper = p.with_stopper !== false;
    const stopcockOpen = Boolean(p.stopcock_open);
    const liq = Number(p.liquid_level ?? 0.32);
    const twoLayers = p.two_layers !== false;
    const ifaceFrac = Number(p.interface_frac ?? 0.60);
    const stemLen = Number(p.stem_length ?? 56);
    const tilt = Number(p.tilt_deg ?? 0);

    const neckTop = -62, neckBot = shape === "spherical" ? -40 : -48, neckHw = 6.5, maxHw = shape === "spherical" ? 26 : 29, coneBot = 54, stemHw = 3.2;
    const bodyHw = (yy) => {
      if (yy <= neckBot) return neckHw;
      if (shape === "spherical") {
        const cy = -14, r = 26;
        const dy = yy - cy;
        if (Math.abs(dy) < r) {
          return Math.max(stemHw, Math.sqrt(r * r - dy * dy));
        }
        if (yy > cy + r && yy <= coneBot) {
          const t = (yy - (cy + r)) / Math.max(1, coneBot - (cy + r));
          return Math.max(stemHw, 14 * (1 - t) + stemHw * t);
        }
        return stemHw;
      }
      if (yy <= -18) return neckHw + (maxHw - neckHw) * Math.sin(((yy - neckBot) / 30) * Math.PI * 0.5);
      if (yy <= 0) return maxHw - 3.5 * Math.pow((yy + 18) / 18, 1.4);
      if (yy <= coneBot) return 25.5 * (1 - yy / coneBot) + stemHw * (yy / coneBot);
      return stemHw;
    };

    const stopcockY = coneBot + 10;
    const stemEnd = stopcockY + stemLen;

    let bodyD =
      `M ${fmt(-neckHw - 2.2)},${fmt(neckTop)} Q ${fmt(-neckHw)},${fmt(neckTop + 1.5)} ${fmt(-neckHw)},${fmt(neckTop + 4)} L ${fmt(-neckHw)},${fmt(neckBot)} `;
    if (shape === "spherical") {
      bodyD += `C -26,-36 -26,-20 -26,-14 C -26,4 -13,15 ${fmt(-stemHw)},${fmt(coneBot)} `;
    } else {
      bodyD += `C -19,-42 -29,-34 -29,-18 C -29,-8 -26.5,-3 -25.5,0 L ${fmt(-stemHw)},${fmt(coneBot)} `;
    }
    bodyD += `L ${fmt(-stemHw)},${fmt(stemEnd - 4)} L ${fmt(stemHw)},${fmt(stemEnd)} L ${fmt(stemHw)},${fmt(coneBot)} `;
    if (shape === "spherical") {
      bodyD += `C 13,15 26,4 26,-14 C 26,-20 26,-36 ${fmt(neckHw)},${fmt(neckBot)} `;
    } else {
      bodyD += `L 25.5,0 C 26.5,-3 29,-8 29,-18 C 29,-34 19,-42 ${fmt(neckHw)},${fmt(neckBot)} `;
    }
    bodyD += `L ${fmt(neckHw)},${fmt(neckTop + 4)} Q ${fmt(neckHw)},${fmt(neckTop + 1.5)} ${fmt(neckHw + 2.2)},${fmt(neckTop)}`;
    L.glass_body.push(elPath(bodyD, sc, sm, theme.glassFill));

    let topY = neckTop;
    if (withStopper) {
      const sd =
        `M ${fmt(-neckHw - 1.5)},${fmt(neckTop)} L ${fmt(-neckHw - 2.5)},${fmt(neckTop - 4.5)} L -3.2,${fmt(neckTop - 5.5)} ` +
        `L -3.0,${fmt(neckTop - 8.5)} A 4.2 4.2 0 1 1 3.0,${fmt(neckTop - 8.5)} L 3.2,${fmt(neckTop - 5.5)} ` +
        `L ${fmt(neckHw + 2.5)},${fmt(neckTop - 4.5)} L ${fmt(neckHw + 1.5)},${fmt(neckTop)} Z`;
      L.glass_detail.push(elPath(sd, sc, sm, theme.stopperFill));
      topY = neckTop - 16;
    }

    const yLiqStart = neckBot + (coneBot - neckBot) * Math.max(0.15, Math.min(0.85, liq));
    const yLiqEnd = coneBot - 4;
    const fw = (yy) => {
      const h = bodyHw(yy);
      return [-h + 1.2, h - 1.2];
    };

    let yMid = yLiqStart, lowerMidY = (yLiqStart + yLiqEnd) * 0.5;
    if (liq < 0.92) {
      if (Math.abs(tilt) > 0.5) {
        // Horizontal liquid surface when tilted
        const samples = 24;
        const leftPts = [], rightPts = [];
        for (let i = 0; i <= samples; i++) {
          const yy = neckBot + 6 + (yLiqEnd - (neckBot + 6)) * (i / samples);
          const [xl, xr] = fw(yy);
          leftPts.push([xl, yy]);
          rightPts.push([xr, yy]);
        }
        const chamberPoly = leftPts.concat(rightPts.reverse());
        L.liquid.push(...renderTiltedLiquid(chamberPoly, tilt, liq, theme, { fromTop: true, rowStep: 4.8, inset: 2.2, tint: theme.liquidTint1 }));
      } else if (twoLayers) {
        yMid = neckBot + (coneBot - neckBot) * Math.max(liq + 0.12, Math.min(0.82, ifaceFrac));
        L.liquid.push(...renderLiquidRegion(fw, yLiqStart, yMid, theme, { rowStep: 4.8, inset: 2.4, drawTopSurface: true, drawBottomSurface: true, tint: theme.liquidTint1 }));
        L.liquid.push(...renderLiquidRegion(fw, yMid, yLiqEnd, theme, { rowStep: 4.8, inset: 2.4, drawTopSurface: false, tint: theme.liquidTint2 }));
        lowerMidY = (yMid + yLiqEnd) * 0.48;
      } else {
        L.liquid.push(...renderLiquidRegion(fw, yLiqStart, yLiqEnd, theme, { rowStep: 4.8, inset: 2.4, drawTopSurface: true, tint: theme.liquidTint1 }));
      }
    }

    L.glass_detail.push(elRect(-5, stopcockY - 5.5, 10, 11, sc, sm, theme.occlusionFill, 1.2));
    if (stopcockOpen) {
      L.glass_detail.push(elRect(-2, stopcockY - 10, 4, 20, sc, st, theme.occlusionFill, 1));
    } else {
      L.glass_detail.push(elRect(-14.5, stopcockY - 2.2, 24, 4.4, sc, st, theme.occlusionFill));
      L.glass_detail.push(elEllipse(-15.5, stopcockY, 2.8, 5.2, sc, sm, theme.occlusionFill));
      L.glass_detail.push(elRect(8.5, stopcockY - 1.6, 3, 3.2, sc, st, sc));
    }

    return finalizePart(
      "separatory_funnel",
      L,
      {
        top: [0, topY],
        neck_top: [0, neckTop],
        clamp_waist: [0, 0],
        upper_liquid_mid: [0, (yLiqStart + yMid) * 0.5],
        lower_liquid_mid: [0, lowerMidY],
        interface: [0, yMid],
        stopcock: [0, stopcockY],
        stem_tip: [stemHw, stemEnd],
        stem_tip_center: [0, stemEnd - 2],
      },
      [-maxHw - 2, topY - 2, maxHw + 2, stemEnd + 2],
      x,
      y,
      tilt
    );
  }

  // 14. 长颈漏斗
  function buildThistleFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const stemLen = Number(p.stem_length ?? 135), liqStem = p.liquid_in_stem !== false;
    const tilt = Number(p.tilt_deg ?? 0);
    const cupHw = 21, cupH = 30, stemHw = 2.8, endY = cupH + stemLen;
    const d =
      `M ${fmt(-cupHw)},0 Q ${fmt(-cupHw + 3)},${fmt(cupH * 0.72)} ${fmt(-stemHw)},${fmt(cupH)} L ${fmt(-stemHw)},${fmt(endY)} ` +
      `L ${fmt(stemHw)},${fmt(endY)} L ${fmt(stemHw)},${fmt(cupH)} Q ${fmt(cupHw - 3)},${fmt(cupH * 0.72)} ${fmt(cupHw)},0 Z`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    if (liqStem) L.liquid.push(elLine(0, endY - 25, 0, endY - 2, sc, 1, "3,3"));
    return finalizePart("thistle_funnel", L, { top: [0, 0], stem_mid: [0, cupH + stemLen * 0.35], stem_tip: [0, endY] }, [-cupHw - 2, -2, cupHw + 2, endY + 2], x, y, tilt);
  }

  // 15. 普通漏斗
  function buildFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const cupW = Number(p.cup_width ?? 54), cupH = Number(p.cup_height ?? 42), stemLen = Number(p.stem_length ?? 52);
    const filterPaper = p.filter_paper !== false;
    const inverted = Boolean(p.inverted);
    const hw = cupW / 2, stemHw = 3, topY = -cupH * 0.55, coneBot = cupH * 0.45, stemEnd = coneBot + stemLen;

    const d =
      `M ${fmt(-hw)},${fmt(topY)} L ${fmt(-stemHw)},${fmt(coneBot)} L ${fmt(-stemHw)},${fmt(stemEnd - 4)} ` +
      `L ${fmt(stemHw)},${fmt(stemEnd)} L ${fmt(stemHw)},${fmt(coneBot)} L ${fmt(hw)},${fmt(topY)} Z`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    if (filterPaper) {
      L.glass_detail.push(elLine(-hw + 3.5, topY + 3.5, hw - 3.5, topY + 3.5, sc, st));
      L.glass_detail.push(elLine(-hw + 3.5, topY + 3.5, -stemHw + 1, coneBot - 4, sc, 0.9, "3,2"));
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => {
            const half = (hw - 4) * (1 - (yy - topY) / cupH) + 1;
            return [-half, half];
          },
          topY + 11,
          coneBot - 5,
          theme,
          { rowStep: 4.5, inset: 2, tint: theme.liquidTint1 }
        )
      );
    }
    return finalizePart(
      "funnel",
      L,
      { top_center: [0, topY], rim_left: [-hw, topY], rim_right: [hw, topY], clamp_waist: [0, 0], stem_tip: [stemHw, stemEnd], stem_tip_center: [0, stemEnd] },
      [-hw - 2, topY - 2, hw + 2, stemEnd + 2],
      x,
      y,
      inverted ? 180 : 0
    );
  }

  // 16. 冷凝管 (1:1 统一教科书规范：磨砂喇叭口 + 圆滑封口平直外夹套 + 弯曲水嘴 + 斜切滴嘴 + 立体双线3D盘管)
  function buildCondenser(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const len = Number(p.length ?? 165), tilt = Number(p.tilt_deg ?? 18), kind = p.kind || "straight";
    const hl = len / 2, jhl = len * 0.34, jr = 12, ir = 3.2;

    // Upper ground-glass joint orientation: in tilt=-90 (+hl is UP), otherwise -hl is UP/INLET
    const topIsPosX = tilt < -45;
    const topSign = topIsPosX ? 1 : -1;
    const botSign = -topSign;

    // Smooth curved outer water jacket wall on top/bottom edges
    const jt1 = `M ${fmt(-hl)},${fmt(-ir)} L ${fmt(-jhl)},${fmt(-ir)} C ${fmt(-jhl + 3)},${fmt(-jr * 0.9)} ${fmt(-jhl + 6)},${fmt(-jr)} ${fmt(-jhl + 11)},${fmt(-jr)} ` +
      `L ${fmt(jhl - 11)},${fmt(-jr)} C ${fmt(jhl - 6)},${fmt(-jr)} ${fmt(jhl - 3)},${fmt(-jr * 0.9)} ${fmt(jhl)},${fmt(-ir)} L ${fmt(hl)},${fmt(-ir)}`;
    const jb1 = `M ${fmt(-hl)},${fmt(ir)} L ${fmt(-jhl)},${fmt(ir)} C ${fmt(-jhl + 3)},${fmt(jr * 0.9)} ${fmt(-jhl + 6)},${fmt(jr)} ${fmt(-jhl + 11)},${fmt(jr)} ` +
      `L ${fmt(jhl - 11)},${fmt(jr)} C ${fmt(jhl - 6)},${fmt(jr)} ${fmt(jhl - 3)},${fmt(jr * 0.9)} ${fmt(jhl)},${fmt(ir)} L ${fmt(hl)},${fmt(ir)}`;
    L.glass_body.push(elPath(jt1, sc, sm), elPath(jb1, sc, sm));

    // Upper flared ground-glass socket rim (磨砂喇叭口)
    const tx0 = topSign * hl, txIn = topSign * (hl - 9), txNeck = topSign * (hl - 13);
    L.glass_body.push(
      elPath(`M ${fmt(txNeck)},${fmt(-ir)} L ${fmt(txIn)},${fmt(-ir - 1.5)} Q ${fmt(tx0 - topSign * 2)},${fmt(-ir - 2.2)} ${fmt(tx0)},${fmt(-ir - 3.6)}`, sc, sm),
      elPath(`M ${fmt(txNeck)},${fmt(ir)} L ${fmt(txIn)},${fmt(ir + 1.5)} Q ${fmt(tx0 - topSign * 2)},${fmt(ir + 2.2)} ${fmt(tx0)},${fmt(ir + 3.6)}`, sc, sm),
      elLine(tx0, -ir - 3.6, tx0, ir + 3.6, sc, 1.25),
      elLine(txIn, -ir - 1.5, txIn, ir + 1.5, sc, 0.9)
    );

    // Lower beveled drip tip (斜切管尖)
    const bx0 = botSign * hl, bxBevel = botSign * (hl - 5);
    L.glass_body.push(elPath(`M ${fmt(bx0)},${fmt(-ir)} L ${fmt(bxBevel)},${fmt(ir)}`, sc, sm));

    if (kind === "coil") {
      // 3D double-walled helical inner coil (双线立体螺旋盘管，先画后圈再用白色内腔前圈交叉遮挡)
      const turns = 11;
      const startX = -jhl + 12;
      const endX = jhl - 12;
      const pitch = (endX - startX) / turns;
      const amp = jr - 4.2;
      const tubeR = 1.6;
      const backPass = [];
      const frontPass = [];

      function buildHelixRibbon(p0, p1, c1, c2) {
        const steps = 10;
        const up = [], lo = [];
        for (let s = 0; s <= steps; s++) {
          const t = s / steps, u = 1 - t;
          const px = u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0];
          const py = u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1];
          const dx = 3 * u * u * (c1[0] - p0[0]) + 6 * u * t * (c2[0] - c1[0]) + 3 * t * t * (p1[0] - c2[0]);
          const dy = 3 * u * u * (c1[1] - p0[1]) + 6 * u * t * (c2[1] - c1[1]) + 3 * t * t * (p1[1] - c2[1]);
          const lenV = Math.hypot(dx, dy) || 1;
          const nx = -dy / lenV * tubeR, ny = dx / lenV * tubeR;
          up.push([px + nx, py + ny]);
          lo.push([px - nx, py - ny]);
        }
        const fillD = `M ${fmt(up[0][0])},${fmt(up[0][1])} ` + up.slice(1).map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ") +
          " " + lo.reverse().map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ") + " Z";
        const edgeA = `M ${fmt(up[0][0])},${fmt(up[0][1])} ` + up.slice(1).map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ");
        const loFwd = [...lo].reverse();
        const edgeB = `M ${fmt(loFwd[0][0])},${fmt(loFwd[0][1])} ` + loFwd.slice(1).map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ");
        return [
          elPath(fillD, "none", 0, theme.occlusionFill || "#ffffff"),
          elPath(edgeA, sc, 1.05, "none"),
          elPath(edgeB, sc, 1.05, "none"),
        ];
      }

      // Entry and exit helical stems inside jacket using same double-walled ribbon style
      backPass.push(...buildHelixRibbon([-jhl + 2, 0], [startX, -amp], [-jhl + 6, 0], [startX - 3, -amp]));
      for (let i = 0; i < turns; i++) {
        const xA = startX + i * pitch;
        const xM = xA + pitch * 0.52;
        const xB = xA + pitch;
        backPass.push(...buildHelixRibbon([xA, -amp], [xM, amp], [xA + pitch * 0.16, -amp], [xM - pitch * 0.16, amp]));
        frontPass.push(...buildHelixRibbon([xM, amp], [xB, -amp], [xM + pitch * 0.16, amp], [xB - pitch * 0.16, -amp]));
      }
      frontPass.push(...buildHelixRibbon([endX, -amp], [jhl - 2, 0], [endX + 3, -amp], [jhl - 6, 0]));
      L.glass_detail.push(...backPass, ...frontPass);
    } else if (kind === "spherical") {
      // Chain of 5 connected spherical bulbs INSIDE straight outer jacket (图4 球形冷凝管)
      const n = 5;
      const startX = -jhl + 9;
      const seg = (jhl * 2 - 18) / n;
      const bulbR = 7.4;
      let dt = `M ${fmt(-hl + 6)},${fmt(-ir)} L ${fmt(startX)},${fmt(-ir)} `;
      let db = `M ${fmt(-hl + 6)},${fmt(ir)} L ${fmt(startX)},${fmt(ir)} `;
      for (let i = 0; i < n; i++) {
        const x0 = startX + i * seg, x1 = x0 + seg;
        dt += `C ${fmt(x0 + seg * 0.16)},${fmt(-bulbR)} ${fmt(x1 - seg * 0.16)},${fmt(-bulbR)} ${fmt(x1)},${fmt(-ir)} `;
        db += `C ${fmt(x0 + seg * 0.16)},${fmt(bulbR)} ${fmt(x1 - seg * 0.16)},${fmt(bulbR)} ${fmt(x1)},${fmt(ir)} `;
      }
      dt += `L ${fmt(hl - 6)},${fmt(-ir)}`;
      db += `L ${fmt(hl - 6)},${fmt(ir)}`;
      L.glass_detail.push(elPath(dt, sc, 1.25));
      L.glass_detail.push(elPath(db, sc, 1.25));
    } else {
      // Straight inner vapor core tube (直形冷凝管)
      L.glass_detail.push(elLine(-hl + 6, -ir, hl - 6, -ir, sc, 1.25));
      L.glass_detail.push(elLine(-hl + 6, ir, hl - 6, ir, sc, 1.25));
    }

    // Curved hose-nozzle water ports (弯曲接水嘴，朝向排水端微微弯折带微扩口)
    const swap = Boolean(p.swap_ports);
    const inX = swap ? -jhl + 17 : jhl - 17;
    const outX = swap ? jhl - 17 : -jhl + 17;
    const portBendDir = topIsPosX ? -1 : 1; // curve gently toward lower end / classic Graham elbow
    function drawCurvedPort(px, sideY, bendDx) {
      const sy0 = sideY * jr;
      const syEnd = sideY * (jr + 13);
      const ex = px + bendDx * 5.5;
      L.glass_detail.push(
        elPath(`M ${fmt(px - 2.3)},${fmt(sy0)} Q ${fmt(px - 2.1)},${fmt(sy0 + sideY * 9)} ${fmt(ex - 2.1)},${fmt(syEnd)}`, sc, sm),
        elPath(`M ${fmt(px + 2.3)},${fmt(sy0)} Q ${fmt(px + 2.1)},${fmt(sy0 + sideY * 9)} ${fmt(ex + 2.1)},${fmt(syEnd)}`, sc, sm),
        elLine(ex - 2.3, syEnd, ex + 2.3, syEnd, sc, 1.1)
      );
      return [ex, syEnd];
    }
    const winPt = drawCurvedPort(inX, 1, portBendDir);
    const woutPt = drawCurvedPort(outX, -1, portBendDir);

    return finalizePart(
      "condenser",
      L,
      { center: [0, 0], inlet: [-hl, 0], outlet: [hl, 0], water_in: winPt, water_out: woutPt },
      [-hl - 2, -jr - 16, hl + 2, jr + 16],
      x,
      y,
      tilt
    );
  }

  // 17. 集气瓶
  function buildGasBottle(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 54), height = Number(p.height ?? 92);
    const inverted = Boolean(p.inverted), withPlate = p.with_glass_plate !== false, liq = Number(p.liquid_level ?? 0);
    const hw = width / 2, nhw = width * 0.28, topY = -height, shoulderY = topY + 18, r = 6;

    const d =
      `M ${fmt(-nhw - 3)},${fmt(topY)} L ${fmt(-nhw)},${fmt(topY + 4)} L ${fmt(-nhw)},${fmt(shoulderY - 6)} ` +
      `Q ${fmt(-hw)},${fmt(shoulderY)} ${fmt(-hw)},${fmt(shoulderY + 10)} L ${fmt(-hw)},${fmt(-r)} ` +
      `Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} ` +
      `L ${fmt(hw)},${fmt(shoulderY + 10)} Q ${fmt(hw)},${fmt(shoulderY)} ${fmt(nhw)},${fmt(shoulderY - 6)} ` +
      `L ${fmt(nhw)},${fmt(topY + 4)} L ${fmt(nhw + 3)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    if (withPlate) L.glass_detail.push(elLine(-nhw - 8, topY - 1.5, nhw + 8, topY - 1.5, sc, sm));
    if (liq > 0.02) {
      if (inverted) {
        const yLiq = topY + height * Math.min(0.75, liq);
        L.liquid.push(
          ...renderLiquidRegion(
            (yy) => (yy < shoulderY ? [-nhw + 1, nhw - 1] : [-hw + 1.2, hw - 1.2]),
            topY + 2,
            yLiq,
            theme,
            { drawTopSurface: false, drawBottomSurface: true, tint: theme.liquidTint1 }
          )
        );
      } else {
        const yLiq = -height * Math.min(0.7, liq);
        L.liquid.push(...renderLiquidRegion(() => [-hw + 1.2, hw - 1.2], yLiq, -1.5, theme, { tint: theme.liquidTint1 }));
      }
    }
    return finalizePart(
      "gas_bottle",
      L,
      { base_center: [0, 0], mouth: [0, topY], inside_bottom: [0, -8], inside_top: [0, topY + 18] },
      [-hw - 4, topY - 4, hw + 4, 2],
      x,
      y,
      inverted ? 180 : 0
    );
  }

  // 18. 洗气瓶
  function buildWashBottle(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 68), height = Number(p.height ?? 104), liq = Number(p.liquid_level ?? 0.45);
    const flow = p.flow || "left_to_right";
    const hw = width / 2, nhw = width * 0.28, topY = -height, shoulderY = topY + 20, r = 7;

    const d =
      `M ${fmt(-nhw - 2.5)},${fmt(topY)} L ${fmt(-nhw)},${fmt(topY + 4)} L ${fmt(-nhw)},${fmt(shoulderY - 6)} ` +
      `Q ${fmt(-hw)},${fmt(shoulderY)} ${fmt(-hw)},${fmt(shoulderY + 10)} L ${fmt(-hw)},${fmt(-r)} ` +
      `Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} ` +
      `L ${fmt(hw)},${fmt(shoulderY + 10)} Q ${fmt(hw)},${fmt(shoulderY)} ${fmt(nhw)},${fmt(shoulderY - 6)} ` +
      `L ${fmt(nhw)},${fmt(topY + 4)} L ${fmt(nhw + 2.5)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    const stTop = topY - 7, stBot = topY + 9;
    L.connectors.push(elPolygon([[-nhw - 1.5, stTop], [nhw + 1.5, stTop], [nhw - 1, stBot], [-nhw + 1, stBot]], sc, sm, theme.rubberFill));

    const inX = flow === "left_to_right" ? -6.5 : 6.5;
    const outX = flow === "left_to_right" ? 6.5 : -6.5;
    const tubeTop = stTop - 14;
    for (const [tx, ty] of [[inX, -10], [outX, shoulderY + 4]]) {
      L.connectors.push(elRect(tx - 2.2, tubeTop, 4.4, ty - tubeTop, sc, 1.3, theme.occlusionFill));
    }
    const yLiq = -height * Math.min(0.65, liq);
    if (liq > 0.02) L.liquid.push(...renderLiquidRegion(() => [-hw + 1.2, hw - 1.2], yLiq, -1.5, theme, { tint: theme.liquidTint1 }));

    return finalizePart("wash_bottle", L, { base_center: [0, 0], inlet_top: [inX, tubeTop], outlet_top: [outX, tubeTop], liquid_surface: [0, yLiq] }, [-hw - 2, tubeTop - 2, hw + 2, 2], x, y);
  }

  // 19. 水槽
  function buildWaterTrough(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 124), height = Number(p.height ?? 56), wl = Number(p.water_level ?? 0.72);
    const hw = width / 2, topY = -height;
    L.glass_body.push(elPath(`M ${fmt(-hw)},${fmt(topY)} L ${fmt(-hw)},0 L ${fmt(hw)},0 L ${fmt(hw)},${fmt(topY)}`, sc, sm));
    const yWater = -height * wl;
    L.liquid.push(...renderLiquidRegion(() => [-hw + 1.2, hw - 1.2], yWater, -1.5, theme, { rowStep: 6, tint: theme.liquidTint1 }));
    return finalizePart("water_trough", L, { base_center: [0, 0], water_surface: [0, yWater], inside_bottom: [0, -3] }, [-hw - 2, topY - 2, hw + 2, 2], x, y);
  }

  // 20. 球形干燥管
  function buildDryingTube(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const len = Number(p.length ?? 110), tilt = Number(p.tilt_deg ?? 0), filled = p.filled !== false;
    const hl = len / 2;
    const d =
      `M ${fmt(-hl)},-9 L ${fmt(-hl + 22)},-9 C ${fmt(-hl + 34)},-22 6,-22 22,-4.5 L ${fmt(hl)},-3 ` +
      `M ${fmt(-hl)},9 L ${fmt(-hl + 22)},9 C ${fmt(-hl + 34)},22 6,22 22,4.5 L ${fmt(hl)},3`;
    L.glass_body.push(elPath(d, sc, sm));
    L.glass_detail.push(elLine(-hl, -10.5, -hl, 10.5, sc, sm));
    if (filled) L.liquid.push(...renderGranules(() => [-hl + 26, 14], -13, 13, theme, 2, 6));
    return finalizePart("drying_tube", L, { center: [0, 0], wide_inlet: [-hl, 0], narrow_outlet: [hl, 0] }, [-hl - 2, -22, hl + 2, 22], x, y, tilt);
  }

  // 21. U形管 / U形干燥管 (带双侧支管开关)
  function buildUTube(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 64), height = Number(p.height ?? 86), filled = p.filled !== false;
    const sidearms = Boolean(p.sidearms);
    const rOut = width / 2, rIn = rOut - 13, topY = -height, bendCy = -rOut;
    L.glass_body.push(elPath(`M ${fmt(-rOut)},${fmt(topY)} L ${fmt(-rOut)},${fmt(bendCy)} A ${fmt(rOut)} ${fmt(rOut)} 0 0 0 ${fmt(rOut)},${fmt(bendCy)} L ${fmt(rOut)},${fmt(topY)}`, sc, sm));
    L.glass_body.push(elPath(`M ${fmt(-rIn)},${fmt(topY)} L ${fmt(-rIn)},${fmt(bendCy)} A ${fmt(rIn)} ${fmt(rIn)} 0 0 0 ${fmt(rIn)},${fmt(bendCy)} L ${fmt(rIn)},${fmt(topY)}`, sc, sm));
    L.glass_detail.push(elLine(-rOut - 2, topY, -rIn + 2, topY, sc, sm));
    L.glass_detail.push(elLine(rIn - 2, topY, rOut + 2, topY, sc, sm));

    let xmin = -rOut - 3, xmax = rOut + 3;
    const armY = topY + 18;
    if (sidearms) {
      L.glass_body.push(elLine(-rOut, armY - 2.5, -rOut - 16, armY - 2.5, sc, sm));
      L.glass_body.push(elLine(-rOut, armY + 2.5, -rOut - 16, armY + 2.5, sc, sm));
      L.glass_body.push(elLine(rOut, armY - 2.5, rOut + 16, armY - 2.5, sc, sm));
      L.glass_body.push(elLine(rOut, armY + 2.5, rOut + 16, armY + 2.5, sc, sm));
      xmin -= 16; xmax += 16;
    }

    if (filled) {
      for (const sx of [-(rOut + rIn) * 0.5, (rOut + rIn) * 0.5]) {
        L.liquid.push(...renderGranules(() => [sx - 4.5, sx + 4.5], topY + 18, bendCy, theme, 1, 4.5));
      }
    }
    return finalizePart(
      "u_tube",
      L,
      {
        base_center: [0, 0],
        left_mouth: [-(rOut + rIn) * 0.5, topY],
        right_mouth: [(rOut + rIn) * 0.5, topY],
        left_port: [sidearms ? -rOut - 16 : -(rOut + rIn) * 0.5, sidearms ? armY : topY],
        right_port: [sidearms ? rOut + 16 : (rOut + rIn) * 0.5, sidearms ? armY : topY],
      },
      [xmin, topY - 2, xmax, 2],
      x,
      y
    );
  }

  // 22. 滴定管
  function buildBurette(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const kind = p.kind || "acid", height = Number(p.height ?? 168), liq = Number(p.liquid_level ?? 0.65);
    const hw = 4.2, topY = -height * 0.5, botBody = height * 0.34, tipEnd = height * 0.5;
    L.glass_body.push(elPath(`M ${fmt(-hw - 2)},${fmt(topY)} L ${fmt(-hw)},${fmt(topY + 4)} L ${fmt(-hw)},${fmt(botBody)} M ${fmt(hw)},${fmt(botBody)} L ${fmt(hw)},${fmt(topY + 4)} L ${fmt(hw + 2)},${fmt(topY)}`, sc, sm));
    for (let i = 1; i <= 12; i++) {
      const gy = topY + 14 + i * ((botBody - topY - 22) / 13);
      L.glass_detail.push(elLine(-hw, gy, -hw + (i % 5 === 0 ? 4.2 : 2.4), gy, sc, 0.85));
    }
    const yLiq = botBody - (botBody - topY - 12) * Math.min(0.9, liq);
    L.liquid.push(...renderLiquidRegion(() => [-hw + 0.8, hw - 0.8], yLiq, botBody - 2, theme, { rowStep: 7.5, inset: 2.2 }));

    if (kind === "acid") {
      const sy = botBody + 8;
      L.glass_body.push(elLine(-hw, botBody, -2.2, tipEnd - 8, sc, sm));
      L.glass_body.push(elLine(hw, botBody, 2.2, tipEnd - 8, sc, sm));
      L.glass_body.push(elLine(-2.2, tipEnd - 8, -0.9, tipEnd, sc, sm));
      L.glass_body.push(elLine(2.2, tipEnd - 8, 0.9, tipEnd, sc, sm));
      L.glass_detail.push(elRect(-4.5, sy - 4.5, 9, 9, sc, sm, theme.occlusionFill));
      L.glass_detail.push(elRect(-12, sy - 1.8, 20, 3.6, sc, st, theme.occlusionFill));
      L.glass_detail.push(elEllipse(-12.5, sy, 2.2, 4.2, sc, sm, theme.occlusionFill));
    } else {
      const sy = botBody + 9;
      L.connectors.push(elRect(-4.6, botBody, 9.2, 18, sc, sm, theme.rubberFill));
      L.glass_detail.push(elCircle(0, sy, 3.3, sc, st, theme.occlusionFill));
      L.glass_body.push(elLine(-2.6, botBody + 18, -0.9, tipEnd, sc, sm));
      L.glass_body.push(elLine(2.6, botBody + 18, 0.9, tipEnd, sc, sm));
    }
    return finalizePart("burette", L, { top: [0, topY], clamp_mid: [0, 0], tip: [0, tipEnd] }, [-16, topY - 2, 12, tipEnd + 2], x, y);
  }

  // 23. 量筒
  function buildGraduatedCylinder(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 24), height = Number(p.height ?? 128), liq = Number(p.liquid_level ?? 0.45);
    const hw = width / 2, topY = -height;
    L.glass_body.push(elPolygon([[-hw - 7, 0], [hw + 7, 0], [hw + 4, -6], [-hw - 4, -6]], sc, sm, theme.standFill));
    L.glass_body.push(elPath(`M ${fmt(-hw - 4)},${fmt(topY)} Q ${fmt(-hw)},${fmt(topY + 2)} ${fmt(-hw)},${fmt(topY + 6)} L ${fmt(-hw)},-6 L ${fmt(hw)},-6 L ${fmt(hw)},${fmt(topY + 5)} Q ${fmt(hw)},${fmt(topY + 1)} ${fmt(hw + 2)},${fmt(topY)}`, sc, sm));
    for (let i = 1; i <= 10; i++) {
      const gy = -14 - i * ((height - 26) / 10);
      L.glass_detail.push(elLine(-hw, gy, -hw + (i % 5 === 0 ? 6 : 3.2), gy, sc, 0.85));
    }
    const yLiq = -height * Math.min(0.82, liq);
    if (liq > 0.02) L.liquid.push(...renderLiquidRegion(() => [-hw + 1, hw - 1], yLiq, -7, theme, { tint: theme.liquidTint1 }));
    return finalizePart("graduated_cylinder", L, { base_center: [0, 0], top: [0, topY], liquid_surface: [0, yLiq] }, [-hw - 8, topY - 2, hw + 8, 2], x, y);
  }

  // 24. 胶头滴管 (规范胶头颈环与玻璃尖嘴)
  function buildDropper(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const len = Number(p.length ?? 84), bulbTop = -len, bulbBot = -len + 26;
    L.connectors.push(elPath(`M -4.2,${fmt(bulbBot)} L -5.2,${fmt(bulbBot - 13)} C -5.8,${fmt(bulbTop)} 5.8,${fmt(bulbTop)} 5.2,${fmt(bulbBot - 13)} L 4.2,${fmt(bulbBot)} Z`, sc, sm, theme.rubberFill));
    L.glass_detail.push(elLine(-4.8, bulbBot, 4.8, bulbBot, sc, 1.4));
    L.glass_body.push(elPath(`M -3.5,${fmt(bulbBot)} L -3.2,-16 L -0.9,0 L 0.9,0 L 3.2,-16 L 3.5,${fmt(bulbBot)}`, sc, sm));
    return finalizePart("dropper", L, { tip: [0, 0], top: [0, bulbTop] }, [-6, bulbTop - 2, 6, 2], x, y);
  }

  // 25. 温度计 (支持倾斜角度与可选塞环)
  function buildThermometer(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor;
    const len = Number(p.length ?? 125), merc = Number(p.mercury_frac ?? 0.45), topY = -len;
    const tilt = Number(p.tilt_deg ?? 0);
    const withStopper = Boolean(p.with_stopper);
    L.glass_body.push(elRect(-2.4, topY, 4.8, len - 3, sc, 1.2, theme.occlusionFill, 2.2));
    L.glass_detail.push(elCircle(0, 0, 4.2, sc, 1.3, sc));
    const colTop = topY + (len - 10) * (1 - merc);
    L.glass_detail.push(elLine(0, -3, 0, colTop, sc, 1.5));
    for (let i = 1; i <= 8; i++) {
      const ty = topY + 12 + i * ((len - 28) / 9);
      L.glass_detail.push(elLine(-2.4, ty, 0.5, ty, sc, 0.7));
    }
    if (withStopper) {
      const sy = -len * 0.46;
      L.connectors.push(elPolygon([[-8, sy - 7], [8, sy - 7], [6, sy + 7], [-6, sy + 7]], sc, 1.2, theme.rubberFill));
    }
    return finalizePart("thermometer", L, { bulb: [0, 0], stem_mid: [0, -len * 0.46], top: [0, topY] }, [withStopper ? -9 : -5, topY - 2, withStopper ? 9 : 5, 5], x, y, tilt);
  }

  // 26. 玻璃棒
  function buildGlassRod(x, y, theme, p = {}) {
    const L = emptyLayers();
    const len = Number(p.length ?? 120), tilt = Number(p.tilt_deg ?? -28), hl = len / 2;
    L.connectors.push(elRect(-2, -hl, 4, len, theme.strokeColor, 1.2, theme.occlusionFill, 2));
    return finalizePart("glass_rod", L, { center: [0, 0], top: [0, -hl], bottom: [0, hl] }, [-3, -hl - 1, 3, hl + 1], x, y, tilt);
  }

  // 27. 橡皮塞
  function buildRubberStopper(x, y, theme, p = {}) {
    const L = emptyLayers();
    const tw = Number(p.top_width ?? 28), bw = Number(p.bot_width ?? 22), h = Number(p.height ?? 16), tilt = Number(p.tilt_deg ?? 0);
    const ht = tw / 2, hb = bw / 2;
    L.connectors.push(elPolygon([[-ht, -h], [ht, -h], [hb, 0], [-hb, 0]], theme.strokeColor, theme.strokeMain, theme.rubberFill));
    return finalizePart("rubber_stopper", L, { bottom: [0, 0], top: [0, -h], center: [0, -h * 0.5] }, [-ht - 1, -h - 1, ht + 1, 1], x, y, tilt);
  }

  // 28. 启普发生器
  function buildKippGenerator(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const solid = p.solid !== false;
    const liq = Number(p.liquid_level ?? 0.35);

    // Bottom hemisphere + waist + middle bulb + top neck (base_center at (0,0))
    const dBody =
      `M -24,0 L 24,0 Q 38,-6 38,-28 Q 38,-48 20,-54 ` +
      `C 40,-64 42,-104 16,-116 L 16,-132 L -16,-132 L -16,-116 ` +
      `C -42,-104 -40,-64 -20,-54 Q -38,-48 -38,-28 Q -38,-6 -24,0 Z`;
    L.glass_body.push(elPath(dBody, sc, sm, theme.glassFill));

    // Top spherical funnel inserted down into bottom bulb
    const dFunnel =
      `M -12,-132 C -34,-142 -36,-184 -10,-196 L -10,-206 L 10,-206 L 10,-196 ` +
      `C 36,-184 34,-142 12,-132 L 4,-120 L 4,-14 L -4,-14 L -4,-120 Z`;
    L.glass_detail.push(elPath(dFunnel, sc, sm, theme.occlusionFill));
    // Rubber gasket at neck
    L.connectors.push(elRect(-16, -135, 32, 6, sc, st, theme.rubberFill));
    // Perforated baffle at waist
    L.glass_detail.push(elLine(-19, -54, 19, -54, sc, st, "4,3"));

    // Solid particles in middle bulb
    if (solid) {
      L.liquid.push(...renderGranules(() => [-26, 26], -92, -57, theme, 2, 7.5));
    }
    // Liquid in bottom reservoir
    if (liq > 0.05) {
      const yLiq = -46 * Math.min(0.85, liq);
      L.liquid.push(...renderLiquidRegion(() => [-33, 33], yLiq, -4, theme, { tint: theme.liquidTint1 }));
    }

    // Side outlet with stopcock at right of middle bulb
    L.connectors.push(elRect(37, -86, 28, 4.5, sc, st, theme.occlusionFill));
    L.glass_detail.push(elRect(48, -90, 8, 12, sc, st, theme.occlusionFill));
    L.glass_detail.push(elLine(52, -94, 52, -74, sc, sm));

    return finalizePart(
      "kipp_generator",
      L,
      { base_center: [0, 0], top: [0, -206], outlet: [65, -83.8] },
      [-42, -208, 68, 2],
      x,
      y
    );
  }

  // 29. 水浴加热烧杯 (水浴锅)
  function buildWaterBath(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 108), height = Number(p.height ?? 92), wl = Number(p.water_level ?? 0.65);
    const hw = width / 2, topY = -height, r = 8;
    const d =
      `M ${fmt(-hw - 5)},${fmt(topY)} Q ${fmt(-hw)},${fmt(topY + 2)} ${fmt(-hw)},${fmt(topY + 8)} ` +
      `L ${fmt(-hw)},${fmt(-r)} Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 ` +
      `Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} L ${fmt(hw)},${fmt(topY + 6)} Q ${fmt(hw)},${fmt(topY + 1)} ${fmt(hw + 4)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    const yLiq = -height * Math.min(0.85, wl);
    L.liquid.push(...renderLiquidRegion(() => [-hw + 1.5, hw - 1.5], yLiq, -2, theme, { rowStep: 6, tint: theme.liquidTint1 }));
    return finalizePart(
      "water_bath",
      L,
      { base_center: [0, 0], top_center: [0, topY], water_surface: [0, yLiq], inner_center: [0, -height * 0.45] },
      [-hw - 6, topY - 2, hw + 6, 2],
      x,
      y
    );
  }

  // 30. 电流表 / 电源符号 (用于原电池/电解池)
  function buildAmmeter(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const kind = p.kind || "G"; // G | A | V | power
    const r = 18;
    if (kind === "power") {
      // DC power source symbol (long + short plates)
      L.connectors.push(elLine(-26, 0, -5, 0, sc, sm));
      L.connectors.push(elLine(-5, -14, -5, 14, sc, 1.8));
      L.connectors.push(elLine(5, -8, 5, 8, sc, 2.6));
      L.connectors.push(elLine(5, 0, 26, 0, sc, sm));
      L.annotations.push(global.ChemSVG.formatChemicalText("+", -13, -12, theme, "middle", 13));
      L.annotations.push(global.ChemSVG.formatChemicalText("-", 13, -12, theme, "middle", 14));
    } else {
      L.connectors.push(elLine(-r - 12, 0, -r, 0, sc, sm));
      L.connectors.push(elLine(r, 0, r + 12, 0, sc, sm));
      L.glass_body.push(elCircle(0, 0, r, sc, sm, theme.occlusionFill));
      L.annotations.push(global.ChemSVG.formatChemicalText(kind, 0, 0, theme, "middle", 16));
    }
    return finalizePart("ammeter", L, { center: [0, 0], left_term: [-r - 12, 0], right_term: [r + 12, 0] }, [-r - 14, -r - 2, r + 14, r + 2], x, y);
  }

  // 31. 电极板 / 石墨棒
  function buildElectrode(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const w = Number(p.width ?? 10), h = Number(p.height ?? 92), filled = p.filled !== false;
    L.connectors.push(elRect(-w / 2, 0, w, h, sc, sm, filled ? theme.rubberFill : theme.occlusionFill, 1));
    // Binding terminal screw on top
    L.glass_detail.push(elCircle(0, -3, 3, sc, 1.2, theme.occlusionFill));
    return finalizePart("electrode", L, { top: [0, -3], mid: [0, h * 0.5], bottom: [0, h] }, [-w / 2 - 2, -6, w / 2 + 2, h + 2], x, y);
  }

  // 32. 止水夹 / 弹簧夹
  function buildPinchClamp(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const tilt = Number(p.tilt_deg ?? 0);
    L.stand_front.push(elRect(-7, -4, 14, 8, sc, sm, theme.occlusionFill, 1.5));
    L.stand_front.push(elLine(-7, -4, -14, -9, sc, sm));
    L.stand_front.push(elLine(-7, 4, -14, 9, sc, sm));
    L.stand_front.push(elCircle(0, 0, 2, sc, 1, sc));
    return finalizePart("pinch_clamp", L, { center: [0, 0] }, [-15, -10, 8, 10], x, y, tilt);
  }

  // 33. 气流 / 液流方向箭头
  function buildGasArrow(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const len = Number(p.length ?? 36), tilt = Number(p.tilt_deg ?? 0);
    const hl = len / 2;
    L.annotations.push(elLine(-hl, 0, hl - 2, 0, sc, sm));
    L.annotations.push(elPolygon([[hl, 0], [hl - 8, -4.5], [hl - 6, 0], [hl - 8, 4.5]], sc, 1.1, sc));
    return finalizePart("gas_arrow", L, { center: [0, 0], start: [-hl, 0], tip: [hl, 0] }, [-hl - 2, -6, hl + 2, 6], x, y, tilt);
  }

  // 34. 上升气泡群
  function buildBubbles(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor;
    const count = Number(p.count ?? 4);
    const coords = [
      [0, 0, 2.0],
      [-4, -8, 2.5],
      [3, -15, 2.8],
      [-2, -24, 3.2],
      [4, -32, 2.4],
    ].slice(0, Math.max(2, Math.min(5, count)));
    for (const [bx, by, br] of coords) {
      L.glass_detail.push(elCircle(bx, by, br, sc, 1.1, theme.occlusionFill));
    }
    return finalizePart("bubbles", L, { bottom: [0, 2], center: [0, -14] }, [-8, -36, 8, 4], x, y);
  }

  const BUILDERS = {
    retort_stand: buildRetortStand,
    alcohol_lamp: buildAlcoholLamp,
    tripod: buildTripod,
    wire_gauze: buildWireGauze,
    beaker: buildBeaker,
    test_tube: buildTestTube,
    conical_flask: buildConicalFlask,
    round_flask: (x, y, t, p) => buildSphericalFlask("round_flask", x, y, t, p, false, false),
    flat_flask: (x, y, t, p) => buildSphericalFlask("flat_flask", x, y, t, p, true, false),
    distillation_flask: (x, y, t, p) => buildSphericalFlask("distillation_flask", x, y, t, p, false, true),
    evaporating_dish: buildEvaporatingDish,
    crucible: buildCrucible,
    separatory_funnel: buildSeparatoryFunnel,
    thistle_funnel: buildThistleFunnel,
    funnel: buildFunnel,
    condenser: buildCondenser,
    gas_bottle: buildGasBottle,
    wash_bottle: buildWashBottle,
    water_trough: buildWaterTrough,
    drying_tube: buildDryingTube,
    u_tube: buildUTube,
    burette: buildBurette,
    graduated_cylinder: buildGraduatedCylinder,
    dropper: buildDropper,
    thermometer: buildThermometer,
    glass_rod: buildGlassRod,
    rubber_stopper: buildRubberStopper,
    kipp_generator: buildKippGenerator,
    water_bath: buildWaterBath,
    ammeter: buildAmmeter,
    electrode: buildElectrode,
    pinch_clamp: buildPinchClamp,
    gas_arrow: buildGasArrow,
    bubbles: buildBubbles,
  };

  // Catalog metadata & inspector parameter schemas
  const CATALOG = [
    {
      category: "夹持与加热支架",
      items: [
        {
          type: "retort_stand", label: "铁架台", defaults: { base_width: 176, rod_height: 246, rod_side: "left", attachments: [{ type: "ring", y: -145, reach: 96, ring_width: 52 }] },
          schema: [
            { key: "base_width", label: "底座宽度", type: "range", min: 100, max: 260, step: 4 },
            { key: "rod_height", label: "立柱高度", type: "range", min: 140, max: 320, step: 4 },
            { key: "rod_side", label: "立柱方向", type: "select", options: [["left", "左侧"], ["right", "右侧"]] },
          ],
        },
        {
          type: "alcohol_lamp", label: "酒精灯", defaults: { lit: true, with_cap: true, liquid_level: 0.55, scale: 1.0 },
          schema: [
            { key: "lit", label: "点燃火焰", type: "boolean" },
            { key: "with_cap", label: "显示灯帽", type: "boolean" },
            { key: "liquid_level", label: "酒精液面", type: "range", min: 0.2, max: 0.75, step: 0.05 },
            { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.3, step: 0.05 },
          ],
        },
        {
          type: "tripod", label: "三脚架", defaults: { width: 96, height: 84 },
          schema: [
            { key: "width", label: "宽度", type: "range", min: 64, max: 140, step: 4 },
            { key: "height", label: "高度", type: "range", min: 60, max: 120, step: 4 },
          ],
        },
        {
          type: "wire_gauze", label: "石棉网", defaults: { width: 84 },
          schema: [{ key: "width", label: "宽度", type: "range", min: 56, max: 130, step: 4 }],
        },
      ],
    },
    {
      category: "容器与反应",
      items: [
        {
          type: "beaker", label: "烧杯", defaults: { width: 82, height: 94, spout: "left", liquid_level: 0.22, graduations: false },
          schema: [
            { key: "width", label: "杯宽", type: "range", min: 52, max: 130, step: 2 },
            { key: "height", label: "杯高", type: "range", min: 60, max: 140, step: 2 },
            { key: "spout", label: "倾嘴方向", type: "select", options: [["left", "左侧"], ["right", "右侧"]] },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.85, step: 0.05 },
            { key: "graduations", label: "显示刻度", type: "boolean" },
          ],
        },
        {
          type: "test_tube", label: "试管", defaults: { width: 22, height: 118, tilt_deg: 0, liquid_level: 0.35, solid_bottom: false, perforated_plate: false, sidearm: "none" },
          schema: [
            { key: "tilt_deg", label: "倾斜角度", type: "range", min: -180, max: 180, step: 2 },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.8, step: 0.05 },
            { key: "solid_bottom", label: "底部固体", type: "boolean" },
            { key: "perforated_plate", label: "多孔隔板+固体", type: "boolean" },
            { key: "sidearm", label: "具支管方向", type: "select", options: [["none", "无支管"], ["right", "右支管"], ["left", "左支管"]] },
            { key: "height", label: "管长", type: "range", min: 80, max: 160, step: 4 },
          ],
        },
        {
          type: "conical_flask", label: "锥形瓶", defaults: { base_width: 88, height: 114, liquid_level: 0.32 },
          schema: [
            { key: "base_width", label: "底宽", type: "range", min: 60, max: 120, step: 2 },
            { key: "height", label: "瓶高", type: "range", min: 80, max: 150, step: 2 },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.65, step: 0.05 },
          ],
        },
        {
          type: "round_flask", label: "圆底烧瓶", defaults: { bulb_r: 40, neck_h: 42, liquid_level: 0.35, inverted: false, fountain: false },
          schema: [
            { key: "bulb_r", label: "球部半径", type: "range", min: 26, max: 54, step: 2 },
            { key: "neck_h", label: "瓶颈高度", type: "range", min: 26, max: 70, step: 2 },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.68, step: 0.05 },
            { key: "inverted", label: "倒置喷泉口", type: "boolean" },
            { key: "fountain", label: "喷泉喷射效果", type: "boolean" },
          ],
        },
        {
          type: "flat_flask", label: "平底烧瓶", defaults: { bulb_r: 40, neck_w: 18, neck_h: 44, liquid_level: 0.35, with_stopper: false },
          schema: [
            { key: "bulb_r", label: "球部半径", type: "range", min: 26, max: 54, step: 2 },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.68, step: 0.05 },
            { key: "with_stopper", label: "顶部瓶塞", type: "boolean" },
          ],
        },
        {
          type: "distillation_flask", label: "蒸馏烧瓶", defaults: { bulb_r: 36, neck_h: 56, sidearm_side: "right", liquid_level: 0.42 },
          schema: [
            { key: "bulb_r", label: "球部半径", type: "range", min: 26, max: 52, step: 2 },
            { key: "sidearm_side", label: "支管方向", type: "select", options: [["right", "右侧"], ["left", "左侧"]] },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.68, step: 0.05 },
          ],
        },
        {
          type: "evaporating_dish", label: "蒸发皿", defaults: { width: 78, height: 28, liquid_level: 0.45 },
          schema: [
            { key: "width", label: "直径", type: "range", min: 54, max: 110, step: 2 },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.7, step: 0.05 },
          ],
        },
        {
          type: "crucible", label: "坩埚", defaults: { width: 46, height: 42, with_lid: false },
          schema: [{ key: "with_lid", label: "加坩埚盖", type: "boolean" }],
        },
      ],
    },
    {
      category: "漏斗与分离",
      items: [
        {
          type: "separatory_funnel", label: "梨形分液漏斗", defaults: { shape: "pear", with_stopper: true, stopcock_open: false, liquid_level: 0.32, two_layers: true, interface_frac: 0.60, stem_length: 56, tilt_deg: 0 },
          schema: [
            { key: "shape", label: "器身形状", type: "select", options: [["pear", "梨形"], ["spherical", "球形"]] },
            { key: "with_stopper", label: "顶部玻璃塞", type: "boolean" },
            { key: "stopcock_open", label: "活塞打开", type: "boolean" },
            { key: "liquid_level", label: "上液面位置", type: "range", min: 0.15, max: 0.92, step: 0.03 },
            { key: "two_layers", label: "液体分层", type: "boolean" },
            { key: "interface_frac", label: "分层线位置", type: "range", min: 0.35, max: 0.82, step: 0.03 },
            { key: "stem_length", label: "长颈长度", type: "range", min: 26, max: 84, step: 2 },
            { key: "tilt_deg", label: "倾斜角度", type: "range", min: -90, max: 90, step: 2 },
          ],
        },
        {
          type: "separatory_funnel", label: "球形分液漏斗", defaults: { shape: "spherical", with_stopper: true, stopcock_open: false, liquid_level: 0.38, two_layers: false, interface_frac: 0.60, stem_length: 56, tilt_deg: 0 },
        },
        {
          type: "thistle_funnel", label: "长颈漏斗", defaults: { stem_length: 135, liquid_in_stem: true, tilt_deg: 0 },
          schema: [
            { key: "stem_length", label: "颈长", type: "range", min: 70, max: 200, step: 5 },
            { key: "liquid_in_stem", label: "颈内液柱", type: "boolean" },
            { key: "tilt_deg", label: "倾斜角度", type: "range", min: -90, max: 90, step: 2 },
          ],
        },
        {
          type: "funnel", label: "普通漏斗", defaults: { cup_width: 54, cup_height: 42, stem_length: 52, filter_paper: true, inverted: false },
          schema: [
            { key: "filter_paper", label: "滤纸与滤液", type: "boolean" },
            { key: "inverted", label: "倒扣防倒吸", type: "boolean" },
            { key: "stem_length", label: "颈长", type: "range", min: 26, max: 80, step: 2 },
          ],
        },
        {
          type: "condenser", label: "直形冷凝管", defaults: { length: 160, tilt_deg: 18, kind: "straight", swap_ports: false },
          schema: [
            { key: "kind", label: "管型", type: "select", options: [["straight", "直形"], ["spherical", "球形"], ["coil", "蛇形 (回流)"]] },
            { key: "length", label: "长度", type: "range", min: 110, max: 220, step: 5 },
            { key: "tilt_deg", label: "倾斜角度", type: "range", min: -90, max: 90, step: 2 },
            { key: "swap_ports", label: "对调水口上下", type: "boolean" },
          ],
        },
        {
          type: "condenser", label: "球形冷凝管", defaults: { length: 160, tilt_deg: -90, kind: "spherical", swap_ports: true },
        },
        {
          type: "condenser", label: "蛇形冷凝管", defaults: { length: 160, tilt_deg: -90, kind: "coil", swap_ports: true },
        },
      ],
    },
    {
      category: "集气洗气干燥",
      items: [
        {
          type: "gas_bottle", label: "集气瓶", defaults: { width: 54, height: 92, inverted: false, with_glass_plate: true, liquid_level: 0 },
          schema: [
            { key: "inverted", label: "倒扣放置", type: "boolean" },
            { key: "with_glass_plate", label: "盖毛玻璃片", type: "boolean" },
            { key: "liquid_level", label: "瓶内液面", type: "range", min: 0, max: 0.7, step: 0.05 },
          ],
        },
        {
          type: "wash_bottle", label: "洗气瓶", defaults: { width: 68, height: 104, liquid_level: 0.45, flow: "left_to_right" },
          schema: [
            { key: "flow", label: "长进短出方向", type: "select", options: [["left_to_right", "左进右出"], ["right_to_left", "右进左出"]] },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.65, step: 0.05 },
          ],
        },
        {
          type: "water_trough", label: "水槽", defaults: { width: 124, height: 56, water_level: 0.72 },
          schema: [
            { key: "width", label: "槽宽", type: "range", min: 80, max: 190, step: 4 },
            { key: "water_level", label: "水面高度", type: "range", min: 0.3, max: 0.88, step: 0.04 },
          ],
        },
        {
          type: "drying_tube", label: "球形干燥管", defaults: { length: 110, tilt_deg: 0, filled: true },
          schema: [
            { key: "tilt_deg", label: "旋转角度", type: "range", min: -180, max: 180, step: 5 },
            { key: "filled", label: "填充干燥剂", type: "boolean" },
          ],
        },
        {
          type: "u_tube", label: "U 形管", defaults: { width: 64, height: 86, filled: true, sidearms: false },
          schema: [
            { key: "filled", label: "填充颗粒", type: "boolean" },
            { key: "sidearms", label: "双侧支管 (干燥管)", type: "boolean" },
            { key: "height", label: "高度", type: "range", min: 60, max: 120, step: 4 },
          ],
        },
      ],
    },
    {
      category: "计量与滴定",
      items: [
        {
          type: "burette", label: "滴定管", defaults: { kind: "acid", height: 168, liquid_level: 0.65 },
          schema: [
            { key: "kind", label: "类型", type: "select", options: [["acid", "酸式 (玻璃塞)"], ["alkali", "碱式 (胶管球)"]] },
            { key: "liquid_level", label: "液面高度", type: "range", min: 0.1, max: 0.9, step: 0.05 },
          ],
        },
        {
          type: "graduated_cylinder", label: "量筒", defaults: { width: 24, height: 128, liquid_level: 0.45 },
          schema: [{ key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.8, step: 0.05 }],
        },
        {
          type: "dropper", label: "胶头滴管", defaults: { length: 84 },
          schema: [{ key: "length", label: "长度", type: "range", min: 60, max: 115, step: 4 }],
        },
      ],
    },
    {
      category: "辅助部件",
      items: [
        {
          type: "thermometer", label: "温度计", defaults: { length: 125, mercury_frac: 0.45, tilt_deg: 0, with_stopper: false },
          schema: [
            { key: "length", label: "长度", type: "range", min: 80, max: 170, step: 5 },
            { key: "mercury_frac", label: "液柱高度", type: "range", min: 0.15, max: 0.85, step: 0.05 },
            { key: "tilt_deg", label: "倾斜角度", type: "range", min: -90, max: 90, step: 2 },
            { key: "with_stopper", label: "带橡皮塞", type: "boolean" },
          ],
        },
        {
          type: "glass_rod", label: "玻璃棒", defaults: { length: 120, tilt_deg: -28 },
          schema: [
            { key: "length", label: "长度", type: "range", min: 70, max: 170, step: 4 },
            { key: "tilt_deg", label: "倾斜角度", type: "range", min: -90, max: 90, step: 2 },
          ],
        },
        {
          type: "rubber_stopper", label: "橡皮塞", defaults: { top_width: 28, bot_width: 22, height: 16, tilt_deg: 0 },
          schema: [
            { key: "top_width", label: "顶宽", type: "range", min: 16, max: 42, step: 2 },
            { key: "bot_width", label: "底宽", type: "range", min: 12, max: 36, step: 2 },
            { key: "tilt_deg", label: "旋转角度", type: "range", min: -180, max: 180, step: 5 },
          ],
        },
        {
          type: "pinch_clamp", label: "止水夹", defaults: { tilt_deg: 0 },
          schema: [{ key: "tilt_deg", label: "角度", type: "range", min: -180, max: 180, step: 15 }],
        },
        {
          type: "gas_arrow", label: "气流箭头", defaults: { length: 36, tilt_deg: 0 },
          schema: [
            { key: "length", label: "长度", type: "range", min: 20, max: 70, step: 4 },
            { key: "tilt_deg", label: "方向角", type: "range", min: -180, max: 180, step: 15 },
          ],
        },
        {
          type: "bubbles", label: "气泡群", defaults: { count: 4 },
          schema: [{ key: "count", label: "气泡数量", type: "range", min: 2, max: 5, step: 1 }],
        },
      ],
    },
    {
      category: "特殊反应与电化学",
      items: [
        {
          type: "kipp_generator", label: "启普发生器", defaults: { solid: true, liquid_level: 0.35 },
          schema: [
            { key: "solid", label: "块状固体", type: "boolean" },
            { key: "liquid_level", label: "酸液高度", type: "range", min: 0, max: 0.8, step: 0.05 },
          ],
        },
        {
          type: "water_bath", label: "水浴锅", defaults: { width: 108, height: 92, water_level: 0.65 },
          schema: [
            { key: "width", label: "杯宽", type: "range", min: 76, max: 150, step: 4 },
            { key: "water_level", label: "水浴液面", type: "range", min: 0.25, max: 0.85, step: 0.05 },
          ],
        },
        {
          type: "electrode", label: "电极板/棒", defaults: { width: 10, height: 92, filled: true },
          schema: [
            { key: "width", label: "极板宽度", type: "range", min: 6, max: 18, step: 2 },
            { key: "height", label: "高度", type: "range", min: 56, max: 120, step: 4 },
            { key: "filled", label: "实心阴影", type: "boolean" },
          ],
        },
        {
          type: "ammeter", label: "电流计/电源", defaults: { kind: "G" },
          schema: [{ key: "kind", label: "仪表/电源", type: "select", options: [["G", "灵敏电流计 G"], ["A", "电流表 A"], ["V", "电压表 V"], ["power", "直流电源 +/-"]] }],
        },
      ],
    },
  ];

  const META_BY_TYPE = {};
  for (const cat of CATALOG) {
    for (const it of cat.items) {
      if (!META_BY_TYPE[it.type]) META_BY_TYPE[it.type] = it;
    }
  }

  function createApparatus(type, x = 0, y = 0, theme, params = {}) {
    const fn = BUILDERS[type];
    if (!fn) throw new Error(`Unknown apparatus: ${type}`);
    const merged = Object.assign({}, (META_BY_TYPE[type] && META_BY_TYPE[type].defaults) || {}, params);
    return fn(x, y, theme, merged);
  }

  function registerItems(categoryName, items, builders) {
    Object.assign(BUILDERS, builders);
    let cat = CATALOG.find((c) => c.category === categoryName);
    if (!cat) {
      cat = { category: categoryName, items: [] };
      CATALOG.push(cat);
    }
    for (const it of items) {
      cat.items.push(it);
      if (!META_BY_TYPE[it.type]) META_BY_TYPE[it.type] = it;
    }
  }

  global.ChemApparatus = {
    CATALOG,
    META_BY_TYPE,
    createApparatus,
    registerItems,
    emptyLayers,
    finalizePart,
    renderTiltedLiquid,
  };
})(window);
