(function (global) {
  "use strict";

  const {
    fmt,
    esc,
    elPath,
    elLine,
    elRect,
    elCircle,
    elPolygon,
    formatChemicalText,
  } = global.ChemSVG;

  const { registerItems, emptyLayers, finalizePart } = global.ChemApparatus;

  // Helper: smooth teardrop/dumbbell lobe along +X axis from (0,0) to (len,0) rotated by `angDeg`
  function lobePath(len, halfW, angDeg = 0, ox = 0, oy = 0) {
    const rad = (angDeg * Math.PI) / 180;
    const c = Math.cos(rad), s = Math.sin(rad);
    const rp = (px, py) => [ox + px * c - py * s, oy + px * s + py * c];
    const p0 = rp(0, 0);
    const c1 = rp(len * 0.44, halfW * 0.14);
    const c2 = rp(len, halfW * 0.62);
    const tip = rp(len, 0);
    const c3 = rp(len, -halfW * 0.62);
    const c4 = rp(len * 0.44, -halfW * 0.14);
    return (
      `M ${fmt(p0[0])},${fmt(p0[1])} ` +
      `C ${fmt(c1[0])},${fmt(c1[1])} ${fmt(c2[0])},${fmt(c2[1])} ${fmt(tip[0])},${fmt(tip[1])} ` +
      `C ${fmt(c3[0])},${fmt(c3[1])} ${fmt(c4[0])},${fmt(c4[1])} ${fmt(p0[0])},${fmt(p0[1])} Z`
    );
  }

  function hatchFillColor(theme, phase = "pos") {
    if (phase === "neg") {
      return theme.name === "slide-tint" ? "#dbeafe" : "#dcdcdc";
    }
    if (phase === "overlap") {
      return theme.name === "slide-tint" ? "#93c5fd" : "#c6c6c6";
    }
    return theme.glassFill === "none" ? "#ffffff" : theme.glassFill;
  }

  function drawAxes3D(L, theme, R, sc) {
    // Chinese high-school textbook xyz right-hand convention: z up (-90°), y right (0°), x down-left (145°)
    const axisCol = theme.strokeColor;
    const sw = theme.strokeThin * 0.85;
    const xAng = (145 * Math.PI) / 180;
    const axes = [
      { key: "z", dx: 0, dy: -R, nx: 0, ny: R * 0.78, lx: 7, ly: -R + 2 },
      { key: "y", dx: R, dy: 0, nx: -R * 0.78, ny: 0, lx: R + 6, ly: -5 },
      { key: "x", dx: Math.cos(xAng) * R * 0.86, dy: Math.sin(xAng) * R * 0.86, nx: -Math.cos(xAng) * R * 0.68, ny: -Math.sin(xAng) * R * 0.68, lx: Math.cos(xAng) * R * 0.92 - 7, ly: Math.sin(xAng) * R * 0.92 + 3 },
    ];
    for (const ax of axes) {
      L.stand_back.push(elLine(ax.nx, ax.ny, ax.dx, ax.dy, axisCol, sw, "3,2.5"));
      // Arrowhead
      const ang = Math.atan2(ax.dy, ax.dx);
      const a1 = ang + Math.PI * 0.84, a2 = ang - Math.PI * 0.84;
      L.stand_front.push(
        elPolygon(
          [
            [ax.dx, ax.dy],
            [ax.dx + 6 * Math.cos(a1), ax.dy + 6 * Math.sin(a1)],
            [ax.dx + 6 * Math.cos(a2), ax.dy + 6 * Math.sin(a2)],
          ],
          axisCol,
          0.7,
          axisCol
        )
      );
      L.annotations.push(formatChemicalText(ax.key, ax.lx, ax.ly, theme, "middle", 11.5 * sc, "central"));
    }
  }

  // Deterministic pseudo-random radial electron cloud dots for s orbital
  function generateElectronCloudDots(maxR, count = 210) {
    const pts = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      // Weight density higher near center (~r^1.7 bias)
      const u = rand();
      const r = maxR * Math.pow(u, 1.55) * 0.96;
      const theta = rand() * Math.PI * 2;
      const px = r * Math.cos(theta);
      const py = r * Math.sin(theta);
      if (Math.hypot(px, py) > 2.2) {
        pts.push([px, py, r < maxR * 0.38 ? 0.92 : 0.72]);
      }
    }
    return pts;
  }

  const ORBITAL_TITLES = {
    s_dots: "s 电子云密度图",
    s_contour: "s 电子云轮廓图",
    px: "2p_x 原子轨道",
    py: "2p_y 原子轨道",
    pz: "2p_z 原子轨道",
    sp: "sp 杂化轨道",
    sp2: "sp^2 杂化轨道",
    sp3: "sp^3 杂化轨道",
    sigma_ss: "s-s σ 键 (头碰头)",
    sigma_sp: "s-p σ 键 (头碰头)",
    sigma_pp: "p-p σ 键 (头碰头)",
    pi_pp: "p-p π 键 (肩并肩)",
  };

  // 1. 电子云与原子轨道 / 杂化 / σ·π 键
  function buildOrbitalCloud(x, y, theme, p = {}) {
    const L = emptyLayers();
    const kind = p.kind || "pz";
    const showAxes = p.show_axes !== false;
    const showPhase = p.show_phase !== false;
    const showLabel = p.show_label !== false;
    const sc = Number(p.scale ?? 1.0);
    const strokeC = theme.strokeColor;
    const sm = theme.strokeMain;
    const st = theme.strokeThin;

    let bw = 72 * sc;
    let bh = 68 * sc;

    if (kind === "s_dots") {
      const R = 42 * sc;
      if (showAxes) drawAxes3D(L, theme, R + 16 * sc, sc);
      const dots = generateElectronCloudDots(R, 220);
      for (const [dx, dy, rad] of dots) {
        L.glass_detail.push(elCircle(dx, dy, rad * Math.min(1.15, sc), strokeC, 0, strokeC));
      }
      L.glass_body.push(elCircle(0, 0, R, strokeC, st, "none"));
    } else if (kind === "s_contour") {
      const R = 40 * sc;
      if (showAxes) drawAxes3D(L, theme, R + 16 * sc, sc);
      L.glass_body.push(elCircle(0, 0, R, strokeC, sm, hatchFillColor(theme, "pos")));
      // Subtle 3D equator arc
      L.glass_detail.push(
        elPath(`M ${fmt(-R)},0 A ${fmt(R)},${fmt(R * 0.34)} 0 0 0 ${fmt(R)},0`, strokeC, st * 0.9, "none"),
        elPath(`M ${fmt(-R)},0 A ${fmt(R)},${fmt(R * 0.34)} 0 0 1 ${fmt(R)},0`, strokeC, st * 0.75, "none", { dasharray: "3,2.5" })
      );
      if (showPhase) {
        L.annotations.push(formatChemicalText("+", R * 0.45, -R * 0.4, theme, "middle", 12 * sc, "central"));
      }
    } else if (kind === "px" || kind === "py" || kind === "pz") {
      const len = 46 * sc;
      const hw = 24 * sc;
      if (showAxes) drawAxes3D(L, theme, len + 14 * sc, sc);
      const ang = kind === "pz" ? -90 : kind === "py" ? 0 : 145;
      const negFill = showPhase ? hatchFillColor(theme, "neg") : "#ffffff";
      const posFill = "#ffffff";
      L.glass_body.push(elPath(lobePath(len, hw, ang), strokeC, sm, posFill));
      L.glass_body.push(elPath(lobePath(len, hw, ang + 180), strokeC, sm, negFill));
      L.glass_detail.push(elCircle(0, 0, 2.2 * sc, strokeC, 0.8, strokeC));
      if (showPhase) {
        const rPos = [Math.cos((ang * Math.PI) / 180) * len * 0.62, Math.sin((ang * Math.PI) / 180) * len * 0.62];
        const rNeg = [Math.cos(((ang + 180) * Math.PI) / 180) * len * 0.62, Math.sin(((ang + 180) * Math.PI) / 180) * len * 0.62];
        L.annotations.push(formatChemicalText("+", rPos[0], rPos[1], theme, "middle", 12 * sc, "central"));
        L.annotations.push(formatChemicalText("−", rNeg[0], rNeg[1], theme, "middle", 12 * sc, "central"));
      }
    } else if (kind === "sp") {
      const len = 50 * sc;
      const hw = 22 * sc;
      if (showAxes) L.stand_back.push(elLine(-len - 12 * sc, 0, len + 12 * sc, 0, strokeC, st, "3,2.5"));
      L.glass_body.push(elPath(lobePath(len, hw, 0), strokeC, sm, "#ffffff"));
      L.glass_body.push(elPath(lobePath(len, hw, 180), strokeC, sm, "#ffffff"));
      // Tiny opposing minor lobes inside origin for true sp shape
      L.glass_detail.push(elPath(lobePath(13 * sc, 7 * sc, 180), strokeC, st * 0.8, hatchFillColor(theme, "neg")));
      L.glass_detail.push(elPath(lobePath(13 * sc, 7 * sc, 0), strokeC, st * 0.8, hatchFillColor(theme, "neg")));
      L.glass_detail.push(elCircle(0, 0, 2.5 * sc, strokeC, 0.8, strokeC));
      if (showPhase) {
        L.annotations.push(formatChemicalText("180°", 0, -24 * sc, theme, "middle", 11 * sc, "central"));
      }
    } else if (kind === "sp2") {
      const len = 46 * sc;
      const hw = 21 * sc;
      for (const deg of [-90, 30, 150]) {
        L.glass_body.push(elPath(lobePath(len, hw, deg), strokeC, sm, "#ffffff"));
        L.glass_detail.push(elPath(lobePath(10 * sc, 5.5 * sc, deg + 180), strokeC, st * 0.7, hatchFillColor(theme, "neg")));
      }
      L.glass_detail.push(elCircle(0, 0, 2.5 * sc, strokeC, 0.8, strokeC));
      if (showPhase) {
        L.annotations.push(formatChemicalText("120°", 25 * sc, -20 * sc, theme, "middle", 10.5 * sc, "central"));
      }
    } else if (kind === "sp3") {
      const len = 46 * sc;
      const hw = 20 * sc;
      // Back lobe first
      L.stand_back.push(elPath(lobePath(len * 0.88, hw * 0.88, 12), strokeC, st, hatchFillColor(theme, "neg"), { dasharray: "3.5,2" }));
      // Two planar lobes
      L.glass_body.push(elPath(lobePath(len, hw, -90), strokeC, sm, "#ffffff"));
      L.glass_body.push(elPath(lobePath(len, hw, 152), strokeC, sm, "#ffffff"));
      // Front lobe
      L.stand_front.push(elPath(lobePath(len * 1.04, hw * 1.06, 52), strokeC, sm * 1.15, "#ffffff"));
      L.annotations.push(elCircle(0, 0, 2.6 * sc, strokeC, 0.8, strokeC));
      if (showPhase) {
        L.annotations.push(formatChemicalText("109°28′", -36 * sc, -22 * sc, theme, "middle", 10 * sc, "central"));
      }
    } else if (kind === "sigma_ss" || kind === "sigma_sp" || kind === "sigma_pp") {
      bw = 86 * sc;
      bh = 52 * sc;
      const sep = 34 * sc;
      // Bond axis
      L.stand_back.push(elLine(-bw + 6 * sc, 0, bw - 6 * sc, 0, strokeC, st, "4,3"));
      if (kind === "sigma_ss") {
        const R = 32 * sc;
        L.glass_body.push(elCircle(-sep * 0.72, 0, R, strokeC, sm, "#ffffff"));
        L.glass_body.push(elCircle(sep * 0.72, 0, R, strokeC, sm, "#ffffff"));
        // Highlight overlap lens
        const lx = 0, rx = Math.sqrt(Math.max(0, R * R - (sep * 0.72) ** 2));
        L.liquid.push(elPath(`M ${fmt(lx)},${fmt(-rx)} Q ${fmt(sep * 0.35)},0 ${fmt(lx)},${fmt(rx)} Q ${fmt(-sep * 0.35)},0 ${fmt(lx)},${fmt(-rx)} Z`, strokeC, st * 0.8, hatchFillColor(theme, "overlap")));
        L.annotations.push(formatChemicalText("+", -sep * 0.72, 0, theme, "middle", 11 * sc, "central"));
        L.annotations.push(formatChemicalText("+", sep * 0.72, 0, theme, "middle", 11 * sc, "central"));
      } else if (kind === "sigma_sp") {
        const R = 30 * sc;
        L.glass_body.push(elCircle(-34 * sc, 0, R, strokeC, sm, "#ffffff"));
        L.glass_body.push(elPath(lobePath(42 * sc, 21 * sc, 180, 32 * sc, 0), strokeC, sm, "#ffffff"));
        L.glass_body.push(elPath(lobePath(36 * sc, 19 * sc, 0, 32 * sc, 0), strokeC, sm, showPhase ? hatchFillColor(theme, "neg") : "#ffffff"));
        L.liquid.push(elPath(`M ${fmt(-10 * sc)},${fmt(-11 * sc)} Q ${fmt(-4 * sc)},0 ${fmt(-10 * sc)},${fmt(11 * sc)} Q ${fmt(-15 * sc)},0 ${fmt(-10 * sc)},${fmt(-11 * sc)} Z`, strokeC, st * 0.8, hatchFillColor(theme, "overlap")));
        L.annotations.push(formatChemicalText("+", -34 * sc, 0, theme, "middle", 11 * sc, "central"));
        L.annotations.push(formatChemicalText("+", 32 * sc, 0, theme, "middle", 11 * sc, "central"));
      } else {
        // sigma_pp
        L.glass_body.push(elPath(lobePath(40 * sc, 20 * sc, 180, -36 * sc, 0), strokeC, sm, showPhase ? hatchFillColor(theme, "neg") : "#ffffff"));
        L.glass_body.push(elPath(lobePath(43 * sc, 21 * sc, 0, -36 * sc, 0), strokeC, sm, "#ffffff"));
        L.glass_body.push(elPath(lobePath(43 * sc, 21 * sc, 180, 36 * sc, 0), strokeC, sm, "#ffffff"));
        L.glass_body.push(elPath(lobePath(40 * sc, 20 * sc, 0, 36 * sc, 0), strokeC, sm, showPhase ? hatchFillColor(theme, "neg") : "#ffffff"));
        L.liquid.push(elPath(`M ${fmt(-6 * sc)},${fmt(-9 * sc)} Q ${fmt(0)},${fmt(-13 * sc)} ${fmt(6 * sc)},${fmt(-9 * sc)} Q ${fmt(10 * sc)},0 ${fmt(6 * sc)},${fmt(9 * sc)} Q ${fmt(0)},${fmt(13 * sc)} ${fmt(-6 * sc)},${fmt(9 * sc)} Q ${fmt(-10 * sc)},0 ${fmt(-6 * sc)},${fmt(-9 * sc)} Z`, strokeC, st * 0.8, hatchFillColor(theme, "overlap")));
        L.annotations.push(formatChemicalText("+", -36 * sc, 0, theme, "middle", 11 * sc, "central"));
        L.annotations.push(formatChemicalText("+", 36 * sc, 0, theme, "middle", 11 * sc, "central"));
      }
    } else if (kind === "pi_pp") {
      bw = 74 * sc;
      bh = 62 * sc;
      const dx = 22 * sc;
      const len = 42 * sc, hw = 20 * sc;
      L.stand_back.push(elLine(-dx - 24 * sc, 0, dx + 24 * sc, 0, strokeC, st, "4,3"));
      // Left & right parallel p orbitals
      for (const px of [-dx, dx]) {
        L.glass_body.push(elPath(lobePath(len, hw, -90, px, 0), strokeC, sm, "#ffffff"));
        L.glass_body.push(elPath(lobePath(len, hw, 90, px, 0), strokeC, sm, showPhase ? hatchFillColor(theme, "neg") : "#ffffff"));
        L.glass_detail.push(elCircle(px, 0, 2.2 * sc, strokeC, 0.8, strokeC));
      }
      // Side-by-side shoulder overlap bridges
      L.liquid.push(
        elPath(`M ${fmt(-dx + 3 * sc)},${fmt(-len * 0.72)} Q 0,${fmt(-len * 0.86)} ${fmt(dx - 3 * sc)},${fmt(-len * 0.72)} L ${fmt(dx - 5 * sc)},${fmt(-len * 0.42)} Q 0,${fmt(-len * 0.34)} ${fmt(-dx + 5 * sc)},${fmt(-len * 0.42)} Z`, strokeC, st, hatchFillColor(theme, "overlap"), { dasharray: "3,2" }),
        elPath(`M ${fmt(-dx + 3 * sc)},${fmt(len * 0.72)} Q 0,${fmt(len * 0.86)} ${fmt(dx - 3 * sc)},${fmt(len * 0.72)} L ${fmt(dx - 5 * sc)},${fmt(len * 0.42)} Q 0,${fmt(len * 0.34)} ${fmt(-dx + 5 * sc)},${fmt(len * 0.42)} Z`, strokeC, st, hatchFillColor(theme, "overlap"), { dasharray: "3,2" })
      );
      if (showPhase) {
        L.annotations.push(formatChemicalText("+", -dx, -len * 0.62, theme, "middle", 10 * sc, "central"));
        L.annotations.push(formatChemicalText("+", dx, -len * 0.62, theme, "middle", 10 * sc, "central"));
        L.annotations.push(formatChemicalText("−", -dx, len * 0.62, theme, "middle", 10 * sc, "central"));
        L.annotations.push(formatChemicalText("−", dx, len * 0.62, theme, "middle", 10 * sc, "central"));
      }
    }

    if (showLabel) {
      const title = ORBITAL_TITLES[kind] || kind;
      L.annotations.push(formatChemicalText(title, 0, bh - 4 * sc, theme, "middle", 12 * sc, "central"));
    }

    const anchors = {
      center: [0, 0],
      top: [0, -bh + 8],
      bottom: [0, bh + 6],
      left: [-bw, 0],
      right: [bw, 0],
    };
    return finalizePart("orbital_cloud", L, anchors, [-bw, -bh, bw, bh + 12], x, y, 0);
  }

  // 2. VSEPR 空间构型模型
  const VSEPR_SPECS = {
    linear: {
      name: "直线形", angle: "180°", anglePair: [0, 1],
      bonds: [
        { x: -46, y: 0, type: "plane" },
        { x: 46, y: 0, type: "plane" },
      ],
      lones: [],
      poly: [],
    },
    bent_1e: {
      name: "V 形 (sp²)", angle: "≈119°", anglePair: [0, 1],
      bonds: [
        { x: -38, y: 24, type: "plane" },
        { x: 38, y: 24, type: "plane" },
      ],
      lones: [{ deg: -90, len: 38 }],
      poly: [],
    },
    bent_2e: {
      name: "V 形 (sp³)", angle: "104.5°", anglePair: [0, 1],
      bonds: [
        { x: -36, y: 27, type: "plane" },
        { x: 36, y: 27, type: "plane" },
      ],
      lones: [{ deg: -62, len: 34 }, { deg: -118, len: 34 }],
      poly: [],
    },
    trigonal_planar: {
      name: "平面三角形", angle: "120°", anglePair: [0, 1],
      bonds: [
        { x: 0, y: -44, type: "plane" },
        { x: -38, y: 22, type: "plane" },
        { x: 38, y: 22, type: "plane" },
      ],
      lones: [],
      poly: [[0, 1], [1, 2], [2, 0]],
    },
    trigonal_pyramidal: {
      name: "三角锥形", angle: "107°", anglePair: [0, 1],
      bonds: [
        { x: -38, y: 22, type: "plane" },
        { x: 10, y: 34, type: "front" },
        { x: 38, y: 12, type: "back" },
      ],
      lones: [{ deg: -90, len: 38 }],
      poly: [[0, 1], [1, 2], [2, 0]],
    },
    tetrahedral: {
      name: "正四面体", angle: "109°28′", anglePair: [0, 1],
      bonds: [
        { x: 0, y: -44, type: "plane" },
        { x: -38, y: 18, type: "plane" },
        { x: 14, y: 36, type: "front" },
        { x: 40, y: 8, type: "back" },
      ],
      lones: [],
      poly: [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]],
    },
    trigonal_bipyramidal: {
      name: "三角双锥", angle: "120°", anglePair: [2, 3],
      bonds: [
        { x: 0, y: -46, type: "plane" },
        { x: 0, y: 46, type: "plane" },
        { x: -42, y: 0, type: "plane" },
        { x: 26, y: 18, type: "front" },
        { x: 28, y: -15, type: "back" },
      ],
      lones: [],
      poly: [[0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [4, 2]],
    },
    octahedral: {
      name: "正八面体", angle: "90°", anglePair: [0, 2],
      bonds: [
        { x: 0, y: -46, type: "plane" },
        { x: 0, y: 46, type: "plane" },
        { x: -34, y: 14, type: "front" },
        { x: 28, y: 14, type: "front" },
        { x: -28, y: -14, type: "back" },
        { x: 34, y: -14, type: "back" },
      ],
      lones: [],
      poly: [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 3], [3, 5], [5, 4], [4, 2]],
    },
    square_planar: {
      name: "平面正方形", angle: "90°", anglePair: [0, 1],
      bonds: [
        { x: -34, y: 14, type: "front" },
        { x: 28, y: 14, type: "front" },
        { x: -28, y: -14, type: "back" },
        { x: 34, y: -14, type: "back" },
      ],
      lones: [{ deg: -90, len: 36 }, { deg: 90, len: 36 }],
      poly: [[0, 1], [1, 3], [3, 2], [2, 0]],
    },
  };

  function drawWedgeOrStick(L, bx, by, bondType, renderStyle, theme, sc, trimCenter, trimTip) {
    const len = Math.hypot(bx, by) || 1;
    const ux = bx / len, uy = by / len;
    const nx = -uy, ny = ux;
    const sx = ux * trimCenter, sy = uy * trimCenter;
    const ex = bx - ux * trimTip, ey = by - uy * trimTip;
    const strokeC = theme.strokeColor;

    if (renderStyle === "wedge") {
      if (bondType === "front") {
        const hw = 4.2 * sc;
        L.glass_detail.push(
          elPolygon([[sx, sy], [ex + nx * hw, ey + ny * hw], [ex - nx * hw, ey - ny * hw]], strokeC, 1.1, strokeC)
        );
      } else if (bondType === "back") {
        const steps = 6;
        for (let i = 1; i <= steps; i++) {
          const t = i / (steps + 0.5);
          const px = sx + (ex - sx) * t;
          const py = sy + (ey - sy) * t;
          const hw = (1.2 + 2.8 * t) * sc;
          L.stand_back.push(elLine(px - nx * hw, py - ny * hw, px + nx * hw, py + ny * hw, strokeC, 1.25 * sc));
        }
      } else {
        L.glass_detail.push(elLine(sx, sy, ex, ey, strokeC, 1.65 * sc));
      }
      return;
    }

    // Ball-and-stick mode: double-line stick for visual 3D rod
    const sw = bondType === "back" ? 2.4 * sc : bondType === "front" ? 3.4 * sc : 2.9 * sc;
    const targetLayer = bondType === "back" ? L.stand_back : L.glass_detail;
    targetLayer.push(elLine(sx, sy, ex, ey, strokeC, sw));
    targetLayer.push(elLine(sx, sy, ex, ey, "#ffffff", Math.max(0.8, sw - 1.5 * sc)));
  }

  function buildVseprModel(x, y, theme, p = {}) {
    const L = emptyLayers();
    const geom = p.geometry || "tetrahedral";
    const spec = VSEPR_SPECS[geom] || VSEPR_SPECS.tetrahedral;
    const renderStyle = p.render_style || "ball_stick";
    const showLone = p.show_lone_pairs !== false;
    const showAngle = p.show_angle !== false;
    const showPoly = p.show_polyhedron !== false;
    const showTitle = p.show_title !== false;
    const cLabel = String(p.center_label ?? "").trim();
    const lLabel = String(p.ligand_label ?? "").trim();
    const sc = Number(p.scale ?? 1.0);
    const strokeC = theme.strokeColor;

    // Optional polyhedron dashed frame behind bonds
    if (showPoly && spec.poly.length) {
      for (const [i, j] of spec.poly) {
        const b1 = spec.bonds[i], b2 = spec.bonds[j];
        if (b1 && b2) {
          L.stand_back.push(elLine(b1.x * sc, b1.y * sc, b2.x * sc, b2.y * sc, strokeC, 0.9 * sc, "3.5,3"));
        }
      }
    }

    // Lone pair electron cloud lobes
    if (showLone && spec.lones.length) {
      for (const lp of spec.lones) {
        const lpLen = lp.len * sc;
        L.stand_back.push(elPath(lobePath(lpLen, 16 * sc, lp.deg), strokeC, 1.25 * sc, hatchFillColor(theme, "neg"), { dasharray: "3,2" }));
        const rad = (lp.deg * Math.PI) / 180;
        const dCenter = lpLen * 0.66;
        const px = Math.cos(rad) * dCenter, py = Math.sin(rad) * dCenter;
        const nx = -Math.sin(rad) * 3.6 * sc, ny = Math.cos(rad) * 3.6 * sc;
        L.glass_detail.push(elCircle(px + nx, py + ny, 1.8 * sc, strokeC, 0, strokeC));
        L.glass_detail.push(elCircle(px - nx, py - ny, 1.8 * sc, strokeC, 0, strokeC));
      }
    }

    const rCenter = renderStyle === "ball_stick" ? 12 * sc : (cLabel ? 11 * sc : 4 * sc);
    const rLig = (t) => (renderStyle === "ball_stick" ? (t === "back" ? 7.5 : t === "front" ? 10 : 8.8) * sc : (lLabel ? 10 * sc : 4 * sc));

    // Bonds
    for (const b of spec.bonds) {
      drawWedgeOrStick(L, b.x * sc, b.y * sc, b.type, renderStyle, theme, sc, rCenter * 0.88, rLig(b.type) * 0.88);
    }

    // Atoms (sorted back -> plane -> center -> front)
    const drawAtomSphere = (ax, ay, radius, label, isCenter, layerArr, depthType = "plane") => {
      if (renderStyle === "ball_stick") {
        let fill = isCenter ? (theme.name === "slide-tint" ? "#bfdbfe" : "#444444") : "#ffffff";
        if (!isCenter && depthType === "back") fill = "#f1f5f9";
        layerArr.push(elCircle(ax, ay, radius, strokeC, 1.45 * sc, fill));
        // Gloss highlight dot
        layerArr.push(elCircle(ax - radius * 0.3, ay - radius * 0.3, radius * 0.22, "none", 0, isCenter ? "rgba(255,255,255,0.65)" : "#ffffff"));
        if (label) {
          const textCol = isCenter && fill === "#444444" ? "#ffffff" : strokeC;
          layerArr.push(`<text x="${fmt(ax)}" y="${fmt(ay)}" fill="${textCol}" font-family="${esc(theme.fontLatin)}" font-size="${fmt(radius * 1.15)}" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc(label)}</text>`);
        }
      } else {
        if (label) {
          layerArr.push(elCircle(ax, ay, radius, "none", 0, "#ffffff"));
          layerArr.push(formatChemicalText(label, ax, ay, theme, "middle", 14.5 * sc, "central"));
        } else {
          layerArr.push(elCircle(ax, ay, isCenter ? 4.2 * sc : 3.2 * sc, strokeC, 1.2 * sc, isCenter ? strokeC : "#ffffff"));
        }
      }
    };

    for (const b of spec.bonds.filter((x) => x.type === "back")) {
      drawAtomSphere(b.x * sc, b.y * sc, rLig("back"), lLabel, false, L.stand_back, "back");
    }
    for (const b of spec.bonds.filter((x) => x.type === "plane")) {
      drawAtomSphere(b.x * sc, b.y * sc, rLig("plane"), lLabel, false, L.glass_body, "plane");
    }
    drawAtomSphere(0, 0, rCenter, cLabel, true, L.glass_body, "plane");
    for (const b of spec.bonds.filter((x) => x.type === "front")) {
      drawAtomSphere(b.x * sc, b.y * sc, rLig("front"), lLabel, false, L.stand_front, "front");
    }

    // Bond angle arc & label
    if (showAngle && spec.anglePair.length === 2) {
      const b1 = spec.bonds[spec.anglePair[0]], b2 = spec.bonds[spec.anglePair[1]];
      if (b1 && b2) {
        let a1 = Math.atan2(b1.y, b1.x), a2 = Math.atan2(b2.y, b2.x);
        let diff = a2 - a1;
        while (diff <= -Math.PI) diff += 2 * Math.PI;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        const rArc = 18 * sc;
        const p1 = [Math.cos(a1) * rArc, Math.sin(a1) * rArc];
        const p2 = [Math.cos(a1 + diff) * rArc, Math.sin(a1 + diff) * rArc];
        const sweep = diff >= 0 ? 1 : 0;
        L.annotations.push(elPath(`M ${fmt(p1[0])},${fmt(p1[1])} A ${fmt(rArc)},${fmt(rArc)} 0 0 ${sweep} ${fmt(p2[0])},${fmt(p2[1])}`, strokeC, 1.0 * sc, "none"));
        const midA = a1 + diff * 0.5;
        const tx = Math.cos(midA) * (rArc + 10.5 * sc);
        const ty = Math.sin(midA) * (rArc + 10.5 * sc);
        L.annotations.push(
          `<g style="paint-order:stroke;stroke:#ffffff;stroke-width:${fmt(3.2 * sc)}px;stroke-linejoin:round;">` +
          formatChemicalText(spec.angle, tx, ty, theme, "middle", 10.2 * sc, "central") +
          `</g>`
        );
      }
    }

    if (showTitle) {
      L.annotations.push(formatChemicalText(spec.name, 0, 62 * sc, theme, "middle", 12.5 * sc, "central"));
    }

    const bw = 64 * sc, bh = 74 * sc;
    return finalizePart("vsepr_model", L, {
      center: [0, 0],
      top: [0, -56 * sc],
      bottom: [0, 66 * sc],
      left: [-56 * sc, 0],
      right: [56 * sc, 0],
    }, [-bw, -60 * sc, bw, bh], x, y, 0);
  }

  // 3. 原子 / 离子结构示意图
  const ATOM_SHELL_PRESETS = {
    Na: { nucleus: "+11", shells: "2,8,1" },
    "Na+": { nucleus: "+11", shells: "2,8" },
    Cl: { nucleus: "+17", shells: "2,8,7" },
    "Cl-": { nucleus: "+17", shells: "2,8,8" },
    O: { nucleus: "+8", shells: "2,6" },
    "O2-": { nucleus: "+8", shells: "2,8" },
    C: { nucleus: "+6", shells: "2,4" },
    N: { nucleus: "+7", shells: "2,5" },
    S: { nucleus: "+16", shells: "2,8,6" },
    "S2-": { nucleus: "+16", shells: "2,8,8" },
    "Mg2+": { nucleus: "+12", shells: "2,8" },
    "Al3+": { nucleus: "+13", shells: "2,8" },
    Fe: { nucleus: "+26", shells: "2,8,14,2" },
  };

  function buildAtomShell(x, y, theme, p = {}) {
    const L = emptyLayers();
    const presetKey = p.preset || "Na";
    const tpl = ATOM_SHELL_PRESETS[presetKey];
    const nucStr = String((presetKey !== "custom" && tpl ? tpl.nucleus : p.nucleus) || "+11").trim();
    const shellStr = String((presetKey !== "custom" && tpl ? tpl.shells : p.shells) || "2,8,1").trim();
    const counts = shellStr.split(/[,，\s/]+/).map((s) => s.trim()).filter(Boolean);
    const sc = Number(p.scale ?? 1.0);
    const strokeC = theme.strokeColor;

    const rNuc = 16 * sc;
    const cx = -Math.max(10, counts.length * 6) * sc;
    L.glass_body.push(elCircle(cx, 0, rNuc, strokeC, 1.5 * sc, "#ffffff"));
    L.annotations.push(formatChemicalText(nucStr, cx, 0, theme, "middle", 13.5 * sc, "central"));

    const stepR = 13 * sc;
    const angSpan = (48 * Math.PI) / 180;

    counts.forEach((cnt, idx) => {
      const r = rNuc + (idx + 1) * stepR;
      const gapHalfH = (cnt.length >= 2 ? 10.5 : 8.0) * sc;
      const gapSpan = Math.min((28 * Math.PI) / 180, Math.asin(Math.min(0.45, gapHalfH / r)));
      const top1 = [cx + r * Math.cos(-angSpan), r * Math.sin(-angSpan)];
      const top2 = [cx + r * Math.cos(-gapSpan), r * Math.sin(-gapSpan)];
      const bot1 = [cx + r * Math.cos(gapSpan), r * Math.sin(gapSpan)];
      const bot2 = [cx + r * Math.cos(angSpan), r * Math.sin(angSpan)];
      L.glass_detail.push(elPath(`M ${fmt(top1[0])},${fmt(top1[1])} A ${fmt(r)},${fmt(r)} 0 0 1 ${fmt(top2[0])},${fmt(top2[1])}`, strokeC, 1.35 * sc, "none"));
      L.glass_detail.push(elPath(`M ${fmt(bot1[0])},${fmt(bot1[1])} A ${fmt(r)},${fmt(r)} 0 0 1 ${fmt(bot2[0])},${fmt(bot2[1])}`, strokeC, 1.35 * sc, "none"));
      L.annotations.push(formatChemicalText(cnt, cx + r, 0, theme, "middle", 12.5 * sc, "central"));
    });

    const maxR = rNuc + Math.max(1, counts.length) * stepR + 14 * sc;
    const bbox = [cx - rNuc - 8 * sc, -maxR * 0.72, cx + maxR, maxR * 0.72];
    return finalizePart("atom_shell", L, {
      center: [(bbox[0] + bbox[2]) * 0.5, 0],
      left: [bbox[0], 0],
      right: [bbox[2], 0],
      top: [(bbox[0] + bbox[2]) * 0.5, bbox[1]],
      bottom: [(bbox[0] + bbox[2]) * 0.5, bbox[3]],
    }, bbox, x, y, 0);
  }

  // 4. 核外电子排布图 / 轨道表示式
  const ORBITAL_BOX_PRESETS = {
    C_ground: "1s:2 | 2s:2 | 2p:1,1,0",
    N_ground: "1s:2 | 2s:2 | 2p:1,1,1",
    O_ground: "1s:2 | 2s:2 | 2p:2,1,1",
    Fe_valence: "3d:2,1,1,1,1 | 4s:2",
    "Fe3+_valence": "3d:1,1,1,1,1 | 4s:0",
    Cu_valence: "3d:2,2,2,2,2 | 4s:1",
    Cr_valence: "3d:1,1,1,1,1 | 4s:1",
    pauli_error: "1s:2 | 2s:2bad | 2p:1,1,0",
  };

  function drawSpinArrow(L, ax, yTop, yBot, dirUp, arrowStyle, strokeC, sc) {
    const sw = 1.25 * sc;
    L.annotations.push(elLine(ax, yTop, ax, yBot, strokeC, sw));
    const headLen = 4.2 * sc;
    const headW = 2.6 * sc;
    if (dirUp) {
      L.annotations.push(elLine(ax, yTop, ax - headW, yTop + headLen, strokeC, sw));
      if (arrowStyle === "full") {
        L.annotations.push(elLine(ax, yTop, ax + headW, yTop + headLen, strokeC, sw));
      }
    } else {
      L.annotations.push(elLine(ax, yBot, ax + headW, yBot - headLen, strokeC, sw));
      if (arrowStyle === "full") {
        L.annotations.push(elLine(ax, yBot, ax - headW, yBot - headLen, strokeC, sw));
      }
    }
  }

  function buildOrbitalBox(x, y, theme, p = {}) {
    const L = emptyLayers();
    const presetKey = p.preset || "N_ground";
    const notationStr = String((presetKey !== "custom" && ORBITAL_BOX_PRESETS[presetKey]) ? ORBITAL_BOX_PRESETS[presetKey] : (p.notation || "1s:2 | 2s:2 | 2p:1,1,1"));
    const arrowStyle = p.arrow_style || "half";
    const sc = Number(p.scale ?? 1.0);
    const strokeC = theme.strokeColor;

    const groups = notationStr.split("|").map((g) => g.trim()).filter(Boolean).map((g) => {
      const [sub, cellsRaw] = g.split(":");
      const cells = (cellsRaw || "0").split(/[,，\s]+/).map((c) => c.trim()).filter(Boolean);
      return { sub: (sub || "").trim(), cells };
    });

    const boxS = 22 * sc;
    const gap = 11 * sc;
    const totalW = groups.reduce((acc, g, idx) => acc + g.cells.length * boxS + (idx > 0 ? gap : 0), 0);
    let curX = -totalW * 0.5;
    const yTop = -boxS * 0.5;

    for (const grp of groups) {
      const gw = grp.cells.length * boxS;
      L.glass_body.push(elRect(curX, yTop, gw, boxS, strokeC, 1.35 * sc, "#ffffff"));
      for (let i = 1; i < grp.cells.length; i++) {
        L.glass_detail.push(elLine(curX + i * boxS, yTop, curX + i * boxS, yTop + boxS, strokeC, 1.1 * sc));
      }

      grp.cells.forEach((tok, ci) => {
        const cx = curX + (ci + 0.5) * boxS;
        const ay1 = yTop + 4 * sc, ay2 = yTop + boxS - 4 * sc;
        if (tok === "2") {
          drawSpinArrow(L, cx - 3.6 * sc, ay1, ay2, true, arrowStyle, strokeC, sc);
          drawSpinArrow(L, cx + 3.6 * sc, ay1, ay2, false, arrowStyle, strokeC, sc);
        } else if (tok === "2bad") {
          drawSpinArrow(L, cx - 3.6 * sc, ay1, ay2, true, arrowStyle, strokeC, sc);
          drawSpinArrow(L, cx + 3.6 * sc, ay1, ay2, true, arrowStyle, strokeC, sc);
        } else if (tok === "1") {
          drawSpinArrow(L, cx, ay1, ay2, true, arrowStyle, strokeC, sc);
        } else if (tok === "-1") {
          drawSpinArrow(L, cx, ay1, ay2, false, arrowStyle, strokeC, sc);
        }
      });

      if (grp.sub) {
        L.annotations.push(formatChemicalText(grp.sub, curX + gw * 0.5, yTop + boxS + 12 * sc, theme, "middle", 12 * sc, "central"));
      }
      curX += gw + gap;
    }

    const hw = Math.max(40, totalW * 0.5 + 8 * sc);
    const topB = yTop - 6 * sc, botB = yTop + boxS + 22 * sc;
    return finalizePart("orbital_box", L, {
      center: [0, 0],
      left: [-hw, 0],
      right: [hw, 0],
      top: [0, topB],
      bottom: [0, botB],
    }, [-hw, topB, hw, botB], x, y, 0);
  }

  // 5. 常见晶体晶胞模型 (sc / bcc / fcc / nacl / cscl / diamond)
  const CRYSTAL_TITLES = {
    sc: "简单立方晶胞",
    bcc: "体心立方晶胞 (bcc)",
    fcc: "面心立方晶胞 (fcc)",
    nacl: "NaCl 晶胞 (●Na⁺ ○Cl⁻)",
    cscl: "CsCl 晶胞 (●Cs⁺ ○Cl⁻)",
    diamond: "金刚石 / 晶体硅晶胞",
  };

  function buildCrystalCell(x, y, theme, p = {}) {
    const L = emptyLayers();
    const kind = p.kind || "nacl";
    const showCoords = p.show_coords !== false;
    const showLegend = p.show_legend !== false;
    const sc = Number(p.scale ?? 1.0);
    const strokeC = theme.strokeColor;

    const S = 88 * sc;
    const dxW = S * 0.38;
    const dyW = -S * 0.28;
    // Project 3D crystal coordinates (u,v,w) in [0,1]^3; w=0 front, w=1 back
    const proj = (u, v, w) => [
      (u - 0.5) * S + (w - 0.5) * dxW,
      (0.5 - v) * S + (w - 0.5) * dyW,
    ];

    // Cube corners & edges
    const backEdges = [
      [[0, 0, 1], [1, 0, 1]],
      [[0, 0, 1], [0, 1, 1]],
      [[0, 0, 1], [0, 0, 0]],
    ];
    const frontEdges = [
      [[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [1, 1, 0]], [[1, 1, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 0]],
      [[0, 1, 1], [1, 1, 1]], [[1, 1, 1], [1, 0, 1]],
      [[0, 1, 0], [0, 1, 1]], [[1, 1, 0], [1, 1, 1]], [[1, 0, 0], [1, 0, 1]],
    ];

    for (const [a, b] of backEdges) {
      const pa = proj(...a), pb = proj(...b);
      L.stand_back.push(elLine(pa[0], pa[1], pb[0], pb[1], strokeC, 1.0 * sc, "3.5,2.5"));
    }
    for (const [a, b] of frontEdges) {
      const pa = proj(...a), pb = proj(...b);
      L.glass_body.push(elLine(pa[0], pa[1], pb[0], pb[1], strokeC, 1.25 * sc));
    }

    const corners = [
      [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
      [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
    ];
    const faces = [
      [0.5, 0.5, 0], [0.5, 0.5, 1],
      [0.5, 0, 0.5], [0.5, 1, 0.5],
      [0, 0.5, 0.5], [1, 0.5, 0.5],
    ];
    const edges = [
      [0.5, 0, 0], [0.5, 1, 0], [0.5, 0, 1], [0.5, 1, 1],
      [0, 0.5, 0], [1, 0.5, 0], [0, 0.5, 1], [1, 0.5, 1],
      [0, 0, 0.5], [1, 0, 0.5], [0, 1, 0.5], [1, 1, 0.5],
    ];

    const spheres = []; // { u,v,w, r, fill }
    const addSphere = (pt, r, fill) => spheres.push({ u: pt[0], v: pt[1], w: pt[2], r: r * sc, fill });

    const lightFill = "#ffffff";
    const midFill = theme.name === "slide-tint" ? "#bfdbfe" : "#cbd5e1";
    const darkFill = strokeC;

    if (kind === "sc") {
      corners.forEach((c) => addSphere(c, 5.2, lightFill));
    } else if (kind === "bcc") {
      corners.forEach((c) => addSphere(c, 5.0, lightFill));
      addSphere([0.5, 0.5, 0.5], 6.4, darkFill);
      if (showCoords) {
        const pc = proj(0.5, 0.5, 0.5);
        for (const c of [[0, 0, 0], [1, 1, 1], [1, 0, 0], [0, 1, 1]]) {
          const p2 = proj(...c);
          L.stand_back.push(elLine(pc[0], pc[1], p2[0], p2[1], strokeC, 0.9 * sc, "2.5,2.5"));
        }
      }
    } else if (kind === "fcc") {
      corners.forEach((c) => addSphere(c, 4.8, lightFill));
      faces.forEach((f) => addSphere(f, 4.8, midFill));
      if (showCoords) {
        // Connect front face diagonals
        const p0 = proj(0, 0, 0), p1 = proj(1, 1, 0), p2 = proj(1, 0, 0), p3 = proj(0, 1, 0);
        L.stand_back.push(elLine(p0[0], p0[1], p1[0], p1[1], strokeC, 0.85 * sc, "2.5,2.5"));
        L.stand_back.push(elLine(p2[0], p2[1], p3[0], p3[1], strokeC, 0.85 * sc, "2.5,2.5"));
      }
    } else if (kind === "nacl") {
      corners.forEach((c) => addSphere(c, 5.4, lightFill));
      faces.forEach((f) => addSphere(f, 5.4, lightFill));
      edges.forEach((e) => addSphere(e, 3.6, darkFill));
      addSphere([0.5, 0.5, 0.5], 3.8, darkFill);
      if (showCoords) {
        for (const f of faces) {
          const pf = proj(...f), pc = proj(0.5, 0.5, 0.5);
          L.glass_detail.push(elLine(pc[0], pc[1], pf[0], pf[1], strokeC, 0.95 * sc, "2.5,2"));
        }
      }
    } else if (kind === "cscl") {
      corners.forEach((c) => addSphere(c, 5.4, lightFill));
      addSphere([0.5, 0.5, 0.5], 6.4, darkFill);
      if (showCoords) {
        const pc = proj(0.5, 0.5, 0.5);
        for (const c of corners) {
          const p2 = proj(...c);
          L.stand_back.push(elLine(pc[0], pc[1], p2[0], p2[1], strokeC, 0.9 * sc, "2.5,2.5"));
        }
      }
    } else if (kind === "diamond") {
      corners.forEach((c) => addSphere(c, 4.4, lightFill));
      faces.forEach((f) => addSphere(f, 4.4, lightFill));
      const tetCenters = [
        { pos: [0.25, 0.25, 0.25], nbrs: [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]] },
        { pos: [0.75, 0.75, 0.25], nbrs: [[1, 1, 0], [0.5, 0.5, 0], [0.5, 1, 0.5], [1, 0.5, 0.5]] },
        { pos: [0.75, 0.25, 0.75], nbrs: [[1, 0, 1], [0.5, 0, 0.5], [1, 0.5, 0.5], [0.5, 0.5, 1]] },
        { pos: [0.25, 0.75, 0.75], nbrs: [[0, 1, 1], [0, 0.5, 0.5], [0.5, 1, 0.5], [0.5, 0.5, 1]] },
      ];
      for (const tc of tetCenters) {
        addSphere(tc.pos, 4.8, darkFill);
        const pc = proj(...tc.pos);
        for (const nb of tc.nbrs) {
          const pn = proj(...nb);
          L.glass_detail.push(elLine(pc[0], pc[1], pn[0], pn[1], strokeC, 1.45 * sc));
        }
      }
      if (showCoords) {
        // Faint midline grid on front face to indicate 8 sub-octants
        const mx1 = proj(0.5, 0, 0), mx2 = proj(0.5, 1, 0);
        const my1 = proj(0, 0.5, 0), my2 = proj(1, 0.5, 0);
        L.stand_back.push(elLine(mx1[0], mx1[1], mx2[0], mx2[1], strokeC, 0.8 * sc, "2,2.5"));
        L.stand_back.push(elLine(my1[0], my1[1], my2[0], my2[1], strokeC, 0.8 * sc, "2,2.5"));
      }
    }

    // Painter's depth sort (back w=1 to front w=0)
    spheres.sort((a, b) => b.w - a.w || a.v - b.v);
    for (const sp of spheres) {
      const [sx, sy] = proj(sp.u, sp.v, sp.w);
      const targetLayer = sp.w > 0.65 ? L.glass_body : L.stand_front;
      targetLayer.push(elCircle(sx, sy, sp.r, strokeC, 1.15 * sc, sp.fill));
      if (sp.fill === darkFill && sp.r > 3.5) {
        targetLayer.push(elCircle(sx - sp.r * 0.28, sy - sp.r * 0.28, sp.r * 0.22, "none", 0, "rgba(255,255,255,0.65)"));
      }
    }

    const botY = 0.5 * S + Math.abs(dyW) * 0.5 + 16 * sc;
    if (showLegend) {
      L.annotations.push(formatChemicalText(CRYSTAL_TITLES[kind] || kind, 0, botY, theme, "middle", 11.5 * sc, "central"));
    }

    const hw = (S * 0.5 + dxW * 0.5 + 12 * sc);
    const hhTop = -(S * 0.5 + Math.abs(dyW) * 0.5 + 10 * sc);
    const hhBot = botY + 10 * sc;
    return finalizePart("crystal_cell", L, {
      center: [0, 0],
      left: [-hw, 0],
      right: [hw, 0],
      top: [0, hhTop],
      bottom: [0, hhBot],
    }, [-hw, hhTop, hw, hhBot], x, y, 0);
  }

  registerItems(
    "物质结构与性质",
    [
      {
        type: "orbital_cloud",
        label: "电子云与原子轨道",
        defaults: { kind: "pz", show_axes: true, show_phase: true, show_label: true, scale: 1.0 },
        schema: [
          {
            key: "kind",
            label: "轨道/成键类型",
            type: "select",
            options: [
              ["s_dots", "s 球形电子云 (概率点图)"],
              ["s_contour", "s 电子云轮廓图"],
              ["pz", "2pz 哑铃形轨道"],
              ["px", "2px 哑铃形轨道"],
              ["py", "2py 哑铃形轨道"],
              ["sp", "sp 杂化轨道 (180°)"],
              ["sp2", "sp² 杂化轨道 (120°)"],
              ["sp3", "sp³ 杂化轨道 (109°28′)"],
              ["sigma_ss", "s-s σ 键 (头碰头)"],
              ["sigma_sp", "s-p σ 键 (头碰头)"],
              ["sigma_pp", "p-p σ 键 (头碰头)"],
              ["pi_pp", "p-p π 键 (肩并肩)"],
            ],
          },
          { key: "show_axes", label: "显示 xyz 轴", type: "boolean" },
          { key: "show_phase", label: "相位着色/角注", type: "boolean" },
          { key: "show_label", label: "显示名称标注", type: "boolean" },
          { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.6, step: 0.05 },
        ],
      },
      {
        type: "vsepr_model",
        label: "VSEPR 空间构型",
        defaults: {
          geometry: "tetrahedral",
          render_style: "ball_stick",
          show_lone_pairs: true,
          show_angle: true,
          show_polyhedron: true,
          show_title: true,
          center_label: "",
          ligand_label: "",
          scale: 1.0,
        },
        schema: [
          {
            key: "geometry",
            label: "VSEPR 构型",
            type: "select",
            options: [
              ["linear", "直线形 (AB₂, 180°)"],
              ["bent_1e", "V 形 (AB₂E, ≈119°)"],
              ["bent_2e", "V 形 (AB₂E₂, 104.5°)"],
              ["trigonal_planar", "平面三角形 (AB₃, 120°)"],
              ["trigonal_pyramidal", "三角锥形 (AB₃E, 107°)"],
              ["tetrahedral", "正四面体 (AB₄, 109°28′)"],
              ["trigonal_bipyramidal", "三角双锥 (AB₅)"],
              ["octahedral", "正八面体 (AB₆, 90°)"],
              ["square_planar", "平面正方形 (AB₄E₂)"],
            ],
          },
          {
            key: "render_style",
            label: "绘制样式",
            type: "select",
            options: [
              ["ball_stick", "球棍立体模型"],
              ["wedge", "楔形虚线结构"],
            ],
          },
          { key: "show_lone_pairs", label: "显示孤电子对瓣", type: "boolean" },
          { key: "show_angle", label: "显示键角弧线", type: "boolean" },
          { key: "show_polyhedron", label: "多面体虚线框", type: "boolean" },
          { key: "show_title", label: "底部构型名称", type: "boolean" },
          { key: "center_label", label: "中心原子(如C/N)", type: "text" },
          { key: "ligand_label", label: "配位原子(如H/Cl)", type: "text" },
          { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.6, step: 0.05 },
        ],
      },
      {
        type: "atom_shell",
        label: "原子结构示意图",
        defaults: { preset: "Na", nucleus: "+11", shells: "2,8,1", scale: 1.0 },
        schema: [
          {
            key: "preset",
            label: "常见模板",
            type: "select",
            options: [
              ["Na", "Na (+11: 2,8,1)"],
              ["Na+", "Na⁺ (+11: 2,8)"],
              ["Cl", "Cl (+17: 2,8,7)"],
              ["Cl-", "Cl⁻ (+17: 2,8,8)"],
              ["O", "O (+8: 2,6)"],
              ["O2-", "O²⁻ (+8: 2,8)"],
              ["Mg2+", "Mg²⁺ (+12: 2,8)"],
              ["Al3+", "Al³⁺ (+13: 2,8)"],
              ["S", "S (+16: 2,8,6)"],
              ["S2-", "S²⁻ (+16: 2,8,8)"],
              ["Fe", "Fe (+26: 2,8,14,2)"],
              ["custom", "自定义核电荷与电子层"],
            ],
          },
          { key: "nucleus", label: "核电荷数", type: "text" },
          { key: "shells", label: "电子层(逗号隔开)", type: "text" },
          { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.6, step: 0.05 },
        ],
      },
      {
        type: "orbital_box",
        label: "电子排布图(轨道式)",
        defaults: { preset: "N_ground", notation: "1s:2 | 2s:2 | 2p:1,1,1", arrow_style: "half", scale: 1.0 },
        schema: [
          {
            key: "preset",
            label: "排布模板",
            type: "select",
            options: [
              ["C_ground", "基态 C (1s²2s²2p²)"],
              ["N_ground", "基态 N (2p半满)"],
              ["O_ground", "基态 O (2p⁴)"],
              ["Fe_valence", "Fe 价电子 (3d⁶4s²)"],
              ["Fe3+_valence", "Fe³⁺ 价电子 (3d⁵)"],
              ["Cu_valence", "Cu 价电子 (3d¹⁰4s¹)"],
              ["Cr_valence", "Cr 价电子 (3d⁵4s¹)"],
              ["pauli_error", "纠错示例 (违背泡利原理)"],
              ["custom", "自定义轨道排布表达式"],
            ],
          },
          { key: "notation", label: "轨道式(如2p:1,1,0)", type: "text" },
          {
            key: "arrow_style",
            label: "箭头规范",
            type: "select",
            options: [
              ["half", "单翼半箭头(新教材)"],
              ["full", "双翼全箭头"],
            ],
          },
          { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.6, step: 0.05 },
        ],
      },
      {
        type: "crystal_cell",
        label: "晶体晶胞模型",
        defaults: { kind: "nacl", show_coords: true, show_legend: true, scale: 1.0 },
        schema: [
          {
            key: "kind",
            label: "晶胞类型",
            type: "select",
            options: [
              ["sc", "简单立方晶胞 (Po)"],
              ["bcc", "体心立方 (bcc: Na/Fe)"],
              ["fcc", "面心立方 (fcc: Cu/Au)"],
              ["nacl", "NaCl 离子晶胞"],
              ["cscl", "CsCl 离子晶胞"],
              ["diamond", "金刚石 / Si 晶胞"],
            ],
          },
          { key: "show_coords", label: "配位键/晶格辅助线", type: "boolean" },
          { key: "show_legend", label: "底部晶胞说明", type: "boolean" },
          { key: "scale", label: "缩放比例", type: "range", min: 0.7, max: 1.6, step: 0.05 },
        ],
      },
    ],
    {
      orbital_cloud: buildOrbitalCloud,
      vsepr_model: buildVseprModel,
      atom_shell: buildAtomShell,
      orbital_box: buildOrbitalBox,
      crystal_cell: buildCrystalCell,
    }
  );

  global.ChemStructure = {
    ATOM_SHELL_PRESETS,
    ORBITAL_BOX_PRESETS,
  };
})(window);
