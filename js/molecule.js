(function (global) {
  "use strict";

  const { LAYER_ORDER, fmt, elCircle, elLine, formatChemicalText, parseFormulaRuns } = global.ChemSVG;

  const BOND_LEN = 36;

  function emptyLayers() {
    const obj = {};
    for (const k of LAYER_ORDER) obj[k] = [];
    return obj;
  }

  // Flip asymmetric terminal groups when bonded from the right side
  const RIGHT_BOND_FLIP = {
    "OH": "HO",
    "NH2": "H_2N",
    "NH_2": "H_2N",
    "NO2": "O_2N",
    "NO_2": "O_2N",
    "CHO": "OHC",
    "COOH": "HOOC",
    "CH3": "H_3C",
    "CH_3": "H_3C",
    "C2H5": "H_5C_2",
    "C_2H_5": "H_5C_2",
    "SH": "HS",
    "PH2": "H_2P",
    "PH_2": "H_2P",
    "SiH3": "H_3Si",
    "SiH_3": "H_3Si",
    "CN": "NC",
    "SO3H": "HO_3S",
    "SO_3H": "HO_3S",
  };

  // Element & functional-group chemical valence table
  const AUTO_HYDRIDE_VALENCE = {
    C: 4,
    Si: 4,
    N: 3,
    P: 3,
    B: 3,
    O: 2,
    S: 2,
  };

  // Clean formula -> { elem, hCount, fixedMaxBonds } for explicit labels
  const EXPLICIT_HYDRIDE_MAP = {
    C: { elem: "C", h: 0 },
    CH: { elem: "C", h: 1 }, HC: { elem: "C", h: 1 },
    CH2: { elem: "C", h: 2 }, H2C: { elem: "C", h: 2 },
    CH3: { elem: "C", h: 3 }, H3C: { elem: "C", h: 3 },
    CH4: { elem: "C", h: 4 }, H4C: { elem: "C", h: 4 },
    Si: { elem: "Si", h: 0 },
    SiH: { elem: "Si", h: 1 }, HSi: { elem: "Si", h: 1 },
    SiH2: { elem: "Si", h: 2 }, H2Si: { elem: "Si", h: 2 },
    SiH3: { elem: "Si", h: 3 }, H3Si: { elem: "Si", h: 3 },
    SiH4: { elem: "Si", h: 4 },
    N: { elem: "N", h: 0 },
    NH: { elem: "N", h: 1 }, HN: { elem: "N", h: 1 },
    NH2: { elem: "N", h: 2 }, H2N: { elem: "N", h: 2 },
    NH3: { elem: "N", h: 3 }, H3N: { elem: "N", h: 3 },
    P: { elem: "P", h: 0 },
    PH: { elem: "P", h: 1 }, HP: { elem: "P", h: 1 },
    PH2: { elem: "P", h: 2 }, H2P: { elem: "P", h: 2 },
    PH3: { elem: "P", h: 3 },
    O: { elem: "O", h: 0 },
    OH: { elem: "O", h: 1 }, HO: { elem: "O", h: 1 },
    H2O: { elem: "O", h: 2 }, OH2: { elem: "O", h: 2 },
    S: { elem: "S", h: 0 },
    SH: { elem: "S", h: 1 }, HS: { elem: "S", h: 1 },
    H2S: { elem: "S", h: 2 },
    B: { elem: "B", h: 0 },
    BH: { elem: "B", h: 1 },
    BH2: { elem: "B", h: 2 },
    BH3: { elem: "B", h: 3 },
  };

  // Fixed-attachment multi-atom / monovalent labels (cannot shed H when drawing more bonds)
  const FIXED_VALENCE_MAP = {
    H: 1, D: 1, F: 1, Cl: 1, Br: 1, I: 1, X: 1, R: 1,
    CHO: 1, OHC: 1,
    COOH: 1, HOOC: 1,
    NO2: 1, O2N: 1,
    CN: 1, NC: 1,
    SO3H: 1, HO3S: 1,
    C2H5: 1, H5C2: 1,
    Ph: 1, C6H5: 1,
    COO: 2, OCO: 2, CO: 2, SO2: 2,
    "N+": 4, "NH4+": 0, "CO2": 0, "H2": 0, "O2": 0, "N2": 0, "Cl2": 0, "HCl": 0, "HBr": 0,
  };

  function stripSubMarkers(s) {
    return String(s || "").replace(/[_^{}]/g, "");
  }

  function isPlainCarbonLabel(clean) {
    return clean === "C" || /^CH[1234]?$/.test(clean) || /^H[1234]?C$/.test(clean);
  }

  function isReactionSymbol(clean) {
    return ["+", "→", "⇌", "=", "⟶", "⇄"].includes(clean);
  }

  function formatElementHydride(elem, hCount) {
    if (hCount <= 0) return elem;
    if (hCount === 1) return `${elem}H`;
    return `${elem}H_${hCount}`;
  }

  function estimateLabelSize(text, fs) {
    const runs = parseFormulaRuns(text);
    let w = 0;
    for (const r of runs) {
      const mult = r.script === "normal" ? 0.62 : 0.46;
      for (const ch of r.text) {
        w += fs * (ch >= "\u4e00" && ch <= "\u9fff" ? 1.0 : mult);
      }
    }
    return [Math.max(fs * 0.72, w), fs * 1.1];
  }

  function computeValenceUsed(atomId, bonds) {
    let regularSum = 0;
    let aromCount = 0;
    for (const b of bonds) {
      if (b.from === atomId || b.to === atomId) {
        const ord = Number(b.order || 1);
        if (Math.abs(ord - 1.5) < 1e-4) {
          aromCount += 1;
        } else {
          regularSum += ord;
        }
      }
    }
    // In aromatic systems (benzene deg 2 => 3 valences; fused naphthalene bridgehead deg 3 => 4 valences)
    const aromContribution = aromCount > 0 ? (aromCount >= 2 ? aromCount + 1 : 1.5) : 0;
    return Math.round((regularSum + aromContribution) * 100) / 100;
  }

  // Unified chemical valence check for an atom or functional group
  function getAtomValenceInfo(atom, bonds, aromaticAtomIds = null) {
    const raw = (atom.label || "C").trim();
    const clean = stripSubMarkers(raw);
    if (atom.isSymbol || isReactionSymbol(clean)) {
      return {
        isSymbol: true,
        element: clean,
        maxValence: Infinity,
        maxBondCapacity: Infinity,
        bondOrderSum: 0,
        explicitH: 0,
        totalValence: 0,
        overValence: false,
        reducible: false,
      };
    }

    const bondSum = computeValenceUsed(atom.id, bonds);
    const isAromatic = Boolean(atom.aromatic || (aromaticAtomIds && aromaticAtomIds.has(atom.id)));

    if (atom.autoH && AUTO_HYDRIDE_VALENCE[clean]) {
      const maxV = AUTO_HYDRIDE_VALENCE[clean];
      return {
        isSymbol: false,
        element: clean,
        maxValence: maxV,
        maxBondCapacity: maxV,
        bondOrderSum: bondSum,
        explicitH: Math.max(0, Math.round(maxV - bondSum)),
        totalValence: Math.max(bondSum, Math.round(bondSum * 10) / 10),
        overValence: bondSum > maxV + 1e-6,
        reducible: true,
      };
    }

    const hyd = EXPLICIT_HYDRIDE_MAP[clean];
    if (hyd) {
      const maxV = AUTO_HYDRIDE_VALENCE[hyd.elem];
      // If marked autoH, remaining valence goes to H; otherwise explicit H counts toward valence!
      const hUsed = atom.autoH ? Math.max(0, Math.round(maxV - bondSum)) : (isAromatic ? 0 : hyd.h);
      const totalV = Math.round((bondSum + hUsed) * 100) / 100;
      return {
        isSymbol: false,
        element: hyd.elem,
        maxValence: maxV,
        maxBondCapacity: maxV,
        bondOrderSum: bondSum,
        explicitH: hUsed,
        totalValence: totalV,
        overValence: bondSum > maxV + 1e-6 || totalV > maxV + 1e-6,
        reducible: !isAromatic && bondSum <= maxV + 1e-6,
      };
    }

    if (Object.prototype.hasOwnProperty.call(FIXED_VALENCE_MAP, clean)) {
      const cap = FIXED_VALENCE_MAP[clean];
      return {
        isSymbol: false,
        element: clean,
        maxValence: cap,
        maxBondCapacity: cap,
        bondOrderSum: bondSum,
        explicitH: 0,
        totalValence: bondSum,
        overValence: bondSum > cap + 1e-6,
        reducible: false,
      };
    }

    // Fallback for custom user groups (e.g. C_3H_7, SO_2Cl): allow at least 4 unless known
    return {
      isSymbol: false,
      element: clean,
      maxValence: 4,
      maxBondCapacity: 4,
      bondOrderSum: bondSum,
      explicitH: 0,
      totalValence: bondSum,
      overValence: bondSum > 4 + 1e-6,
      reducible: false,
    };
  }

  // Returns sp / sp2 / sp3 hybridization state based on incident bonds
  function getAtomHybridization(atom, bonds, aromaticAtomIds = null) {
    if (!atom || atom.isSymbol) return "none";
    if (atom.aromatic || (aromaticAtomIds && aromaticAtomIds.has(atom.id))) return "sp2";
    let dblCount = 0;
    let trpCount = 0;
    for (const b of bonds) {
      if (b.from !== atom.id && b.to !== atom.id) continue;
      const ord = Number(b.order || 1);
      if (ord >= 3) trpCount += 1;
      else if (ord >= 2) dblCount += 1;
      else if (ord === 1.5) return "sp2";
    }
    if (trpCount >= 1 || dblCount >= 2) return "sp";
    if (dblCount === 1) return "sp2";
    return "sp3";
  }

  function getEffectiveAtomLabel(atom, bonds, style, aromaticAtomIds) {
    const raw = (atom.label || "C").trim();
    const clean = stripSubMarkers(raw);
    if (isReactionSymbol(clean) || atom.isSymbol) {
      return raw;
    }
    if ((atom.aromatic || (aromaticAtomIds && aromaticAtomIds.has(atom.id))) && isPlainCarbonLabel(clean)) {
      return "";
    }
    if (style === "skeletal") {
      const deg = bonds.filter((b) => b.from === atom.id || b.to === atom.id).length;
      if ((isPlainCarbonLabel(clean) || (atom.autoH && clean === "C")) && deg > 0) return "";
      if (isPlainCarbonLabel(clean) && deg === 0) return "CH_4";
      if (atom.autoH && AUTO_HYDRIDE_VALENCE[clean]) {
        const used = computeValenceUsed(atom.id, bonds);
        const hCount = Math.max(0, Math.round(AUTO_HYDRIDE_VALENCE[clean] - used));
        return formatElementHydride(clean, hCount);
      }
      return raw;
    }
    // Condensed structural mode: auto-compute H count for C, Si, N, P, O, S, B
    if (atom.autoH && AUTO_HYDRIDE_VALENCE[clean]) {
      const maxV = AUTO_HYDRIDE_VALENCE[clean];
      const used = computeValenceUsed(atom.id, bonds);
      const hCount = Math.max(0, Math.round(maxV - used));
      return formatElementHydride(clean, hCount);
    }
    return raw;
  }

  function getOrientedLabel(label, atom, atomsById, bonds) {
    if (!label) return { text: "", anchor: "middle", shiftX: 0 };
    if (atom.isSymbol || isReactionSymbol(stripSubMarkers(label))) {
      return { text: label, anchor: "middle", shiftX: 0 };
    }
    const neigh = [];
    for (const b of bonds) {
      if (b.from === atom.id && atomsById[b.to]) neigh.push(atomsById[b.to]);
      else if (b.to === atom.id && atomsById[b.from]) neigh.push(atomsById[b.from]);
    }
    if (neigh.length === 1) {
      const dx = neigh[0].x - atom.x;
      const dy = neigh[0].y - atom.y;
      if (dx > 8 && Math.abs(dx) >= Math.abs(dy) * 0.7) {
        const clean = stripSubMarkers(label);
        const flipped = RIGHT_BOND_FLIP[label] || RIGHT_BOND_FLIP[clean] || label;
        return { text: flipped, anchor: "end", shiftX: 5.5 };
      }
      if (dx < -8 && Math.abs(dx) >= Math.abs(dy) * 0.7) {
        return { text: label, anchor: "start", shiftX: -5.5 };
      }
    }
    return { text: label, anchor: "middle", shiftX: 0 };
  }

  function trimSegmentByBox(p1, p2, info1, box1, info2, box2) {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return [p1, p2];
    const ux = dx / len, uy = dy / len;

    function boxMargin(info, box, sign) {
      if (!box || !info || !info.text) return 0;
      const [bw, bh] = box;
      let halfW = bw * 0.5;
      if (info.anchor === "start") {
        halfW = (ux * sign > 0) ? Math.max(4, bw - 5.5) : 5.5;
      } else if (info.anchor === "end") {
        halfW = (ux * sign < 0) ? Math.max(4, bw - 5.5) : 5.5;
      }
      const tx = Math.abs(ux) > 1e-4 ? (halfW + 3.0) / Math.abs(ux) : 999;
      const ty = Math.abs(uy) > 1e-4 ? (bh * 0.5 + 2.4) / Math.abs(uy) : 999;
      return Math.min(len * 0.44, tx, ty);
    }

    const m1 = boxMargin(info1, box1, 1);
    const m2 = boxMargin(info2, box2, -1);
    if (m1 + m2 >= len - 4) {
      const mid = (m1 / Math.max(1, m1 + m2)) * (len - 6);
      const s1 = Math.max(0, mid);
      const s2 = Math.min(len, s1 + 6);
      if (len < 6) return null;
      return [
        [p1[0] + ux * s1, p1[1] + uy * s1],
        [p1[0] + ux * s2, p1[1] + uy * s2],
      ];
    }
    return [
      [p1[0] + ux * m1, p1[1] + uy * m1],
      [p2[0] - ux * m2, p2[1] - uy * m2],
    ];
  }

  function buildMoleculePart(x, y, theme, p = {}) {
    const L = emptyLayers();
    const atoms = (p.atoms || []).map((a) => ({ ...a }));
    const bonds = (p.bonds || []).map((b) => ({ ...b }));
    const aromaticRings = (p.aromaticRings || []).map((r) => ({ ...r }));
    const style = p.style || "condensed";
    const ringStyle = p.ringStyle || "circle";
    const scale = Number(p.scale ?? 1.0);
    const fs = 14 * scale;
    const sw = 1.45 * Math.max(0.85, scale);

    if (!atoms.length) {
      return {
        partType: "molecule",
        layers: L,
        anchors: { center: [x, y], left: [x, y], right: [x, y], top: [x, y], bottom: [x, y] },
        bbox: [x - 16, y - 16, x + 16, y + 16],
      };
    }

    const cx0 = (Math.min(...atoms.map((a) => a.x)) + Math.max(...atoms.map((a) => a.x))) * 0.5;
    const cy0 = (Math.min(...atoms.map((a) => a.y)) + Math.max(...atoms.map((a) => a.y))) * 0.5;
    const wAtoms = atoms.map((a) => ({
      ...a,
      x: x + (a.x - cx0) * scale,
      y: y + (a.y - cy0) * scale,
    }));
    const atomsById = {};
    for (const a of wAtoms) atomsById[a.id] = a;

    const aromaticAtomIds = new Set();
    const aromaticBondOrder = new Map();
    for (const ring of aromaticRings) {
      const ids = ring.atomIds || [];
      for (const id of ids) aromaticAtomIds.add(id);
      if (ringStyle === "kekule" && ids.length === 6) {
        for (let i = 0; i < 6; i++) {
          const u = ids[i], v = ids[(i + 1) % 6];
          const k = u < v ? `${u}|${v}` : `${v}|${u}`;
          if (!aromaticBondOrder.has(k)) {
            aromaticBondOrder.set(k, i % 2 === 0 ? 2 : 1);
          }
        }
      }
    }

    const labelMap = {};
    const boxMap = {};
    for (const a of wAtoms) {
      const eff = getEffectiveAtomLabel(a, bonds, style, aromaticAtomIds);
      const oriented = getOrientedLabel(eff, a, atomsById, bonds);
      labelMap[a.id] = oriented;
      if (oriented.text) {
        boxMap[a.id] = estimateLabelSize(oriented.text, fs);
      }
    }

    // Draw bonds
    for (const b of bonds) {
      const a1 = atomsById[b.from], a2 = atomsById[b.to];
      if (!a1 || !a2) continue;
      const seg = trimSegmentByBox([a1.x, a1.y], [a2.x, a2.y], labelMap[a1.id], boxMap[a1.id], labelMap[a2.id], boxMap[a2.id]);
      if (!seg) continue;
      const [p1, p2] = seg;
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const nx = -dy / len, ny = dx / len;

      let order = Number(b.order || 1);
      if (order === 1.5 && ringStyle === "kekule") {
        const k = b.from < b.to ? `${b.from}|${b.to}` : `${b.to}|${b.from}`;
        order = aromaticBondOrder.get(k) || 1;
      }

      if (order === 1 || order === 1.5) {
        L.annotations.push(elLine(p1[0], p1[1], p2[0], p2[1], theme.strokeColor, sw));
      } else if (order === 2) {
        const off = 2.2 * scale;
        L.annotations.push(elLine(p1[0] + nx * off, p1[1] + ny * off, p2[0] + nx * off, p2[1] + ny * off, theme.strokeColor, sw));
        L.annotations.push(elLine(p1[0] - nx * off, p1[1] - ny * off, p2[0] - nx * off, p2[1] - ny * off, theme.strokeColor, sw));
      } else if (order === 3) {
        const off = 3.2 * scale;
        L.annotations.push(elLine(p1[0], p1[1], p2[0], p2[1], theme.strokeColor, sw));
        L.annotations.push(elLine(p1[0] + nx * off, p1[1] + ny * off, p2[0] + nx * off, p2[1] + ny * off, theme.strokeColor, sw * 0.9));
        L.annotations.push(elLine(p1[0] - nx * off, p1[1] - ny * off, p2[0] - nx * off, p2[1] - ny * off, theme.strokeColor, sw * 0.9));
      }
    }

    // Draw aromatic ring inner circles (only when ringStyle === 'circle')
    if (ringStyle !== "kekule") {
      for (const ring of aromaticRings) {
        const rAtoms = (ring.atomIds || []).map((id) => atomsById[id]).filter(Boolean);
        if (rAtoms.length >= 5) {
          const rcx = rAtoms.reduce((s, a) => s + a.x, 0) / rAtoms.length;
          const rcy = rAtoms.reduce((s, a) => s + a.y, 0) / rAtoms.length;
          const avgR = rAtoms.reduce((s, a) => s + Math.hypot(a.x - rcx, a.y - rcy), 0) / rAtoms.length;
          L.annotations.push(elCircle(rcx, rcy, avgR * 0.56, theme.strokeColor, sw * 0.92, "none"));
        }
      }
    }

    // Draw atom labels & reaction symbols
    let xmin = Math.min(...wAtoms.map((a) => a.x)) - 6;
    let ymin = Math.min(...wAtoms.map((a) => a.y)) - 6;
    let xmax = Math.max(...wAtoms.map((a) => a.x)) + 6;
    let ymax = Math.max(...wAtoms.map((a) => a.y)) + 6;

    for (const a of wAtoms) {
      const info = labelMap[a.id];
      if (!info || !info.text) continue;
      const lx = a.x + info.shiftX;
      const useFs = a.isSymbol ? fs * 1.18 : fs;
      L.annotations.push(formatChemicalText(info.text, lx, a.y, theme, info.anchor, useFs, "central"));
      if (a.condTop) {
        L.annotations.push(formatChemicalText(a.condTop, lx, a.y - 12 * scale, theme, "middle", fs * 0.78, "central"));
        ymin = Math.min(ymin, a.y - 20 * scale);
      }
      if (a.condBot) {
        L.annotations.push(formatChemicalText(a.condBot, lx, a.y + 12 * scale, theme, "middle", fs * 0.78, "central"));
        ymax = Math.max(ymax, a.y + 20 * scale);
      }
      const [bw, bh] = boxMap[a.id];
      const bx1 = info.anchor === "start" ? lx : info.anchor === "end" ? lx - bw : lx - bw * 0.5;
      xmin = Math.min(xmin, bx1 - 2);
      xmax = Math.max(xmax, bx1 + bw + 2);
      ymin = Math.min(ymin, a.y - bh * 0.5 - 2);
      ymax = Math.max(ymax, a.y + bh * 0.5 + 2);
    }

    return {
      partType: "molecule",
      layers: L,
      anchors: {
        center: [(xmin + xmax) * 0.5, (ymin + ymax) * 0.5],
        left: [xmin, (ymin + ymax) * 0.5],
        right: [xmax, (ymin + ymax) * 0.5],
        top: [(xmin + xmax) * 0.5, ymin],
        bottom: [(xmin + xmax) * 0.5, ymax],
      },
      bbox: [xmin, ymin, xmax, ymax],
    };
  }

  function createRingData(cx, cy, sides = 6, radius = BOND_LEN, aromatic = false, startId = 1, rotOffset = -Math.PI / 2) {
    const atoms = [];
    const bonds = [];
    for (let i = 0; i < sides; i++) {
      const ang = rotOffset + (i * 2 * Math.PI) / sides;
      atoms.push({
        id: `a${startId + i}`,
        x: Number((cx + radius * Math.cos(ang)).toFixed(2)),
        y: Number((cy + radius * Math.sin(ang)).toFixed(2)),
        label: "C",
        autoH: !aromatic,
        aromatic: Boolean(aromatic),
      });
    }
    for (let i = 0; i < sides; i++) {
      bonds.push({
        from: atoms[i].id,
        to: atoms[(i + 1) % sides].id,
        order: aromatic ? 1.5 : 1,
      });
    }
    const aromaticRings = aromatic ? [{ atomIds: atoms.map((a) => a.id) }] : [];
    return { atoms, bonds, aromaticRings };
  }

  // Single molecule condensed text parser (supports Ph, sp linear triple bonds, branches, heteroatoms)
  function parseSingleMolecule(expr, style = "condensed", offsetX = 0, idPrefix = "a") {
    const src = String(expr || "").trim().replace(/\s+/g, "").replace(/—/g, "-").replace(/#/g, "≡");
    if (!src) return null;

    let uid = 0;
    const nextAtomId = () => `${idPrefix}${++uid}`;
    const atoms = [];
    const bonds = [];
    const aromaticRings = [];

    function addAtom(x, y, label) {
      const clean = stripSubMarkers(label);
      const hyd = EXPLICIT_HYDRIDE_MAP[clean];
      const isAutoElem = Boolean(hyd && ["C", "N", "O", "S", "P", "Si"].includes(hyd.elem) && isPlainCarbonLabel(clean));
      const atom = {
        id: nextAtomId(),
        x,
        y,
        label: isAutoElem ? hyd.elem : label,
        autoH: isAutoElem || Boolean(AUTO_HYDRIDE_VALENCE[clean]),
      };
      atoms.push(atom);
      return atom;
    }

    let pos = 0;
    function readBond() {
      if (src[pos] === "=") { pos++; return 2; }
      if (src[pos] === "≡") { pos++; return 3; }
      if (src[pos] === "-") { pos++; return 1; }
      return 1;
    }
    function readToken() {
      let buf = "";
      while (pos < src.length && !"-=≡()".includes(src[pos])) {
        buf += src[pos++];
      }
      return buf;
    }

    function stepWidth(tok) {
      if (style === "skeletal") return BOND_LEN;
      const cleanLen = stripSubMarkers(tok).length;
      return Math.max(40, 26 + cleanLen * 6.8);
    }

    function parseBranch(parentAtom, branchSign) {
      const order = readBond();
      const tok = readToken();
      if (!tok) return;
      const bx = parentAtom.x;
      const by = parentAtom.y + branchSign * (BOND_LEN + 6);
      const node = addAtom(bx, by, tok);
      bonds.push({ from: parentAtom.id, to: node.id, order });
      let cur = node;
      while (pos < src.length && src[pos] !== ")") {
        if (src[pos] === "(") {
          pos++;
          parseBranch(cur, branchSign);
          if (src[pos] === ")") pos++;
        } else {
          const bo = readBond();
          const nt = readToken();
          if (!nt) break;
          const next = addAtom(cur.x + stepWidth(nt), cur.y, nt);
          bonds.push({ from: cur.id, to: next.id, order: bo });
          cur = next;
        }
      }
    }

    let curX = offsetX;
    let prevAtom = null;
    let prevTok = "";
    let prevOrder = 1;
    let branchToggle = -1;
    let zigIdx = 0;

    while (pos < src.length) {
      const bondOrder = prevAtom ? readBond() : 1;
      if (src[pos] === "(") {
        pos++;
        if (prevAtom) {
          parseBranch(prevAtom, branchToggle);
          branchToggle = -branchToggle;
        }
        if (src[pos] === ")") pos++;
        continue;
      }

      const tok = readToken();
      if (!tok) break;

      if (tok === "Ph" || tok === "C6H5" || tok === "C_6H_5") {
        const r = BOND_LEN * 0.92;
        const leftGap = prevAtom ? Math.max(30, 18 + stripSubMarkers(prevTok).length * 4.5) : 0;
        const cxR = curX + (prevAtom ? leftGap - 12 : 0) + r;
        const ring = createRingData(cxR, 0, 6, r, true, uid + 1, 0);
        ring.atoms.forEach((a) => {
          a.id = `${idPrefix}${++uid}`;
          a.autoH = false;
          a.aromatic = true;
          a.label = "C";
        });
        ring.bonds.length = 0;
        for (let i = 0; i < 6; i++) {
          ring.bonds.push({ from: ring.atoms[i].id, to: ring.atoms[(i + 1) % 6].id, order: 1.5 });
        }
        ring.aromaticRings[0].atomIds = ring.atoms.map((a) => a.id);

        atoms.push(...ring.atoms);
        bonds.push(...ring.bonds);
        aromaticRings.push(...ring.aromaticRings);

        if (prevAtom) {
          bonds.push({ from: prevAtom.id, to: ring.atoms[3].id, order: bondOrder });
        }
        prevAtom = ring.atoms[0];
        prevTok = "C";
        prevOrder = 1;
        curX = ring.atoms[0].x + 42;
      } else {
        if (prevAtom) {
          const gap = Math.max(stepWidth(prevTok), stepWidth(tok));
          curX += gap - 10;
        }
        // Keep sp (triple bond or cumulated double bonds) strictly 180° horizontal even in skeletal mode
        const isLinearSp = bondOrder === 3 || prevOrder === 3 || (prevOrder === 2 && bondOrder === 2);
        let yOff = 0;
        if (style === "skeletal" && prevAtom && !isLinearSp) {
          zigIdx += 1;
          yOff = zigIdx % 2 === 1 ? -16 : 0;
        } else if (prevAtom && isLinearSp) {
          yOff = prevAtom.y;
        }
        const node = addAtom(curX, yOff, tok);
        if (prevAtom) {
          bonds.push({ from: prevAtom.id, to: node.id, order: bondOrder });
        }
        prevAtom = node;
        prevTok = tok;
        prevOrder = bondOrder;
        curX += 10;
        branchToggle = -1;
      }

      while (pos < src.length && src[pos] === "(") {
        pos++;
        if (prevAtom) {
          parseBranch(prevAtom, branchToggle);
          branchToggle = -branchToggle;
        }
        if (src[pos] === ")") pos++;
      }
    }

    if (!atoms.length) return null;
    const maxX = Math.max(...atoms.map((a) => a.x));
    return { atoms, bonds, aromaticRings, maxX };
  }

  // Supports both single organic molecules AND full reaction equations (separated by spaces/+/→/⇌)
  function parseCondensedToMolecule(expr, style = "condensed", ringStyle = "circle") {
    const raw = String(expr || "").trim();
    if (!raw) return null;

    const normalized = raw
      .replace(/<=>|<->/g, " ⇌ ")
      .replace(/->/g, " → ")
      .replace(/([+→⇌])/g, " $1 ");
    const chunks = normalized.split(/\s+/).filter(Boolean);

    if (chunks.length <= 1) {
      const single = parseSingleMolecule(raw, style, 0, "a");
      if (!single) return null;
      return {
        name: raw,
        style,
        ringStyle,
        atoms: single.atoms,
        bonds: single.bonds,
        aromaticRings: single.aromaticRings,
        scale: 1.0,
      };
    }

    const allAtoms = [];
    const allBonds = [];
    const allRings = [];
    let cursorX = 0;

    chunks.forEach((chunk, idx) => {
      if (["+", "→", "⇌"].includes(chunk)) {
        cursorX += 24;
        allAtoms.push({
          id: `sym_${idx}`,
          x: cursorX,
          y: 0,
          label: chunk,
          autoH: false,
          isSymbol: true,
        });
        cursorX += 28;
      } else {
        const sub = parseSingleMolecule(chunk, style, cursorX, `p${idx}_`);
        if (sub) {
          allAtoms.push(...sub.atoms);
          allBonds.push(...sub.bonds);
          allRings.push(...sub.aromaticRings);
          cursorX = sub.maxX + 26;
        }
      }
    });

    if (!allAtoms.length) return null;
    return { name: raw, style, ringStyle, atoms: allAtoms, bonds: allBonds, aromaticRings: allRings, scale: 1.0 };
  }

  const ORGANIC_PRESETS = [
    {
      id: "benzene",
      name: "苯 (C₆H₆)",
      build() {
        const r = createRingData(0, 0, 6, BOND_LEN * 0.92, true, 1);
        return { name: "苯", style: "skeletal", ringStyle: "circle", scale: 1.0, ...r };
      },
    },
    {
      id: "toluene",
      name: "甲苯 (C₇H₈)",
      build() { return parseCondensedToMolecule("Ph-CH_3", "condensed"); },
    },
    {
      id: "phenol",
      name: "苯酚 (C₆H₅OH)",
      build() { return parseCondensedToMolecule("Ph-OH", "condensed"); },
    },
    {
      id: "nitrobenzene",
      name: "硝基苯 (C₆H₅NO₂)",
      build() { return parseCondensedToMolecule("Ph-NO_2", "condensed"); },
    },
    {
      id: "ethene",
      name: "乙烯 (CH₂=CH₂)",
      build() { return parseCondensedToMolecule("CH_2=CH_2", "condensed"); },
    },
    {
      id: "ethyne",
      name: "乙炔 (HC≡CH)",
      build() { return parseCondensedToMolecule("HC≡CH", "condensed"); },
    },
    {
      id: "ethanol",
      name: "乙醇 (CH₃CH₂OH)",
      build() { return parseCondensedToMolecule("CH_3-CH_2-OH", "condensed"); },
    },
    {
      id: "acetaldehyde",
      name: "乙醛 (CH₃CHO)",
      build() { return parseCondensedToMolecule("CH_3-CHO", "condensed"); },
    },
    {
      id: "acetic_acid",
      name: "乙酸 (CH₃COOH)",
      build() { return parseCondensedToMolecule("CH_3-COOH", "condensed"); },
    },
    {
      id: "ethyl_acetate",
      name: "乙酸乙酯",
      build() { return parseCondensedToMolecule("CH_3-C(=O)-O-CH_2-CH_3", "condensed"); },
    },
    {
      id: "isobutane",
      name: "异丁烷 (支链烷烃)",
      build() { return parseCondensedToMolecule("CH_3-CH(CH_3)-CH_3", "condensed"); },
    },
    {
      id: "esterification",
      name: "酯化反应式 (乙酸 + 乙醇)",
      build() { return parseCondensedToMolecule("CH_3-COOH + HO-CH_2-CH_3 ⇌ CH_3-C(=O)-O-CH_2-CH_3 + H_2O", "condensed"); },
    },
    {
      id: "cyclohexane",
      name: "环己烷 (C₆H₁₂)",
      build() {
        const r = createRingData(0, 0, 6, BOND_LEN * 0.92, false, 1);
        return { name: "环己烷", style: "skeletal", ringStyle: "circle", scale: 1.0, ...r };
      },
    },
  ];

  global.ChemMolecule = {
    BOND_LEN,
    AUTO_HYDRIDE_VALENCE,
    EXPLICIT_HYDRIDE_MAP,
    FIXED_VALENCE_MAP,
    stripSubMarkers,
    computeValenceUsed,
    getAtomValenceInfo,
    getAtomHybridization,
    buildMoleculePart,
    createRingData,
    parseCondensedToMolecule,
    ORGANIC_PRESETS,
  };
})(window);
