(function (global) {
  "use strict";

  const {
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
    formatChemicalText,
  } = global.ChemSVG;

  const { registerItems, emptyLayers, finalizePart } = global.ChemApparatus;

  // 1. 泥三角 (架在三脚架上灼烧坩埚)
  function buildClayTriangle(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 76);
    const hw = width / 2;
    const h = width * 0.24;
    // Perspective flat iron triangle frame + three thick porcelain sleeves
    L.stand_back.push(elPolygon([[-hw, 0], [hw, 0], [0, -h]], sc, 1.5, "none"));
    // Clay sleeves along the 3 sides
    const sleeves = [
      [[-hw * 0.68, 0], [hw * 0.68, 0]],
      [[-hw * 0.78, -h * 0.22], [-hw * 0.2, -h * 0.8]],
      [[hw * 0.78, -h * 0.22], [hw * 0.2, -h * 0.8]],
    ];
    for (const [a, b] of sleeves) {
      L.stand_front.push(elLine(a[0], a[1], b[0], b[1], sc, 5.2));
      L.stand_front.push(elLine(a[0], a[1], b[0], b[1], "#ffffff", 2.8));
    }
    return finalizePart("clay_triangle", L, { center: [0, -h * 0.4], top: [0, -h], bottom: [0, 0] }, [-hw - 4, -h - 4, hw + 4, 4], x, y, 0);
  }

  // 2. 磁力加热搅拌器
  function buildMagneticStirrer(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const width = Number(p.width ?? 108);
    const hw = width / 2;
    const bodyH = 34;
    const plateH = 7;
    const heating = p.heating_on !== false;
    const stirBar = p.with_stir_bar !== false;

    // Chassis trapezoid/box
    const bodyD = `M ${fmt(-hw)},0 L ${fmt(-hw + 4)},${fmt(-bodyH)} L ${fmt(hw - 4)},${fmt(-bodyH)} L ${fmt(hw)},0 Z`;
    L.stand_back.push(elPath(bodyD, sc, sm, theme.standFill));
    // Hotplate top disc
    const pw = width * 0.72;
    L.stand_front.push(elRect(-pw / 2, -bodyH - plateH, pw, plateH, sc, sm, theme.standMetalFill, 1.5, 1.5));
    // Knobs & heating indicator
    L.stand_front.push(elCircle(-hw * 0.45, -bodyH * 0.48, 5.5, sc, st, "#ffffff"));
    L.stand_front.push(elLine(-hw * 0.45, -bodyH * 0.48, -hw * 0.45 + 3, -bodyH * 0.48 - 3, sc, st));
    L.stand_front.push(elCircle(hw * 0.45, -bodyH * 0.48, 5.5, sc, st, "#ffffff"));
    L.stand_front.push(elLine(hw * 0.45, -bodyH * 0.48, hw * 0.45 + 3, -bodyH * 0.48 - 3, sc, st));
    if (heating) {
      L.stand_front.push(elCircle(0, -bodyH * 0.48, 2.5, sc, st, theme.name === "slide-tint" ? "#ef4444" : sc));
      L.annotations.push(elLine(-pw * 0.25, -bodyH - plateH - 3, -pw * 0.22, -bodyH - plateH - 7, sc, st));
      L.annotations.push(elLine(0, -bodyH - plateH - 3, 2, -bodyH - plateH - 8, sc, st));
      L.annotations.push(elLine(pw * 0.25, -bodyH - plateH - 3, pw * 0.28, -bodyH - plateH - 7, sc, st));
    }
    if (stirBar) {
      L.glass_detail.push(elRect(-7, -bodyH - plateH - 11, 14, 4.2, sc, 1.1, "#ffffff", 2, 2));
    }

    return finalizePart(
      "magnetic_stirrer",
      L,
      { base_center: [0, 0], top_surface: [0, -bodyH - plateH] },
      [-hw - 2, -bodyH - plateH - 14, hw + 2, 2],
      x,
      y,
      0
    );
  }

  // 3. 三颈烧瓶 (三口烧瓶)
  function buildThreeNeckFlask(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const br = Number(p.bulb_r ?? 44);
    const liq = Number(p.liquid_level ?? 0.36);
    const stoppers = Boolean(p.side_stoppers);
    const stirBar = Boolean(p.with_stir_bar);
    const cy = -br;
    const nw = 18, nhw = nw / 2;
    const neckTop = cy - br - 32;
    const snLen = 28, snw = 13, snhw = snw / 2;
    const angL = -Math.PI * 0.72, angR = -Math.PI * 0.28;

    // Bulb + center neck + 2 side necks outline using clean overlapped shapes
    L.glass_body.push(elCircle(0, cy, br, sc, sm, theme.glassFill));

    const mouthPos = (ang, len) => [Math.cos(ang) * (br + len), cy + Math.sin(ang) * (br + len)];
    const lm = mouthPos(angL, snLen);
    const rm = mouthPos(angR, snLen);

    // Side necks
    for (const [ang, mpt] of [[angL, lm], [angR, rm]]) {
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const nx = -uy, ny = ux;
      const rootD = br - 4;
      const r1 = [ux * rootD + nx * snhw, cy + uy * rootD + ny * snhw];
      const r2 = [ux * rootD - nx * snhw, cy + uy * rootD - ny * snhw];
      const t1 = [mpt[0] + nx * snhw, mpt[1] + ny * snhw];
      const t2 = [mpt[0] - nx * snhw, mpt[1] - ny * snhw];
      const rim1 = [mpt[0] + nx * (snhw + 2.5), mpt[1] + ny * (snhw + 2.5)];
      const rim2 = [mpt[0] - nx * (snhw + 2.5), mpt[1] - ny * (snhw + 2.5)];
      const nd = `M ${fmt(r1[0])},${fmt(r1[1])} L ${fmt(t1[0])},${fmt(t1[1])} L ${fmt(rim1[0])},${fmt(rim1[1])} M ${fmt(r2[0])},${fmt(r2[1])} L ${fmt(t2[0])},${fmt(t2[1])} L ${fmt(rim2[0])},${fmt(rim2[1])}`;
      L.glass_body.push(elPolygon([r1, t1, t2, r2], "none", 0, theme.occlusionFill));
      L.glass_body.push(elPath(nd, sc, sm));
      if (stoppers) {
        L.connectors.push(
          elPolygon(
            [
              [mpt[0] + nx * (snhw + 1), mpt[1] + ny * (snhw + 1) + uy * 4],
              [mpt[0] - nx * (snhw + 1), mpt[1] - ny * (snhw + 1) + uy * 4],
              [mpt[0] - nx * (snhw - 1.5), mpt[1] - ny * (snhw - 1.5) - uy * 6],
              [mpt[0] + nx * (snhw - 1.5), mpt[1] + ny * (snhw - 1.5) - uy * 6],
            ],
            sc,
            sm,
            theme.rubberFill
          )
        );
      }
    }

    // Center neck
    const nRootY = cy - Math.sqrt(Math.max(0, br * br - nhw * nhw));
    L.glass_body.push(elRect(-nhw, neckTop, nw, nRootY - neckTop + 4, "none", 0, theme.occlusionFill));
    L.glass_body.push(
      elPath(
        `M ${fmt(-nhw - 2.5)},${fmt(neckTop)} Q ${fmt(-nhw)},${fmt(neckTop + 2)} ${fmt(-nhw)},${fmt(neckTop + 6)} L ${fmt(-nhw)},${fmt(nRootY + 2)} ` +
        `M ${fmt(nhw + 2.5)},${fmt(neckTop)} Q ${fmt(nhw)},${fmt(neckTop + 2)} ${fmt(nhw)},${fmt(neckTop + 6)} L ${fmt(nhw)},${fmt(nRootY + 2)}`,
        sc,
        sm
      )
    );

    if (liq > 0.02) {
      const yTop = -2 * br * Math.min(0.68, liq);
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => {
            const dy = yy - cy;
            const dx = Math.sqrt(Math.max(0, br * br - dy * dy));
            return [-dx + 1.2, dx - 1.2];
          },
          yTop,
          -1.5,
          theme,
          { tint: theme.liquidTint1 }
        )
      );
    }
    if (stirBar) {
      L.glass_detail.push(elRect(-8, -8, 16, 4.5, sc, 1.1, "#ffffff", 2, 2));
    }

    return finalizePart(
      "three_neck_flask",
      L,
      { base_center: [0, 0], bulb_center: [0, cy], center_mouth: [0, neckTop], left_mouth: lm, right_mouth: rm },
      [-br - 24, neckTop - 8, br + 24, 2],
      x,
      y,
      0
    );
  }

  // 4. 硬质玻璃管 (+ 瓷舟 / 固体堆)
  function buildHardGlassTube(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 170);
    const radius = Number(p.radius ?? 11);
    const tilt = Number(p.tilt_deg ?? 0);
    const withBoat = p.with_boat !== false;
    const solidPile = p.solid_pile !== false;
    const hw = width / 2;

    L.glass_body.push(elRect(-hw, -radius, width, radius * 2, "none", 0, theme.glassFill));
    // Open cylinder lines with slight flared ends
    L.glass_body.push(
      elPath(`M ${fmt(-hw - 3)},${fmt(-radius - 2)} Q ${fmt(-hw)},${fmt(-radius)} ${fmt(-hw + 3)},${fmt(-radius)} L ${fmt(hw - 3)},${fmt(-radius)} Q ${fmt(hw)},${fmt(-radius)} ${fmt(hw + 3)},${fmt(-radius - 2)}`, sc, sm),
      elPath(`M ${fmt(-hw - 3)},${fmt(radius + 2)} Q ${fmt(-hw)},${fmt(radius)} ${fmt(-hw + 3)},${fmt(radius)} L ${fmt(hw - 3)},${fmt(radius)} Q ${fmt(hw)},${fmt(radius)} ${fmt(hw + 3)},${fmt(radius + 2)}`, sc, sm)
    );

    if (withBoat) {
      const bw = Math.min(54, width * 0.36);
      const boatD = `M ${fmt(-bw / 2)},${fmt(radius - 6)} L ${fmt(bw / 2)},${fmt(radius - 6)} L ${fmt(bw / 2 - 6)},${fmt(radius - 1)} L ${fmt(-bw / 2 + 6)},${fmt(radius - 1)} Z`;
      L.glass_detail.push(elPath(boatD, sc, 1.2, "#ffffff"));
      if (solidPile) {
        L.liquid.push(...renderGranules(() => [-bw * 0.34, bw * 0.34], radius - 10, radius - 6, theme, 1.5, 4.0));
      }
    } else if (solidPile) {
      L.liquid.push(...renderGranules(() => [-22, 22], radius - 8, radius - 1.5, theme, 2.0, 4.2));
    }

    return finalizePart(
      "hard_glass_tube",
      L,
      { center: [0, 0], left_mouth: [-hw, 0], right_mouth: [hw, 0], bottom_mid: [0, radius] },
      [-hw - 4, -radius - 4, hw + 4, radius + 4],
      x,
      y,
      tilt
    );
  }

  // 5. 吸滤瓶 / 抽滤瓶
  function buildSuctionFlask(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const bw = Number(p.base_width ?? 92), height = Number(p.height ?? 116);
    const liq = Number(p.liquid_level ?? 0.25);
    const side = p.sidearm_side || "right";
    const hb = bw / 2, nhw = 13, neckY = -height + 30, topY = -height;

    const d =
      `M ${fmt(-nhw - 3)},${fmt(topY)} Q ${fmt(-nhw)},${fmt(topY + 3)} ${fmt(-nhw)},${fmt(topY + 8)} L ${fmt(-nhw)},${fmt(neckY)} ` +
      `L ${fmt(-hb + 4)},${fmt(-8)} Q ${fmt(-hb - 2)},0 ${fmt(-hb + 8)},0 L ${fmt(hb - 8)},0 Q ${fmt(hb + 2)},0 ${fmt(hb - 4)},${fmt(-8)} ` +
      `L ${fmt(nhw)},${fmt(neckY)} L ${fmt(nhw)},${fmt(topY + 8)} Q ${fmt(nhw)},${fmt(topY + 3)} ${fmt(nhw + 3)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    // Side vacuum nozzle near upper neck
    const dir = side === "right" ? 1 : -1;
    const ay = neckY - 8;
    L.glass_body.push(
      elLine(dir * nhw, ay - 2.6, dir * (nhw + 26), ay - 2.6, sc, sm),
      elLine(dir * nhw, ay + 2.6, dir * (nhw + 26), ay + 2.6, sc, sm)
    );
    L.glass_detail.push(elCircle(dir * (nhw + 26), ay, 2.2, sc, 1.0, "#ffffff"));

    if (liq > 0.02) {
      const yTop = -height * Math.min(0.6, liq);
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => {
            const t = Math.max(0, Math.min(1, (yy - (-height + 30)) / (height - 34)));
            const hw = nhw + (hb - 4 - nhw) * t;
            return [-hw + 2, hw - 2];
          },
          yTop,
          -1.5,
          theme,
          { tint: theme.liquidTint1 }
        )
      );
    }

    return finalizePart(
      "suction_flask",
      L,
      { base_center: [0, 0], mouth: [0, topY], vacuum_port: [dir * (nhw + 26), ay] },
      [-hb - (side === "left" ? 28 : 2), topY - 2, hb + (side === "right" ? 28 : 2), 2],
      x,
      y,
      0
    );
  }

  // 6. 恒压滴液漏斗 (带平衡气压支管)
  function buildConstantPressureFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const w = Number(p.width ?? 36), bodyH = Number(p.body_height ?? 74);
    const stemLen = Number(p.stem_length ?? 46);
    const liq = Number(p.liquid_level ?? 0.45);
    const open = Boolean(p.stopcock_open);
    const stopper = p.with_stopper !== false;
    const hw = w / 2;
    const yBodyBot = -12, yBodyTop = yBodyBot - bodyH;
    const yNeckTop = yBodyTop - 18;

    // Cylindrical body with tapered bottom
    const d =
      `M ${fmt(-8)},${fmt(yNeckTop)} L ${fmt(-8)},${fmt(yBodyTop + 6)} Q ${fmt(-hw)},${fmt(yBodyTop + 12)} ${fmt(-hw)},${fmt(yBodyTop + 20)} ` +
      `L ${fmt(-hw)},${fmt(yBodyBot - 16)} Q ${fmt(-hw)},${fmt(yBodyBot - 6)} ${fmt(-3.2)},${fmt(yBodyBot)} L ${fmt(-3.2)},${fmt(stemLen)} ` +
      `L ${fmt(3.2)},${fmt(stemLen - 5)} L ${fmt(3.2)},${fmt(yBodyBot)} Q ${fmt(hw)},${fmt(yBodyBot - 6)} ${fmt(hw)},${fmt(yBodyBot - 16)} ` +
      `L ${fmt(hw)},${fmt(yBodyTop + 20)} Q ${fmt(hw)},${fmt(yBodyTop + 12)} ${fmt(8)},${fmt(yBodyTop + 6)} L ${fmt(8)},${fmt(yNeckTop)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    // Pressure-equalizing external bypass side tube (right side)
    const bx = hw + 10;
    const topJoinY = yBodyTop + 14;
    const botJoinY = 18;
    const pipeD =
      `M ${fmt(hw - 1)},${fmt(topJoinY - 2.4)} L ${fmt(bx)},${fmt(topJoinY - 2.4)} Q ${fmt(bx + 2.4)},${fmt(topJoinY - 2.4)} ${fmt(bx + 2.4)},${fmt(topJoinY)} ` +
      `L ${fmt(bx + 2.4)},${fmt(botJoinY)} Q ${fmt(bx + 2.4)},${fmt(botJoinY + 2.4)} ${fmt(bx)},${fmt(botJoinY + 2.4)} L 3.2,${fmt(botJoinY + 2.4)} ` +
      `M ${fmt(hw)},${fmt(topJoinY + 2.4)} L ${fmt(bx - 2.4)},${fmt(topJoinY + 2.4)} L ${fmt(bx - 2.4)},${fmt(botJoinY - 2.4)} L 3.2,${fmt(botJoinY - 2.4)}`;
    L.glass_body.push(elPath(pipeD, sc, 1.35, theme.occlusionFill));

    if (stopper) {
      L.glass_detail.push(elPolygon([[-8, yNeckTop + 4], [8, yNeckTop + 4], [6.5, yNeckTop - 7], [-6.5, yNeckTop - 7]], sc, sm, theme.glassFill));
      L.glass_detail.push(elCircle(0, yNeckTop - 10, 4.2, sc, sm, theme.glassFill));
    }

    // Stopcock at y=0
    L.glass_detail.push(elRect(-8.5, -2.8, 17, 5.6, sc, 1.2, theme.occlusionFill, 1.5, 1.5));
    if (open) {
      L.glass_detail.push(elRect(-2.2, -9, 4.4, 18, sc, 1.2, "#ffffff", 1, 1));
    } else {
      L.glass_detail.push(elLine(-11, 0, -5, 0, sc, 2.4));
      L.glass_detail.push(elCircle(-11, 0, 2.2, sc, 1.0, "#ffffff"));
    }

    if (liq > 0.04) {
      const yTop = yBodyBot - 10 - (bodyH - 22) * Math.min(0.92, liq);
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => (yy > yBodyBot - 14 ? [-hw * 0.55, hw * 0.55] : [-hw + 1.5, hw - 1.5]),
          yTop,
          yBodyBot - 2,
          theme,
          { tint: theme.liquidTint1 }
        )
      );
    }

    return finalizePart(
      "constant_pressure_funnel",
      L,
      { top_center: [0, yNeckTop], stopcock: [0, 0], stem_tip_center: [0, stemLen], bypass_mid: [bx, (topJoinY + botJoinY) * 0.5] },
      [-hw - 2, yNeckTop - 16, bx + 6, stemLen + 2],
      x,
      y,
      0
    );
  }

  // 7. 尾接管 / 牛角管
  function buildVacuumAdapter(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const vacuumArm = p.with_vacuum_arm !== false;
    const tilt = Number(p.tilt_deg ?? 0);

    // Angled receiver adapter: inlet top-left (-28, -22) bending down into outlet (12, 34)
    const outerD = `M -30,-24 L -10,-8 Q 8,6 10,20 L 10,38 L 16,38 L 16,18 Q 14,1 -4,-14 L -24,-30 Z`;
    L.glass_body.push(elPath(outerD, sc, sm, theme.glassFill));
    // Ground joint collar at inlet
    L.glass_detail.push(elLine(-31, -23, -23, -31, sc, sm));
    if (vacuumArm) {
      // Side vacuum port pointing right-up
      L.glass_body.push(elLine(7, -3, 28, -14, sc, sm));
      L.glass_body.push(elLine(10, 2, 31, -9, sc, sm));
    }

    return finalizePart(
      "vacuum_adapter",
      L,
      { center: [0, 0], inlet: [-27, -27], outlet: [13, 38], vacuum_port: [29.5, -11.5] },
      [-34, -34, 34, 40],
      x,
      y,
      tilt
    );
  }

  // 8. 布氏漏斗
  function buildBuchnerFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const w = Number(p.cup_width ?? 54), cupH = Number(p.cup_height ?? 32), stemLen = Number(p.stem_length ?? 42);
    const withSolid = Boolean(p.with_solid);
    const hw = w / 2;
    const yPlate = -16, yTop = yPlate - cupH;

    // Porcelain cup + cone + beveled stem
    const d =
      `M ${fmt(-hw)},${fmt(yTop)} L ${fmt(-hw)},${fmt(yPlate)} L ${fmt(-3.5)},0 L ${fmt(-3.5)},${fmt(stemLen)} ` +
      `L ${fmt(3.5)},${fmt(stemLen - 5)} L ${fmt(3.5)},0 L ${fmt(hw)},${fmt(yPlate)} L ${fmt(hw)},${fmt(yTop)} Z`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    // Perforated plate inside
    L.glass_detail.push(elLine(-hw + 2, yPlate - 2, hw - 2, yPlate - 2, sc, 1.3, "4,3"));
    if (withSolid) {
      L.liquid.push(...renderGranules(() => [-hw + 3, hw - 3], yPlate - 11, yPlate - 3, theme, 2.0, 4.4));
    }
    // Rubber filter adapter ring around waist
    L.connectors.push(elPolygon([[-12, -8], [12, -8], [9, 6], [-9, 6]], sc, 1.3, theme.rubberFill));

    return finalizePart(
      "buchner_funnel",
      L,
      { top_center: [0, yTop], collar: [0, 0], stem_tip_center: [0, stemLen] },
      [-hw - 2, yTop - 2, hw + 2, stemLen + 2],
      x,
      y,
      0
    );
  }

  // 9. 量气管与水准管 (U 形测气体体积)
  function buildGasBurette(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const span = Number(p.span ?? 66);
    const height = Number(p.height ?? 142);
    const lLvl = Number(p.left_level ?? 0.48);
    const rLvl = Number(p.right_level ?? 0.62);
    const lx = -span / 2, rx = span / 2;
    const topY = -height;
    const tw = 7.5;

    // Left graduated gas tube
    L.glass_body.push(elRect(lx - tw, topY, tw * 2, height - 18, sc, sm, theme.glassFill));
    for (let i = 1; i <= 7; i++) {
      const gy = topY + (height - 26) * (i / 8);
      L.glass_detail.push(elLine(lx - tw + 1, gy, lx - 1, gy, sc, 0.8));
    }
    // Right open leveling tube / bulb
    L.glass_body.push(elRect(rx - tw, topY + 12, tw * 2, height - 30, sc, sm, theme.glassFill));
    L.glass_body.push(elLine(rx - tw - 2.5, topY + 12, rx + tw + 2.5, topY + 12, sc, sm));

    // Bottom flexible rubber U-connection
    const uD =
      `M ${fmt(lx - 4)},${fmt(height - 18 + topY)} L ${fmt(lx - 4)},${fmt(-6)} Q ${fmt(lx - 4)},8 ${fmt(lx + 10)},8 L ${fmt(rx - 10)},8 Q ${fmt(rx + 4)},8 ${fmt(rx + 4)},${fmt(-6)} L ${fmt(rx + 4)},${fmt(height - 18 + topY)} ` +
      `L ${fmt(rx - 4)},${fmt(height - 18 + topY)} L ${fmt(rx - 4)},${fmt(-6)} Q ${fmt(rx - 4)},0 ${fmt(rx - 10)},0 L ${fmt(lx + 10)},0 Q ${fmt(lx + 4)},0 ${fmt(lx + 4)},${fmt(-6)} L ${fmt(lx + 4)},${fmt(height - 18 + topY)} Z`;
    L.connectors.push(elPath(uD, sc, sm, theme.rubberFill));

    // Liquid columns
    const yL = topY + (height - 24) * (1 - Math.min(0.85, Math.max(0.1, lLvl)));
    const yR = topY + 14 + (height - 38) * (1 - Math.min(0.85, Math.max(0.1, rLvl)));
    L.liquid.push(...renderLiquidRegion(() => [lx - tw + 1.2, lx + tw - 1.2], yL, topY + height - 19, theme, { tint: theme.liquidTint1 }));
    L.liquid.push(...renderLiquidRegion(() => [rx - tw + 1.2, rx + tw - 1.2], yR, topY + height - 19, theme, { tint: theme.liquidTint1 }));

    // Top inlet nozzle on left tube
    L.connectors.push(elRect(lx - 5, topY - 12, 10, 12, sc, 1.3, theme.rubberFill));
    L.glass_detail.push(elLine(lx, topY - 22, lx, topY - 12, sc, 3.0));

    return finalizePart(
      "gas_burette",
      L,
      { base_center: [0, 8], gas_inlet: [lx, topY - 22], leveling_mouth: [rx, topY + 12], left_meniscus: [lx, yL], right_meniscus: [rx, yR] },
      [lx - tw - 6, topY - 24, rx + tw + 6, 10],
      x,
      y,
      0
    );
  }

  // 10. 安全防倒吸缓冲瓶
  function buildSafetyBottle(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 64), height = Number(p.height ?? 92);
    const tubeMode = p.tube_mode || "short_short"; // short_short | short_long | long_short
    const liq = Number(p.liquid_level ?? 0);
    const hw = width / 2, nhw = width * 0.30, topY = -height, shoulderY = topY + 18, r = 6;

    const d =
      `M ${fmt(-nhw - 2)},${fmt(topY)} L ${fmt(-nhw)},${fmt(topY + 4)} L ${fmt(-nhw)},${fmt(shoulderY - 5)} ` +
      `Q ${fmt(-hw)},${fmt(shoulderY)} ${fmt(-hw)},${fmt(shoulderY + 9)} L ${fmt(-hw)},${fmt(-r)} ` +
      `Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} ` +
      `L ${fmt(hw)},${fmt(shoulderY + 9)} Q ${fmt(hw)},${fmt(shoulderY)} ${fmt(nhw)},${fmt(shoulderY - 5)} L ${fmt(nhw)},${fmt(topY + 4)} L ${fmt(nhw + 2)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    const stTop = topY - 6, stBot = topY + 8;
    L.connectors.push(elPolygon([[-nhw - 1, stTop], [nhw + 1, stTop], [nhw - 1, stBot], [-nhw + 1, stBot]], sc, sm, theme.rubberFill));

    const tubeTop = stTop - 13;
    const lEnd = tubeMode === "long_short" ? -12 : shoulderY + 6;
    const rEnd = tubeMode === "short_long" ? -12 : shoulderY + 6;
    L.connectors.push(elRect(-8.5, tubeTop, 4.2, lEnd - tubeTop, sc, 1.2, theme.occlusionFill));
    L.connectors.push(elRect(4.3, tubeTop, 4.2, rEnd - tubeTop, sc, 1.2, theme.occlusionFill));

    if (liq > 0.02) {
      const yLiq = -height * Math.min(0.6, liq);
      L.liquid.push(...renderLiquidRegion(() => [-hw + 1.2, hw - 1.2], yLiq, -1.5, theme, { tint: theme.liquidTint1 }));
    }

    return finalizePart("safety_bottle", L, { base_center: [0, 0], left_port: [-6.4, tubeTop], right_port: [6.4, tubeTop] }, [-hw - 2, tubeTop - 2, hw + 2, 2], x, y, 0);
  }

  // 11. 燃烧匙
  function buildCombustionSpoon(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const len = Number(p.length ?? 96);
    const lit = Boolean(p.lit);
    const tilt = Number(p.tilt_deg ?? 0);

    // Wire rod bent into spoon bowl at bottom
    L.glass_detail.push(elLine(0, -len, 0, -4, sc, 2.0));
    L.glass_detail.push(elPath(`M -9,-4 Q 0,8 9,-4 Z`, sc, sm, theme.standMetalFill));
    L.liquid.push(elPath(`M -6,-4 Q 0,-9 6,-4 Z`, sc, 1.0, sc));
    if (lit) {
      L.annotations.push(elPath(`M 0,-7 Q 6,-16 1,-24 Q -5,-16 0,-7 Z`, sc, 1.2, theme.flameFill || "#fde68a"));
    }

    return finalizePart("combustion_spoon", L, { handle_top: [0, -len], cup_center: [0, -2] }, [-12, -len - 4, 12, 8], x, y, tilt);
  }

  // 12. 安全气球
  function buildBalloon(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const state = p.balloon_state || "full"; // full | half | deflated
    const tilt = Number(p.tilt_deg ?? 0);

    if (state === "deflated") {
      L.glass_body.push(elPath(`M -4,0 L -6,-10 Q -8,-28 0,-32 Q 8,-28 6,-10 L 4,0 Z`, sc, sm, theme.glassFill));
    } else if (state === "half") {
      L.glass_body.push(elPath(`M -4,0 L -5,-8 Q -18,-18 -16,-32 Q -14,-46 0,-48 Q 14,-46 16,-32 Q 18,-18 5,-8 L 4,0 Z`, sc, sm, theme.glassFill));
    } else {
      L.glass_body.push(elPath(`M -4,0 L -6,-7 Q -28,-16 -26,-38 Q -24,-60 0,-62 Q 24,-60 26,-38 Q 28,-16 6,-7 L 4,0 Z`, sc, sm, theme.glassFill));
      L.glass_detail.push(elPath(`M -16,-44 Q -10,-52 -2,-54`, sc, 1.0, "none"));
    }
    L.connectors.push(elRect(-5.5, -4, 11, 4, sc, 1.2, theme.rubberFill, 1, 1));

    return finalizePart("balloon", L, { neck: [0, 0], center: [0, -32] }, [-28, -64, 28, 4], x, y, tilt);
  }

  // 13. 容量瓶
  function buildVolumetricFlask(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const br = Number(p.bulb_r ?? 32);
    const liq = Number(p.liquid_level ?? 0.85);
    const volText = String(p.volume_text || "250mL");
    const stopper = p.with_stopper !== false;
    const cy = -br;
    const nhw = 6.5, neckH = 66;
    const yNeckJoin = cy - Math.sqrt(Math.max(0, br * br - nhw * nhw));
    const topY = yNeckJoin - neckH;
    const markY = topY + neckH * 0.44;

    // Flat-bottomed pear-shaped volumetric flask
    const d =
      `M ${fmt(-nhw - 2)},${fmt(topY)} L ${fmt(-nhw)},${fmt(topY + 4)} L ${fmt(-nhw)},${fmt(yNeckJoin)} ` +
      `Q ${fmt(-br)},${fmt(cy - 6)} ${fmt(-br)},${fmt(cy)} Q ${fmt(-br)},${fmt(-2)} ${fmt(-br * 0.55)},0 ` +
      `L ${fmt(br * 0.55)},0 Q ${fmt(br)},${fmt(-2)} ${fmt(br)},${fmt(cy)} ` +
      `Q ${fmt(br)},${fmt(cy - 6)} ${fmt(nhw)},${fmt(yNeckJoin)} L ${fmt(nhw)},${fmt(topY + 4)} L ${fmt(nhw + 2)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    // Engraved volumetric ring mark on neck
    L.glass_detail.push(elLine(-nhw - 2.5, markY, nhw + 2.5, markY, sc, 1.35));

    if (stopper) {
      L.glass_detail.push(elPolygon([[-nhw + 0.5, topY + 3], [nhw - 0.5, topY + 3], [nhw + 2.5, topY - 12], [-nhw - 2.5, topY - 12]], sc, 1.3, theme.glassFill));
    }

    if (liq > 0.02) {
      // Scale liquid_level from bottom (0) up to markY (1.0)
      const yLiq = Math.max(markY, -liq * (-markY));
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => {
            if (yy <= yNeckJoin) return [-nhw + 1, nhw - 1];
            const dy = yy - cy;
            const dx = Math.sqrt(Math.max(0, br * br - dy * dy));
            return [-dx + 1.5, dx - 1.5];
          },
          yLiq,
          -1.5,
          theme,
          { tint: theme.liquidTint1 }
        )
      );
    }

    if (volText) {
      L.annotations.push(
        `<g style="paint-order:stroke;stroke:#ffffff;stroke-width:3.2px;stroke-linejoin:round;">` +
        formatChemicalText(volText, 0, cy + 4, theme, "middle", 11, "central") +
        `</g>`
      );
    }

    return finalizePart("volumetric_flask", L, { base_center: [0, 0], mouth: [0, topY], mark: [0, markY] }, [-br - 3, topY - 14, br + 3, 2], x, y, 0);
  }

  // 14. 注射器 / 针筒
  function buildSyringe(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const len = Number(p.length ?? 92);
    const frac = Number(p.plunger_frac ?? 0.52);
    const tilt = Number(p.tilt_deg ?? 0);
    const bw = 11;
    const tipLen = 16;

    // Tip nozzle pointing left at (-len/2 - tipLen, 0), barrel from -len/2 to +len/2
    const xTip = -len / 2 - tipLen;
    const xBarL = -len / 2, xBarR = len / 2;
    L.glass_body.push(
      elPolygon([[xTip, -2], [xBarL, -3], [xBarL, 3], [xTip, 2]], sc, 1.3, theme.glassFill),
      elRect(xBarL, -bw, len, bw * 2, sc, sm, theme.glassFill),
      elLine(xBarR, -bw - 4, xBarR, bw + 4, sc, 2.2)
    );
    // Graduations
    for (let i = 1; i <= 6; i++) {
      const gx = xBarL + (len * 0.85 * i) / 7;
      L.glass_detail.push(elLine(gx, -bw, gx, -bw + 4.5, sc, 0.9));
    }
    // Plunger gasket & handle extending right
    const px = xBarL + Math.max(8, Math.min(len - 10, len * frac));
    L.connectors.push(elRect(px, -bw + 1.5, 7, (bw - 1.5) * 2, sc, 1.2, theme.rubberFill));
    const handleEnd = px + len * 0.62;
    L.glass_detail.push(elRect(px + 7, -3.5, handleEnd - (px + 7), 7, sc, 1.2, "#ffffff"));
    L.glass_detail.push(elLine(handleEnd, -bw + 1, handleEnd, bw - 1, sc, 2.4));

    return finalizePart("syringe", L, { center: [0, 0], nozzle_tip: [xTip, 0], plunger_end: [handleEnd, 0] }, [xTip - 2, -bw - 6, handleEnd + 3, bw + 6], x, y, tilt);
  }

  // 15. 天平 (电子天平 / 托盘天平)
  function buildBalance(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain, st = theme.strokeThin;
    const kind = p.kind || "electronic";
    const reading = String(p.reading || "12.50 g");

    if (kind === "tray") {
      // 托盘天平
      L.stand_back.push(elRect(-46, -12, 92, 12, sc, sm, theme.standFill, 2, 2));
      L.stand_back.push(elPolygon([[-5, -12], [5, -12], [2.5, -56], [-2.5, -56]], sc, sm, theme.standMetalFill));
      // Beam & center pointer
      L.stand_front.push(elLine(-44, -56, 44, -56, sc, 2.2));
      L.stand_front.push(elLine(0, -56, 0, -32, sc, 1.2));
      L.stand_front.push(elRect(-6, -32, 12, 7, sc, st, "#ffffff"));
      // Left & Right weighing pans
      for (const px of [-42, 42]) {
        L.glass_detail.push(elLine(px, -56, px, -42, sc, 1.2));
        L.stand_front.push(elPath(`M ${fmt(px - 15)},-42 Q ${fmt(px)},-36 ${fmt(px + 15)},-42 Z`, sc, 1.4, theme.standMetalFill));
      }
      return finalizePart("balance", L, { base_center: [0, 0], left_pan: [-42, -43], right_pan: [42, -43] }, [-58, -62, 58, 2], x, y, 0);
    }

    // 电子天平
    L.stand_back.push(elPolygon([[-50, 0], [-44, -28], [44, -28], [50, 0]], sc, sm, theme.standFill));
    L.stand_front.push(elRect(-34, -34, 68, 6, sc, sm, theme.standMetalFill, 1.5, 1.5));
    // Digital LCD screen on front bezel
    L.stand_front.push(elRect(-24, -22, 48, 16, sc, st, "#ffffff", 2, 2));
    L.annotations.push(formatChemicalText(reading, 0, -14, theme, "middle", 10.5, "central"));
    return finalizePart("balance", L, { base_center: [0, 0], pan_top: [0, -34] }, [-52, -38, 52, 2], x, y, 0);
  }

  // 16. 数字化实验传感器 (pH / 压强 / 电导率)
  function buildDigitalSensor(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const kind = p.kind || "pH";
    const len = Number(p.length ?? 96);
    const labelMap = { pH: "pH传感器", pressure: "压强传感器", conductivity: "电导率", temp: "温度传感器" };

    // Slender immersion probe rod
    L.glass_detail.push(elRect(-2.5, -len + 28, 5, len - 28, sc, 1.3, "#ffffff"));
    L.glass_detail.push(elCircle(0, 0, 3.2, sc, 1.2, theme.occlusionFill));
    // Compact sensor head box at top
    const hw = 26, boxH = 28;
    L.stand_front.push(elRect(-hw, -len, hw * 2, boxH, sc, sm, "#ffffff", 4, 4));
    L.annotations.push(formatChemicalText(labelMap[kind] || kind, 0, -len + boxH * 0.5, theme, "middle", 9.5, "central"));
    // Cable tail going up-right
    L.stand_back.push(elPath(`M ${fmt(hw)},${fmt(-len + 10)} Q ${fmt(hw + 22)},${fmt(-len + 6)} ${fmt(hw + 28)},${fmt(-len - 10)}`, sc, 1.4, "none"));

    return finalizePart("digital_sensor", L, { probe_tip: [0, 0], body_center: [0, -len + 14], cable_end: [hw + 28, -len - 10] }, [-hw - 2, -len - 12, hw + 30, 5], x, y, 0);
  }

  // 17. U 形盐桥 (琼脂 KCl)
  function buildSaltBridge(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const span = Number(p.span ?? 76);
    const height = Number(p.height ?? 68);
    const hs = span / 2;
    const w = 4.2;
    const r = 14;

    const outer =
      `M ${fmt(-hs - w)},0 L ${fmt(-hs - w)},${fmt(-height + r)} Q ${fmt(-hs - w)},${fmt(-height - w)} ${fmt(-hs + r)},${fmt(-height - w)} ` +
      `L ${fmt(hs - r)},${fmt(-height - w)} Q ${fmt(hs + w)},${fmt(-height - w)} ${fmt(hs + w)},${fmt(-height + r)} L ${fmt(hs + w)},0 ` +
      `L ${fmt(hs - w)},0 L ${fmt(hs - w)},${fmt(-height + r)} Q ${fmt(hs - w)},${fmt(-height + w)} ${fmt(hs - r)},${fmt(-height + w)} ` +
      `L ${fmt(-hs + r)},${fmt(-height + w)} Q ${fmt(-hs + w)},${fmt(-height + w)} ${fmt(-hs + w)},${fmt(-height + r)} L ${fmt(-hs + w)},0 Z`;
    L.glass_body.push(elPath(outer, sc, sm, theme.name === "slide-tint" ? "#e0f2fe" : "#f1f5f9"));
    L.annotations.push(formatChemicalText("盐桥", 0, -height - 12, theme, "middle", 11.5, "central"));

    return finalizePart("salt_bridge", L, { left_tip: [-hs, 0], right_tip: [hs, 0], top_center: [0, -height] }, [-hs - w - 2, -height - 20, hs + w + 2, 2], x, y, 0);
  }

  // 18. 双室离子交换膜电解槽
  function buildElectrolyticCell(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 150), height = Number(p.height ?? 98);
    const membrane = p.membrane || "cation"; // cation | anion | proton
    const showLabel = p.show_label !== false;
    const liqL = Number(p.left_level ?? 0.62), liqR = Number(p.right_level ?? 0.62);
    const hw = width / 2, topY = -height;

    // Tank walls
    L.glass_body.push(elPath(`M ${fmt(-hw)},${fmt(topY)} L ${fmt(-hw)},0 L ${fmt(hw)},0 L ${fmt(hw)},${fmt(topY)}`, sc, sm, theme.glassFill));
    // Liquids in left & right chambers
    if (liqL > 0.04) {
      const yL = -height * Math.min(0.86, liqL);
      L.liquid.push(...renderLiquidRegion(() => [-hw + 1.5, -2.5], yL, -1.5, theme, { tint: theme.liquidTint1 }));
    }
    if (liqR > 0.04) {
      const yR = -height * Math.min(0.86, liqR);
      L.liquid.push(...renderLiquidRegion(() => [2.5, hw - 1.5], yR, -1.5, theme, { tint: theme.liquidTint2 || theme.liquidTint1 }));
    }
    // Center vertical ion-exchange membrane (dashed divider)
    L.glass_detail.push(elLine(0, topY + 6, 0, -1, sc, 2.0, "5,3"));

    // Submerged left & right electrodes protruding above tank rim
    const elX = hw * 0.56, elW = 9, elTop = topY - 22;
    L.stand_front.push(elRect(-elX - elW / 2, elTop, elW, height - 10, sc, 1.4, theme.solidFill));
    L.stand_front.push(elRect(elX - elW / 2, elTop, elW, height - 10, sc, 1.4, "#ffffff"));

    if (showLabel) {
      const mText = membrane === "anion" ? "阴离子交换膜" : membrane === "proton" ? "质子交换膜" : "阳离子交换膜";
      L.annotations.push(formatChemicalText(mText, 0, 14, theme, "middle", 11.5, "central"));
    }

    return finalizePart(
      "electrolytic_cell",
      L,
      { base_center: [0, 0], left_term: [-elX, elTop], right_term: [elX, elTop], membrane_top: [0, topY] },
      [-hw - 3, elTop - 2, hw + 3, 24],
      x,
      y,
      0
    );
  }

  registerItems(
    "夹持与加热支架",
    [
      {
        type: "clay_triangle",
        label: "泥三角",
        defaults: { width: 76 },
        schema: [{ key: "width", label: "边长", type: "range", min: 56, max: 110, step: 4 }],
      },
      {
        type: "magnetic_stirrer",
        label: "磁力加热搅拌器",
        defaults: { width: 108, heating_on: true, with_stir_bar: true },
        schema: [
          { key: "heating_on", label: "加热符号指示", type: "boolean" },
          { key: "with_stir_bar", label: "显示磁子", type: "boolean" },
          { key: "width", label: "机身宽度", type: "range", min: 80, max: 145, step: 4 },
        ],
      },
    ],
    { clay_triangle: buildClayTriangle, magnetic_stirrer: buildMagneticStirrer }
  );

  registerItems(
    "容器与反应",
    [
      {
        type: "three_neck_flask",
        label: "三颈烧瓶",
        defaults: { bulb_r: 44, liquid_level: 0.36, side_stoppers: false, with_stir_bar: false },
        schema: [
          { key: "bulb_r", label: "球部半径", type: "range", min: 32, max: 58, step: 2 },
          { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.68, step: 0.05 },
          { key: "side_stoppers", label: "侧口加塞", type: "boolean" },
          { key: "with_stir_bar", label: "瓶底磁力搅拌子", type: "boolean" },
        ],
      },
      {
        type: "hard_glass_tube",
        label: "硬质玻璃管/瓷舟",
        defaults: { width: 170, radius: 11, tilt_deg: 0, with_boat: true, solid_pile: true },
        schema: [
          { key: "width", label: "管长", type: "range", min: 110, max: 240, step: 5 },
          { key: "with_boat", label: "内置瓷舟", type: "boolean" },
          { key: "solid_pile", label: "固体粉末", type: "boolean" },
          { key: "tilt_deg", label: "倾斜角度", type: "range", min: -45, max: 45, step: 2 },
        ],
      },
      {
        type: "suction_flask",
        label: "吸滤瓶 (抽滤瓶)",
        defaults: { base_width: 92, height: 116, liquid_level: 0.25, sidearm_side: "right" },
        schema: [
          { key: "sidearm_side", label: "抽气支管方向", type: "select", options: [["right", "右侧"], ["left", "左侧"]] },
          { key: "liquid_level", label: "滤液高度", type: "range", min: 0, max: 0.6, step: 0.05 },
        ],
      },
    ],
    { three_neck_flask: buildThreeNeckFlask, hard_glass_tube: buildHardGlassTube, suction_flask: buildSuctionFlask }
  );

  registerItems(
    "漏斗与分离",
    [
      {
        type: "constant_pressure_funnel",
        label: "恒压滴液漏斗",
        defaults: { width: 36, body_height: 74, stem_length: 46, liquid_level: 0.45, stopcock_open: false, with_stopper: true },
        schema: [
          { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.9, step: 0.05 },
          { key: "stopcock_open", label: "活塞打开", type: "boolean" },
          { key: "with_stopper", label: "顶部玻璃塞", type: "boolean" },
          { key: "stem_length", label: "下端颈长", type: "range", min: 26, max: 76, step: 2 },
        ],
      },
      {
        type: "buchner_funnel",
        label: "布氏漏斗",
        defaults: { cup_width: 54, cup_height: 32, stem_length: 42, with_solid: true },
        schema: [
          { key: "with_solid", label: "滤饼固体", type: "boolean" },
          { key: "cup_width", label: "斗宽", type: "range", min: 38, max: 72, step: 2 },
        ],
      },
      {
        type: "vacuum_adapter",
        label: "尾接管 (牛角管)",
        defaults: { with_vacuum_arm: true, tilt_deg: 0 },
        schema: [
          { key: "with_vacuum_arm", label: "带抽气支管", type: "boolean" },
          { key: "tilt_deg", label: "旋转角度", type: "range", min: -90, max: 90, step: 5 },
        ],
      },
    ],
    { constant_pressure_funnel: buildConstantPressureFunnel, buchner_funnel: buildBuchnerFunnel, vacuum_adapter: buildVacuumAdapter }
  );

  registerItems(
    "集气洗气干燥",
    [
      {
        type: "gas_burette",
        label: "U 形量气管/水准管",
        defaults: { span: 66, height: 142, left_level: 0.48, right_level: 0.62 },
        schema: [
          { key: "left_level", label: "量气管液面", type: "range", min: 0.12, max: 0.85, step: 0.04 },
          { key: "right_level", label: "水准管液面", type: "range", min: 0.12, max: 0.85, step: 0.04 },
          { key: "span", label: "两管间距", type: "range", min: 48, max: 92, step: 4 },
        ],
      },
      {
        type: "safety_bottle",
        label: "安全瓶 (防倒吸)",
        defaults: { width: 64, height: 92, tube_mode: "short_short", liquid_level: 0 },
        schema: [
          { key: "tube_mode", label: "导管配置", type: "select", options: [["short_short", "双短管 (缓冲防倒吸)"], ["short_long", "左短右长"], ["long_short", "左长右短"]] },
          { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.6, step: 0.05 },
        ],
      },
      {
        type: "combustion_spoon",
        label: "燃烧匙",
        defaults: { length: 96, lit: true, tilt_deg: 0 },
        schema: [
          { key: "lit", label: "燃烧火焰", type: "boolean" },
          { key: "length", label: "匙柄长度", type: "range", min: 64, max: 130, step: 4 },
          { key: "tilt_deg", label: "倾斜角度", type: "range", min: -60, max: 60, step: 5 },
        ],
      },
      {
        type: "balloon",
        label: "气球 (尾气/防胀)",
        defaults: { balloon_state: "full", tilt_deg: 0 },
        schema: [
          { key: "balloon_state", label: "鼓起程度", type: "select", options: [["full", "鼓胀"], ["half", "半鼓"], ["deflated", "瘪缩"]] },
          { key: "tilt_deg", label: "旋转角度", type: "range", min: -180, max: 180, step: 15 },
        ],
      },
    ],
    { gas_burette: buildGasBurette, safety_bottle: buildSafetyBottle, combustion_spoon: buildCombustionSpoon, balloon: buildBalloon }
  );

  registerItems(
    "计量与滴定",
    [
      {
        type: "volumetric_flask",
        label: "容量瓶",
        defaults: { bulb_r: 32, liquid_level: 0.85, volume_text: "250mL", with_stopper: true },
        schema: [
          { key: "volume_text", label: "规格标注", type: "text" },
          { key: "liquid_level", label: "液面位置", type: "range", min: 0, max: 1.0, step: 0.05 },
          { key: "with_stopper", label: "顶部磨口塞", type: "boolean" },
        ],
      },
      {
        type: "syringe",
        label: "注射器 (针筒)",
        defaults: { length: 92, plunger_frac: 0.52, tilt_deg: 0 },
        schema: [
          { key: "plunger_frac", label: "活塞位置", type: "range", min: 0.12, max: 0.9, step: 0.04 },
          { key: "tilt_deg", label: "旋转角度", type: "range", min: -180, max: 180, step: 15 },
        ],
      },
      {
        type: "balance",
        label: "天平 (电子/托盘)",
        defaults: { kind: "electronic", reading: "12.50 g" },
        schema: [
          { key: "kind", label: "天平类型", type: "select", options: [["electronic", "电子天平"], ["tray", "托盘天平"]] },
          { key: "reading", label: "读数显示", type: "text" },
        ],
      },
      {
        type: "digital_sensor",
        label: "数字化传感器探头",
        defaults: { kind: "pH", length: 96 },
        schema: [
          { key: "kind", label: "传感器类型", type: "select", options: [["pH", "pH 传感器"], ["pressure", "压强传感器"], ["conductivity", "电导率传感器"], ["temp", "温度传感器"]] },
          { key: "length", label: "探头杆长", type: "range", min: 64, max: 130, step: 4 },
        ],
      },
    ],
    { volumetric_flask: buildVolumetricFlask, syringe: buildSyringe, balance: buildBalance, digital_sensor: buildDigitalSensor }
  );

  registerItems(
    "特殊反应与电化学",
    [
      {
        type: "salt_bridge",
        label: "U 形盐桥",
        defaults: { span: 76, height: 68 },
        schema: [
          { key: "span", label: "跨度宽度", type: "range", min: 52, max: 110, step: 4 },
          { key: "height", label: "拱高", type: "range", min: 48, max: 96, step: 4 },
        ],
      },
      {
        type: "electrolytic_cell",
        label: "双室隔膜电解槽",
        defaults: { width: 150, height: 98, membrane: "cation", left_level: 0.62, right_level: 0.62, show_label: true },
        schema: [
          { key: "membrane", label: "交换膜类型", type: "select", options: [["cation", "阳离子交换膜"], ["anion", "阴离子交换膜"], ["proton", "质子交换膜"]] },
          { key: "left_level", label: "左室液面", type: "range", min: 0.2, max: 0.85, step: 0.05 },
          { key: "right_level", label: "右室液面", type: "range", min: 0.2, max: 0.85, step: 0.05 },
          { key: "show_label", label: "显示隔膜标注", type: "boolean" },
        ],
      },
    ],
    { salt_bridge: buildSaltBridge, electrolytic_cell: buildElectrolyticCell }
  );
})(window);
