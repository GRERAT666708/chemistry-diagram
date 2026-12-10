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

  const { registerItems, emptyLayers, finalizePart, renderTiltedLiquid } = global.ChemApparatus;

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
      L.glass_detail.push(elRect(-8, -11, 16, 4.2, sc, 1.1, "#ffffff", 2, 2));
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

  // 4. 硬质玻璃管 (+ 瓷舟 / 固体堆 / 可选双端橡皮塞与细导气管)
  function buildHardGlassTube(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 170);
    const radius = Number(p.radius ?? 11);
    const tilt = Number(p.tilt_deg ?? 0);
    const withBoat = p.with_boat !== false;
    const solidPile = p.solid_pile !== false;
    const withStoppers = p.with_stoppers !== false;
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

    let portOffset = 0;
    if (withStoppers) {
      const srOut = radius + 1.5, srIn = radius - 1.2;
      L.connectors.push(elPolygon([[-hw - 8, -srOut], [-hw + 6, -srIn], [-hw + 6, srIn], [-hw - 8, srOut]], sc, 1.25, theme.rubberFill));
      L.connectors.push(elPolygon([[hw + 8, -srOut], [hw - 6, -srIn], [hw - 6, srIn], [hw + 8, srOut]], sc, 1.25, theme.rubberFill));
      L.glass_detail.push(elRect(-hw - 24, -2.2, 22, 4.4, sc, 1.2, "#ffffff"));
      L.glass_detail.push(elRect(hw + 2, -2.2, 22, 4.4, sc, 1.2, "#ffffff"));
      portOffset = 24;
    }

    return finalizePart(
      "hard_glass_tube",
      L,
      { center: [0, 0], left_mouth: [-hw - portOffset, 0], right_mouth: [hw + portOffset, 0], bottom_mid: [0, radius] },
      [-hw - portOffset - 4, -radius - 4, hw + portOffset + 4, radius + 4],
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

  // 6. 恒压滴液漏斗 (1:1 复刻图2：细高圆柱体 + 双环磨口颈/玻璃塞 + 平顺斜接恒压支管 + 倾斜水平液面)
  function buildConstantPressureFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const w = Number(p.width ?? 28), bodyH = Number(p.body_height ?? 74);
    const stemLen = Number(p.stem_length ?? 46);
    const liq = Number(p.liquid_level ?? 0.45);
    const open = Boolean(p.stopcock_open);
    const stopper = p.with_stopper !== false;
    const tilt = Number(p.tilt_deg ?? 0);
    const hw = w / 2;
    const yBodyBot = -10, yBodyTop = yBodyBot - bodyH;
    const yNeckTop = yBodyTop - 16;

    // Tall sleek cylinder chamber tapering into conical bottom & stopcock stem
    const d =
      `M ${fmt(-7)},${fmt(yNeckTop)} L ${fmt(-7)},${fmt(yBodyTop + 6)} C ${fmt(-hw)},${fmt(yBodyTop + 10)} ${fmt(-hw)},${fmt(yBodyTop + 16)} ${fmt(-hw)},${fmt(yBodyTop + 20)} ` +
      `L ${fmt(-hw)},${fmt(yBodyBot - 15)} Q ${fmt(-hw)},${fmt(yBodyBot - 6)} ${fmt(-3.1)},${fmt(yBodyBot)} L ${fmt(-3.1)},${fmt(stemLen)} ` +
      `L ${fmt(3.1)},${fmt(stemLen - 5)} L ${fmt(3.1)},${fmt(yBodyBot)} Q ${fmt(hw)},${fmt(yBodyBot - 6)} ${fmt(hw)},${fmt(yBodyBot - 15)} ` +
      `L ${fmt(hw)},${fmt(yBodyTop + 20)} C ${fmt(hw)},${fmt(yBodyTop + 16)} ${fmt(hw)},${fmt(yBodyTop + 10)} ${fmt(7)},${fmt(yBodyTop + 6)} L ${fmt(7)},${fmt(yNeckTop)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    // Smooth curved pressure-equalizing external bypass side tube (angles diagonally into stem below stopcock)
    const bx = hw + 8.5;
    const topJoinY = yBodyTop + 14;
    const botVertY = 12;
    const botJoinY = 24;
    const pipeOuter =
      `M ${fmt(hw - 1)},${fmt(topJoinY - 2.2)} Q ${fmt(bx + 2.4)},${fmt(topJoinY - 2.2)} ${fmt(bx + 2.4)},${fmt(topJoinY + 4)} ` +
      `L ${fmt(bx + 2.4)},${fmt(botVertY)} Q ${fmt(bx + 2.4)},${fmt(botVertY + 6)} 3.1,${fmt(botJoinY + 2.2)}`;
    const pipeInner =
      `M ${fmt(hw)},${fmt(topJoinY + 2.4)} Q ${fmt(bx - 2.2)},${fmt(topJoinY + 2.4)} ${fmt(bx - 2.2)},${fmt(topJoinY + 6)} ` +
      `L ${fmt(bx - 2.2)},${fmt(botVertY)} Q ${fmt(bx - 2.2)},${fmt(botVertY + 3.5)} 3.1,${fmt(botJoinY - 3.0)}`;
    L.glass_body.push(elPath(pipeOuter, sc, 1.35, "none"));
    L.glass_body.push(elPath(pipeInner, sc, 1.35, "none"));

    if (stopper) {
      // Flared top neck ring + ground-glass black/shaded ribbed collar + rounded stopper knob (matching 图2)
      L.glass_detail.push(elRect(-8.4, yNeckTop - 1, 16.8, 3.0, sc, 1.1, theme.occlusionFill));
      L.glass_detail.push(elRect(-7.6, yNeckTop - 7, 15.2, 6.0, sc, 1.1, "#334155"));
      L.glass_detail.push(elLine(-8.6, yNeckTop - 7, 8.6, yNeckTop - 7, sc, 1.2));
      L.glass_detail.push(elLine(-6.8, yNeckTop - 4, 6.8, yNeckTop - 4, "#ffffff", 0.9));
      L.glass_detail.push(elPolygon([[-5.2, yNeckTop - 7], [5.2, yNeckTop - 7], [4.5, yNeckTop - 12], [-4.5, yNeckTop - 12]], sc, 1.2, theme.stopperFill));
      L.glass_detail.push(elCircle(0, yNeckTop - 15, 3.2, sc, 1.2, theme.stopperFill));
    }

    // Stopcock at y=0
    L.glass_detail.push(elRect(-7.5, -2.8, 15, 5.6, sc, 1.2, theme.occlusionFill, 1.5, 1.5));
    if (open) {
      L.glass_detail.push(elRect(-2.2, -9, 4.4, 18, sc, 1.2, "#ffffff", 1, 1));
    } else {
      L.glass_detail.push(elLine(-10.5, 0, -4.5, 0, sc, 2.3));
      L.glass_detail.push(elCircle(-10.5, 0, 2.3, sc, 1.0, "#ffffff"));
    }

    if (liq > 0.04) {
      const chamberWidth = (yy) => (yy > yBodyBot - 14 ? [-hw * 0.54, hw * 0.54] : [-hw + 1.5, hw - 1.5]);
      if (Math.abs(tilt) > 0.5 && renderTiltedLiquid) {
        const y0 = yBodyTop + 16, y1 = yBodyBot - 2;
        const leftPts = [], rightPts = [];
        for (let i = 0; i <= 14; i++) {
          const yy = y0 + (y1 - y0) * (i / 14);
          const [xl, xr] = chamberWidth(yy);
          leftPts.push([xl, yy]);
          rightPts.push([xr, yy]);
        }
        L.liquid.push(...renderTiltedLiquid(leftPts.concat(rightPts.reverse()), tilt, liq, theme, { fromTop: false, rowStep: 4.8, inset: 2.2, tint: theme.liquidTint1 }));
      } else {
        const yTop = yBodyBot - 8 - (bodyH - 22) * Math.min(0.92, liq);
        L.liquid.push(...renderLiquidRegion(chamberWidth, yTop, yBodyBot - 2, theme, { tint: theme.liquidTint1 }));
      }
    }

    return finalizePart(
      "constant_pressure_funnel",
      L,
      { top_center: [0, yNeckTop], stopcock: [0, 0], stem_tip_center: [0, stemLen], bypass_mid: [bx, (topJoinY + botVertY) * 0.5] },
      [-hw - 3, yNeckTop - 20, bx + 5, stemLen + 2],
      x,
      y,
      tilt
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

  // 19. 酒精喷灯 (图4 高温强热)
  function buildBlastBurner(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const lit = p.lit !== false;
    const scale = Number(p.scale ?? 1.0);
    // Flat pan base + reservoir dome + vertical air-mixing chimney + burner nozzle
    L.glass_body.push(elPolygon([[-26 * scale, 0], [26 * scale, 0], [22 * scale, -6 * scale], [-22 * scale, -6 * scale]], sc, sm, theme.standMetalFill));
    L.glass_body.push(elPath(`M ${fmt(-18 * scale)},${fmt(-6 * scale)} Q ${fmt(-20 * scale)},${fmt(-24 * scale)} 0,${fmt(-26 * scale)} Q ${fmt(20 * scale)},${fmt(-24 * scale)} ${fmt(18 * scale)},${fmt(-6 * scale)} Z`, sc, sm, theme.glassFill));
    // Vertical preheating chimney
    L.stand_front.push(elRect(-4.5 * scale, -68 * scale, 9 * scale, 44 * scale, sc, sm, theme.standMetalFill));
    L.stand_front.push(elRect(-6.5 * scale, -72 * scale, 13 * scale, 6 * scale, sc, sm, theme.occlusionFill, 1, 1));
    // Handle ring on right
    L.stand_back.push(elPath(`M ${fmt(18 * scale)},${fmt(-18 * scale)} Q ${fmt(30 * scale)},${fmt(-18 * scale)} ${fmt(28 * scale)},${fmt(-8 * scale)} L ${fmt(18 * scale)},${fmt(-8 * scale)}`, sc, 1.4, "none"));
    let flameTop = -72 * scale;
    if (lit) {
      L.glass_detail.push(elPath(`M 0,${fmt(-72 * scale)} C ${fmt(-11 * scale)},${fmt(-82 * scale)} ${fmt(-7 * scale)},${fmt(-104 * scale)} 0,${fmt(-114 * scale)} C ${fmt(7 * scale)},${fmt(-104 * scale)} ${fmt(11 * scale)},${fmt(-82 * scale)} 0,${fmt(-72 * scale)} Z`, sc, 1.2, "none"));
      L.glass_detail.push(elPath(`M 0,${fmt(-72 * scale)} C ${fmt(-5 * scale)},${fmt(-79 * scale)} ${fmt(-3 * scale)},${fmt(-92 * scale)} 0,${fmt(-98 * scale)} C ${fmt(3 * scale)},${fmt(-92 * scale)} ${fmt(5 * scale)},${fmt(-79 * scale)} 0,${fmt(-72 * scale)} Z`, sc, 1.0, "none", { dasharray: "2,2" }));
      flameTop = -115 * scale;
    }
    return finalizePart("blast_burner", L, { base_center: [0, 0], flame_top: [0, flameTop] }, [-28 * scale, flameTop - 2, 32 * scale, 2], x, y, 0);
  }

  // 20. 坩埚钳 (图2)
  function buildCrucibleTongs(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const tilt = Number(p.tilt_deg ?? -35);
    L.stand_front.push(elPath(`M -34,12 L 10,-6 Q 22,-12 34,-4`, sc, 2.2, "none"));
    L.stand_front.push(elPath(`M -28,22 L 10,-6 Q 24,-2 34,-12`, sc, 2.2, "none"));
    L.glass_detail.push(elCircle(-38, 14, 6.5, sc, sm, "#ffffff"));
    L.glass_detail.push(elCircle(-32, 24, 6.5, sc, sm, "#ffffff"));
    L.glass_detail.push(elCircle(10, -6, 2.2, sc, 1.0, sc));
    return finalizePart("crucible_tongs", L, { center: [0, 0], tip: [34, -8] }, [-46, -20, 38, 32], x, y, tilt);
  }

  // 21. 药匙 (图2)
  function buildSpatula(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const tilt = Number(p.tilt_deg ?? -30);
    L.glass_body.push(elPath(`M -34,-2 L 24,-2 Q 36,-7 44,0 Q 36,7 24,2 L -34,2 Z`, sc, sm, theme.occlusionFill));
    L.glass_detail.push(elEllipse(33, 0, 7, 3.2, sc, 0.9, "none"));
    return finalizePart("spatula", L, { center: [0, 0], scoop: [34, 0] }, [-36, -8, 46, 8], x, y, tilt);
  }

  // 22. 双颈烧瓶 (图1)
  function buildDoubleNeckFlask(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const br = Number(p.bulb_r ?? 42), liq = Number(p.liquid_level ?? 0.35);
    const cy = -br, nhw = 9, neckTop = cy - br - 30;
    const sideAng = -Math.PI * 0.72;
    const snLen = 26, snhw = 6.5;
    const ux = Math.cos(sideAng), uy = Math.sin(sideAng), nx = -uy, ny = ux;
    const rootD = br - 4;
    const mpt = [ux * (br + snLen), cy + uy * (br + snLen)];

    L.glass_body.push(elCircle(0, cy, br, sc, sm, theme.glassFill));
    const r1 = [ux * rootD + nx * snhw, cy + uy * rootD + ny * snhw];
    const r2 = [ux * rootD - nx * snhw, cy + uy * rootD - ny * snhw];
    const t1 = [mpt[0] + nx * snhw, mpt[1] + ny * snhw];
    const t2 = [mpt[0] - nx * snhw, mpt[1] - ny * snhw];
    const rim1 = [mpt[0] + nx * (snhw + 2.2), mpt[1] + ny * (snhw + 2.2)];
    const rim2 = [mpt[0] - nx * (snhw + 2.2), mpt[1] - ny * (snhw + 2.2)];
    L.glass_body.push(elPolygon([r1, t1, t2, r2], "none", 0, theme.occlusionFill));
    L.glass_body.push(elPath(`M ${fmt(r1[0])},${fmt(r1[1])} L ${fmt(t1[0])},${fmt(t1[1])} L ${fmt(rim1[0])},${fmt(rim1[1])} M ${fmt(r2[0])},${fmt(r2[1])} L ${fmt(t2[0])},${fmt(t2[1])} L ${fmt(rim2[0])},${fmt(rim2[1])}`, sc, sm));

    const nRootY = cy - Math.sqrt(Math.max(0, br * br - nhw * nhw));
    L.glass_body.push(elRect(-nhw, neckTop, nhw * 2, nRootY - neckTop + 4, "none", 0, theme.occlusionFill));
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
      L.liquid.push(...renderLiquidRegion((yy) => { const dx = Math.sqrt(Math.max(0, br * br - (yy - cy) ** 2)); return [-dx + 1.2, dx - 1.2]; }, yTop, -1.5, theme, { tint: theme.liquidTint1 }));
    }
    return finalizePart("double_neck_flask", L, { base_center: [0, 0], bulb_center: [0, cy], center_mouth: [0, neckTop], side_mouth: mpt }, [-br - 22, neckTop - 6, br + 4, 2], x, y, 0);
  }

  // 23. 鸡心烧瓶 (图1 尖底蒸馏烧瓶)
  function buildPearFlask(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const h = Number(p.height ?? 108), w = Number(p.width ?? 62), liq = Number(p.liquid_level ?? 0.35);
    const hw = w / 2, nhw = 8.5, topY = -h, neckBot = -h * 0.68;
    const d =
      `M ${fmt(-nhw - 2)},${fmt(topY)} L ${fmt(-nhw)},${fmt(topY + 4)} L ${fmt(-nhw)},${fmt(neckBot)} ` +
      `C ${fmt(-hw)},${fmt(neckBot + 18)} ${fmt(-hw * 0.92)},${fmt(-24)} 0,0 ` +
      `C ${fmt(hw * 0.92)},${fmt(-24)} ${fmt(hw)},${fmt(neckBot + 18)} ${fmt(nhw)},${fmt(neckBot)} ` +
      `L ${fmt(nhw)},${fmt(topY + 4)} L ${fmt(nhw + 2)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));
    if (liq > 0.04) {
      const yTop = -h * 0.62 * Math.min(0.85, liq);
      L.liquid.push(
        ...renderLiquidRegion(
          (yy) => {
            const t = Math.max(0, Math.min(1, -yy / (-neckBot)));
            const half = hw * 0.85 * Math.pow(t, 0.62);
            return [-half + 1.5, half - 1.5];
          },
          yTop,
          -3,
          theme,
          { tint: theme.liquidTint1 }
        )
      );
    }
    return finalizePart("pear_flask", L, { bottom_tip: [0, 0], mouth: [0, topY], center: [0, -h * 0.4] }, [-hw - 2, topY - 2, hw + 2, 2], x, y, 0);
  }

  // 24. 试剂瓶 (广口瓶 / 细口瓶 / 胶头滴瓶 - 图4)
  function buildReagentBottle(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const kind = p.kind || "narrow"; // wide | narrow | dropper
    const liq = Number(p.liquid_level ?? 0.5);
    const solid = Boolean(p.solid_bottom);
    const w = 52, h = 92, hw = w / 2, nhw = kind === "wide" ? 15 : 8.5;
    const topY = -h, shoulderY = topY + 20, r = 6;
    const d =
      `M ${fmt(-nhw - 2.5)},${fmt(topY)} L ${fmt(-nhw)},${fmt(topY + 4)} L ${fmt(-nhw)},${fmt(shoulderY - 6)} ` +
      `Q ${fmt(-hw)},${fmt(shoulderY)} ${fmt(-hw)},${fmt(shoulderY + 9)} L ${fmt(-hw)},${fmt(-r)} ` +
      `Q ${fmt(-hw)},0 ${fmt(-hw + r)},0 L ${fmt(hw - r)},0 Q ${fmt(hw)},0 ${fmt(hw)},${fmt(-r)} ` +
      `L ${fmt(hw)},${fmt(shoulderY + 9)} Q ${fmt(hw)},${fmt(shoulderY)} ${fmt(nhw)},${fmt(shoulderY - 6)} ` +
      `L ${fmt(nhw)},${fmt(topY + 4)} L ${fmt(nhw + 2.5)},${fmt(topY)}`;
    L.glass_body.push(elPath(d, sc, sm, theme.glassFill));

    let capTop = topY;
    if (kind === "dropper") {
      // Built-in dropper pipette extending into liquid + rubber cap on neck
      L.connectors.push(elPath(`M -5,${fmt(topY)} L -5,${fmt(topY - 12)} C -5,${fmt(topY - 22)} 5,${fmt(topY - 22)} 5,${fmt(topY - 12)} L 5,${fmt(topY)} Z`, sc, sm, theme.rubberFill));
      L.glass_detail.push(elPath(`M -3,${fmt(topY + 2)} L -2.6,-26 L -0.8,-14 L 0.8,-14 L 2.6,-26 L 3,${fmt(topY + 2)}`, sc, 1.1));
      capTop = topY - 22;
    } else {
      // Flat/ground glass bottle stopper
      L.glass_detail.push(elPolygon([[-nhw + 1, topY + 4], [nhw - 1, topY + 4], [nhw + 2, topY - 10], [-nhw - 2, topY - 10]], sc, 1.3, theme.stopperFill));
      capTop = topY - 11;
    }

    if (solid) {
      L.liquid.push(...renderGranules(() => [-hw + 2, hw - 2], -20, -2, theme, 2.5, 4.8));
    } else if (liq > 0.04) {
      const yLiq = -h * 0.72 * Math.min(0.9, liq);
      L.liquid.push(...renderLiquidRegion(() => [-hw + 1.5, hw - 1.5], yLiq, -1.5, theme, { tint: theme.liquidTint1 }));
    }
    return finalizePart("reagent_bottle", L, { base_center: [0, 0], mouth: [0, topY], top: [0, capTop] }, [-hw - 2, capTop - 2, hw + 2, 2], x, y, 0);
  }

  // 25. 表面皿 (图4)
  function buildWatchGlass(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const width = Number(p.width ?? 76), hw = width / 2;
    const withSolid = Boolean(p.with_solid);
    L.glass_body.push(elPath(`M ${fmt(-hw)},-10 Q 0,4 ${fmt(hw)},-10`, sc, sm, theme.glassFill));
    L.glass_detail.push(elPath(`M ${fmt(-hw)},-10 Q 0,-18 ${fmt(hw)},-10`, sc, 0.9, "none"));
    if (withSolid) L.liquid.push(...renderGranules(() => [-14, 14], -10, -4, theme, 1.5, 4.0));
    return finalizePart("watch_glass", L, { base_center: [0, 0], top_center: [0, -10] }, [-hw - 2, -18, hw + 2, 2], x, y, 0);
  }

  // 26. 研钵与研杵 (图4)
  function buildMortarPestle(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    // Porcelain bowl + tilting pestle inside
    L.glass_body.push(elPath(`M -32,-28 L -34,-24 Q -32,0 -14,0 L 14,0 Q 32,0 32,-24 L 30,-28 Z`, sc, sm, theme.standFill));
    L.glass_detail.push(elEllipse(0, -28, 31, 6, sc, 1.2, "#ffffff"));
    // Pestle leaning right
    L.stand_front.push(elPath(`M -4,-18 L 22,-54 Q 27,-57 29,-52 L 4,-14 Q -2,-11 -4,-18 Z`, sc, sm, "#ffffff"));
    return finalizePart("mortar_pestle", L, { base_center: [0, 0], top_center: [0, -28] }, [-36, -58, 34, 2], x, y, 0);
  }

  // 27. 索氏提取器 (图3 规范化结构：左侧蒸汽导管 + 中央滤纸套筒 + 右侧虹吸回流管)
  function buildSoxhletExtractor(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const withThimble = p.with_thimble !== false;
    // Center extraction chamber (-16..16, y=-42..18), bottom male joint down to y=46, top socket up to y=-68
    L.glass_body.push(elPath(`M -10,-68 L -10,-46 L -16,-38 L -16,14 Q -16,22 -5,24 L -5,46 L 5,46 L 5,24 Q 16,22 16,14 L 16,-38 L 10,-46 L 10,-68`, sc, sm, theme.glassFill));
    L.glass_detail.push(elLine(-12, -68, 12, -68, sc, sm));
    // Porous paper thimble inside chamber (滤纸套筒)
    if (withThimble) {
      L.glass_detail.push(elPath(`M -9,-22 L -9,10 Q -9,15 0,15 Q 9,15 9,10 L 9,-22 Z`, sc, 1.15, "#ffffff", { dasharray: "3,2" }));
      L.liquid.push(...renderGranules(() => [-7, 7], -4, 12, theme, 1.5, 4.2));
    }
    // Left vapor bypass riser tube (蒸汽导管)
    L.glass_body.push(
      elPath(`M -5,36 L -22,36 Q -26,36 -26,30 L -26,-44 Q -26,-50 -20,-50 L -10,-50`, sc, 1.35, "none"),
      elPath(`M -5,31 L -19,31 Q -21,31 -21,28 L -21,-42 Q -21,-45 -18,-45 L -10,-45`, sc, 1.35, "none")
    );
    // Right thin siphon return tube (虹吸管)
    L.glass_body.push(
      elPath(`M 16,12 L 24,12 Q 28,12 28,6 L 28,-22 Q 28,-30 22,-30 Q 17,-30 17,-22 L 17,28 Q 17,34 11,34 L 5,34`, sc, 1.25, "none")
    );
    return finalizePart(
      "soxhlet_extractor",
      L,
      { top_mouth: [0, -68], bottom_tip: [0, 46], center: [0, -10], thimble_mid: [0, -6], vapor_tube: [-24, -10], siphon_mid: [28, -8] },
      [-30, -70, 32, 48],
      x,
      y,
      0
    );
  }

  // 28. 安全漏斗 (1:1 复刻图2：顶部蓟状漏斗杯 + S弯接入左右双球 U 型水封管 + 中央前景垂直长茎)
  function buildSafetyFunnel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const stemLen = Number(p.stem_length ?? 138);
    const tilt = Number(p.tilt_deg ?? 0);

    // Helper: draw double-walled smooth tube ribbon with white interior occlusion
    function drawGlassTube(pts, r = 2.2) {
      const n = pts.length;
      if (n < 2) return;
      const up = [], lo = [];
      for (let i = 0; i < n; i++) {
        const pPrev = pts[Math.max(0, i - 1)];
        const pNext = pts[Math.min(n - 1, i + 1)];
        const dx = pNext[0] - pPrev[0], dy = pNext[1] - pPrev[1];
        const lv = Math.hypot(dx, dy) || 1;
        const nx = -dy / lv * r, ny = dx / lv * r;
        up.push([pts[i][0] + nx, pts[i][1] + ny]);
        lo.push([pts[i][0] - nx, pts[i][1] - ny]);
      }
      const fillD = `M ${fmt(up[0][0])},${fmt(up[0][1])} ` + up.slice(1).map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ") +
        " " + [...lo].reverse().map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ") + " Z";
      const e1 = `M ${fmt(up[0][0])},${fmt(up[0][1])} ` + up.slice(1).map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ");
      const e2 = `M ${fmt(lo[0][0])},${fmt(lo[0][1])} ` + lo.slice(1).map((q) => `L ${fmt(q[0])},${fmt(q[1])}`).join(" ");
      L.glass_body.push(elPath(fillD, "none", 0, theme.occlusionFill || "#ffffff"));
      L.glass_body.push(elPath(e1, sc, 1.35, "none"), elPath(e2, sc, 1.35, "none"));
    }

    // 1) Back-layer U-loop path: Bowl bottom (-2, 16) -> S-bend left (-11, 32) -> left arm down to bottom U-bend -> up right arm (-11..+11)
    const loopPts = [];
    // S-curve from (0,16) to (-11, 34)
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const px = -11 * (0.5 - 0.5 * Math.cos(t * Math.PI));
      const py = 16 + t * 18;
      loopPts.push([px, py]);
    }
    // Left straight drop through left bulb (y=34..58)
    loopPts.push([-11, 58]);
    // Bottom semicircular U-bend (center (0, 58), radius 11, angles PI -> 0 counterclockwise bottom)
    for (let i = 1; i <= 16; i++) {
      const a = Math.PI * (1 - i / 16);
      loopPts.push([11 * Math.cos(a), 58 + 11 * Math.sin(a)]);
    }
    // Right arm going UP through right bulb (y=58..36) + top arch curving into x=0 (y=36..28)
    loopPts.push([11, 36]);
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      loopPts.push([5.5 + 5.5 * Math.cos(a), 36 - 6.5 * Math.sin(a)]);
    }
    drawGlassTube(loopPts, 2.2);

    // 2) Two expansion bulbs on left (-11, 47) & right (+11, 47) vertical arms
    L.glass_body.push(elCircle(-11, 47, 4.7, sc, 1.35, theme.occlusionFill || "#ffffff"));
    L.glass_body.push(elCircle(11, 47, 4.7, sc, 1.35, theme.occlusionFill || "#ffffff"));
    // Water seal in lower U-bend (behind foreground stem)
    L.liquid.push(elPath(`M -10,59 A 10 10 0 0 0 10,59`, sc, 1.15, "none", { dasharray: "3,2" }));

    // 3) Foreground straight center stem from top arch (x=0, y=36) straight down in FRONT of bottom U-bend to y=stemLen
    L.glass_body.push(
      elRect(-2.2, 36, 4.4, stemLen - 36, "none", 0, theme.occlusionFill || "#ffffff"),
      elLine(-2.2, 36, -2.2, stemLen, sc, 1.35),
      elLine(2.2, 36, 2.2, stemLen, sc, 1.35),
      elLine(-2.2, stemLen, 2.2, stemLen, sc, 1.2)
    );

    // 4) Top thistle tulip cup (x=0, y=0..17) with double flared rim
    L.glass_body.push(
      elPath(`M -11,0 Q -9.5,2.2 -9,5 C -9,12.5 -4.5,15.5 -2.2,17 L 2.2,17 C 4.5,15.5 9,12.5 9,5 Q 9.5,2.2 11,0 Z`, sc, sm, theme.occlusionFill || "#ffffff"),
      elLine(-11.5, 0, 11.5, 0, sc, sm),
      elLine(-9.2, 2.4, 9.2, 2.4, sc, 0.85)
    );

    return finalizePart("safety_funnel", L, { top: [0, 0], stem_tip: [0, stemLen] }, [-18, -2, 18, stemLen + 2], x, y, tilt);
  }

  // 29. 干燥器 (图2 / 图4)
  function buildDesiccator(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const filled = p.filled !== false;
    // Constricted waist lower jar + porcelain plate + heavy domed lid with round knob
    const jarD = `M -36,-48 L -40,-42 L -36,-28 Q -38,-8 -22,0 L 22,0 Q 38,-8 36,-28 L 40,-42 L 36,-48 Z`;
    L.glass_body.push(elPath(jarD, sc, sm, theme.glassFill));
    // Domed lid with flange
    L.glass_detail.push(elPath(`M -42,-48 L 42,-48 Q 38,-72 0,-74 Q -38,-72 -42,-48 Z`, sc, sm, theme.occlusionFill));
    L.glass_detail.push(elCircle(0, -79, 5.5, sc, sm, theme.occlusionFill));
    // Inner perforated porcelain shelf at y=-28
    L.glass_detail.push(elLine(-34, -28, 34, -28, sc, 1.8, "6,3"));
    if (filled) {
      L.liquid.push(...renderGranules(() => [-26, 26], -22, -2, theme, 2.5, 5.2));
    }
    return finalizePart("desiccator", L, { base_center: [0, 0], top: [0, -85] }, [-44, -86, 44, 2], x, y, 0);
  }

  // 30. 移液管 (图4 大肚移液管 / 刻度吸管)
  function buildPipette(x, y, theme, p = {}) {
    const L = emptyLayers();
    const sc = theme.strokeColor, sm = theme.strokeMain;
    const kind = p.kind || "bulb"; // bulb | graduated
    const len = Number(p.length ?? 148);
    const tilt = Number(p.tilt_deg ?? 0);
    const topY = -len * 0.5, botY = len * 0.5;

    if (kind === "graduated") {
      L.glass_body.push(elPath(`M -2.5,${fmt(topY)} L -2.5,${fmt(botY - 18)} L -0.9,${fmt(botY)} L 0.9,${fmt(botY)} L 2.5,${fmt(botY - 18)} L 2.5,${fmt(topY)} Z`, sc, 1.25, theme.glassFill));
      for (let i = 1; i <= 9; i++) {
        const gy = topY + 14 + i * ((len - 40) / 10);
        L.glass_detail.push(elLine(-2.5, gy, i % 5 === 0 ? 1.5 : 0.2, gy, sc, 0.8));
      }
    } else {
      // Volumetric bulb pipette
      L.glass_body.push(
        elPath(
          `M -2.5,${fmt(topY)} L -2.5,-18 Q -7.5,-8 -7.5,0 Q -7.5,8 -2.5,18 L -2.5,${fmt(botY - 16)} ` +
          `L -0.9,${fmt(botY)} L 0.9,${fmt(botY)} L 2.5,${fmt(botY - 16)} L 2.5,18 Q 7.5,8 7.5,0 Q 7.5,-8 2.5,-18 L 2.5,${fmt(topY)} Z`,
          sc,
          1.25,
          theme.glassFill
        )
      );
      L.glass_detail.push(elLine(-4.2, topY + 22, 4.2, topY + 22, sc, 1.2));
    }
    return finalizePart("pipette", L, { top: [0, topY], center: [0, 0], tip: [0, botY] }, [-9, topY - 2, 9, botY + 2], x, y, tilt);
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
        type: "blast_burner",
        label: "酒精喷灯",
        defaults: { lit: true, scale: 1.0 },
        schema: [
          { key: "lit", label: "点燃喷灯火焰", type: "boolean" },
          { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.4, step: 0.05 },
        ],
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
      {
        type: "crucible_tongs",
        label: "坩埚钳",
        defaults: { tilt_deg: -35 },
        schema: [{ key: "tilt_deg", label: "旋转角度", type: "range", min: -180, max: 180, step: 10 }],
      },
      {
        type: "spatula",
        label: "药匙",
        defaults: { tilt_deg: -30 },
        schema: [{ key: "tilt_deg", label: "旋转角度", type: "range", min: -180, max: 180, step: 10 }],
      },
    ],
    {
      clay_triangle: buildClayTriangle,
      blast_burner: buildBlastBurner,
      magnetic_stirrer: buildMagneticStirrer,
      crucible_tongs: buildCrucibleTongs,
      spatula: buildSpatula,
    }
  );

  registerItems(
    "容器与反应",
    [
      {
        type: "double_neck_flask",
        label: "双颈烧瓶",
        defaults: { bulb_r: 42, liquid_level: 0.35 },
        schema: [
          { key: "bulb_r", label: "球部半径", type: "range", min: 30, max: 54, step: 2 },
          { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.68, step: 0.05 },
        ],
      },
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
        type: "pear_flask",
        label: "鸡心烧瓶",
        defaults: { width: 62, height: 108, liquid_level: 0.35 },
        schema: [{ key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.75, step: 0.05 }],
      },
      {
        type: "reagent_bottle",
        label: "试剂瓶 (广/细/滴瓶)",
        defaults: { kind: "narrow", liquid_level: 0.5, solid_bottom: false },
        schema: [
          { key: "kind", label: "瓶型", type: "select", options: [["narrow", "细口瓶 (液体)"], ["wide", "广口瓶 (固体)"], ["dropper", "滴瓶 (带滴管)"]] },
          { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.85, step: 0.05 },
          { key: "solid_bottom", label: "底部固体颗粒", type: "boolean" },
        ],
      },
      {
        type: "watch_glass",
        label: "表面皿",
        defaults: { width: 76, with_solid: false },
        schema: [
          { key: "with_solid", label: "盛放固体药品", type: "boolean" },
          { key: "width", label: "直径", type: "range", min: 52, max: 110, step: 4 },
        ],
      },
      {
        type: "mortar_pestle",
        label: "研钵与研杵",
        defaults: {},
        schema: [],
      },
      {
        type: "hard_glass_tube",
        label: "硬质玻璃管/瓷舟",
        defaults: { width: 170, radius: 11, tilt_deg: 0, with_boat: true, solid_pile: true, with_stoppers: true },
        schema: [
          { key: "width", label: "管长", type: "range", min: 110, max: 240, step: 5 },
          { key: "with_stoppers", label: "两端塞子与导管", type: "boolean" },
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
    {
      double_neck_flask: buildDoubleNeckFlask,
      three_neck_flask: buildThreeNeckFlask,
      pear_flask: buildPearFlask,
      reagent_bottle: buildReagentBottle,
      watch_glass: buildWatchGlass,
      mortar_pestle: buildMortarPestle,
      hard_glass_tube: buildHardGlassTube,
      suction_flask: buildSuctionFlask,
    }
  );

  registerItems(
    "漏斗与分离",
    [
      {
        type: "constant_pressure_funnel",
        label: "恒压滴液漏斗",
        defaults: { width: 28, body_height: 74, stem_length: 46, liquid_level: 0.45, stopcock_open: false, with_stopper: true, tilt_deg: 0 },
        schema: [
          { key: "liquid_level", label: "液面高度", type: "range", min: 0, max: 0.9, step: 0.05 },
          { key: "stopcock_open", label: "活塞打开", type: "boolean" },
          { key: "with_stopper", label: "顶部玻璃塞", type: "boolean" },
          { key: "stem_length", label: "下端颈长", type: "range", min: 26, max: 76, step: 2 },
          { key: "tilt_deg", label: "倾斜角度", type: "range", min: -90, max: 90, step: 2 },
        ],
      },
      {
        type: "soxhlet_extractor",
        label: "索氏提取器",
        defaults: { with_thimble: true },
        schema: [{ key: "with_thimble", label: "显示滤纸套筒与样品", type: "boolean" }],
      },
      {
        type: "safety_funnel",
        label: "安全漏斗 (双环)",
        defaults: { stem_length: 138, tilt_deg: 0 },
        schema: [
          { key: "stem_length", label: "颈长", type: "range", min: 90, max: 185, step: 5 },
          { key: "tilt_deg", label: "倾斜角度", type: "range", min: -60, max: 60, step: 2 },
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
    {
      constant_pressure_funnel: buildConstantPressureFunnel,
      soxhlet_extractor: buildSoxhletExtractor,
      safety_funnel: buildSafetyFunnel,
      buchner_funnel: buildBuchnerFunnel,
      vacuum_adapter: buildVacuumAdapter,
    }
  );

  registerItems(
    "集气洗气干燥",
    [
      {
        type: "desiccator",
        label: "干燥器",
        defaults: { filled: true },
        schema: [{ key: "filled", label: "底部干燥剂", type: "boolean" }],
      },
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
    {
      desiccator: buildDesiccator,
      gas_burette: buildGasBurette,
      safety_bottle: buildSafetyBottle,
      combustion_spoon: buildCombustionSpoon,
      balloon: buildBalloon,
    }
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
        type: "pipette",
        label: "移液管 (大肚/刻度)",
        defaults: { kind: "bulb", length: 148, tilt_deg: 0 },
        schema: [
          { key: "kind", label: "管型", type: "select", options: [["bulb", "大肚单标移液管"], ["graduated", "刻度吸管"]] },
          { key: "tilt_deg", label: "旋转角度", type: "range", min: -90, max: 90, step: 5 },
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
    {
      volumetric_flask: buildVolumetricFlask,
      pipette: buildPipette,
      syringe: buildSyringe,
      balance: buildBalance,
      digital_sensor: buildDigitalSensor,
    }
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
