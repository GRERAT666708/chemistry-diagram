(function (global) {
  "use strict";

  const { LAYER_ORDER, fmt, elCircle, elLine, formatChemicalText, parseFormulaRuns } = global.ChemSVG;

  const BOND_LEN = 34;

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
    "CN": "NC",
    "SO3H": "HO_3S",
  };

  function stripSubMarkers(s) {
    return String(s || "").replace(/[_^{}]/g, "");
  }

  function estimateLabelSize(text, fs) {
    const runs = parseFormulaRuns(text);
    let w = 0;
    for (const r of runs) {
      const mult = r.script === "normal" ? 0.64 : 0.48;
      for (const ch of r.text) {
        w += fs * (ch >= "\u4e00" && ch <= "\u9fff" ? 1.0 : mult);
      }
    }
    return [Math.max(fs * 0.72, w), fs * 1.1];
  }

  function computeValenceUsed(atomId, bonds) {
    let sum = 0;
    for (const b of bonds) {
      if (b.from === atomId || b.to === atomId) {
        sum += Number(b.order || 1);
      }
    }
    return sum;
  }

  function getEffectiveAtomLabel(atom, bonds, style, aromaticAtomIds) {
    const raw = (atom.label || "C").trim();
    const clean = stripSubMarkers(raw);
    if ((atom.aromatic || (aromaticAtomIds && aromaticAtomIds.has(atom.id))) && (clean === "C" || atom.autoH)) {
      return "";
    }
    if (style === "skeletal") {
      // Hide plain carbons in skeletal mode unless isolated single atom
      const deg = bonds.filter((b) => b.from === atom.id || b.to === atom.id).length;
      if ((clean === "C" || atom.autoH) && deg > 0) return "";
      if (clean === "C" && deg === 0) return "CH_4";
      return raw;
    }
    // Condensed structural mode
    if (atom.autoH || clean === "C") {
      const used = computeValenceUsed(atom.id, bonds);
      const hCount = Math.max(0, Math.round(4 - used));
      if (hCount === 0) return "C";
      if (hCount === 1) return "CH";
      return `CH_${hCount}`;
    }
    return raw;
  }

  function getOrientedLabel(label, atom, atomsById, bonds) {
    if (!label) return { text: "", anchor: "middle", shiftX: 0 };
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

  function trimSegmentByBox(p1, p2, box1, box2) {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return [p1, p2];
    const ux = dx / len, uy = dy / len;

    function boxMargin(box) {
      if (!box) return 0;
      const [bw, bh] = box;
      const tx = Math.abs(ux) > 1e-4 ? (bw * 0.5 + 3.2) / Math.abs(ux) : 999;
      const ty = Math.abs(uy) > 1e-4 ? (bh * 0.5 + 2.6) / Math.abs(uy) : 999;
      return Math.min(len * 0.42, tx, ty);
    }

    const m1 = boxMargin(box1);
    const m2 = boxMargin(box2);
    if (m1 + m2 >= len - 2) return null;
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

    // Center local coords around centroid
    const cx0 = (Math.min(...atoms.map((a) => a.x)) + Math.max(...atoms.map((a) => a.x))) * 0.5;
    const cy0 = (Math.min(...atoms.map((a) => a.y)) + Math.max(...atoms.map((a) => a.y))) * 0.5;
    const wAtoms = atoms.map((a) => ({
      ...a,
      x: x + (a.x - cx0) * scale,
      y: y + (a.y - cy0) * scale,
    }));
    const atomsById = {};
    for (const a of wAtoms) atomsById[a.id] = a;

    // Resolve visible labels & sizes
    const aromaticAtomIds = new Set();
    for (const ring of aromaticRings) {
      for (const id of ring.atomIds || []) aromaticAtomIds.add(id);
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
      const seg = trimSegmentByBox([a1.x, a1.y], [a2.x, a2.y], boxMap[a1.id], boxMap[a2.id]);
      if (!seg) continue;
      const [p1, p2] = seg;
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const nx = -dy / len, ny = dx / len;
      const order = Number(b.order || 1);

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

    // Draw aromatic ring inner circles (classic Chinese exam benzene ring)
    for (const ring of aromaticRings) {
      const rAtoms = (ring.atomIds || []).map((id) => atomsById[id]).filter(Boolean);
      if (rAtoms.length >= 5) {
        const rcx = rAtoms.reduce((s, a) => s + a.x, 0) / rAtoms.length;
        const rcy = rAtoms.reduce((s, a) => s + a.y, 0) / rAtoms.length;
        const avgR = rAtoms.reduce((s, a) => s + Math.hypot(a.x - rcx, a.y - rcy), 0) / rAtoms.length;
        L.annotations.push(elCircle(rcx, rcy, avgR * 0.56, theme.strokeColor, sw * 0.92, "none"));
      }
    }

    // Draw atom labels
    let xmin = Math.min(...wAtoms.map((a) => a.x)) - 6;
    let ymin = Math.min(...wAtoms.map((a) => a.y)) - 6;
    let xmax = Math.max(...wAtoms.map((a) => a.x)) + 6;
    let ymax = Math.max(...wAtoms.map((a) => a.y)) + 6;

    for (const a of wAtoms) {
      const info = labelMap[a.id];
      if (!info || !info.text) continue;
      const lx = a.x + info.shiftX;
      L.annotations.push(formatChemicalText(info.text, lx, a.y, theme, info.anchor, fs, "central"));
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

  // Helper to create ring polygon (point-top hexagon/pentagon)
  function createRingData(cx, cy, sides = 6, radius = BOND_LEN, aromatic = false, startId = 1) {
    const atoms = [];
    const bonds = [];
    const offsetAngle = sides === 6 ? -Math.PI / 2 : -Math.PI / 2;
    for (let i = 0; i < sides; i++) {
      const ang = offsetAngle + (i * 2 * Math.PI) / sides;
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

  // Condensed text formula -> 2D molecule graph parser
  // Supports: Ph-OH, Ph-CH3, CH3-CH2-OH, CH3-CH(CH3)-COOH, CH3-C(=O)-O-CH2-CH3, HC≡CH, CH2=CH2
  function parseCondensedToMolecule(expr, style = "condensed") {
    const src = String(expr || "").trim().replace(/\s+/g, "").replace(/—/g, "-").replace(/#/g, "≡");
    if (!src) return null;

    let uid = 0;
    const nextAtomId = () => `a${++uid}`;
    const atoms = [];
    const bonds = [];
    const aromaticRings = [];

    function addAtom(x, y, label, explicit = true) {
      const clean = stripSubMarkers(label);
      const isPlainC = clean === "C" || /^CH[123]?$/.test(clean);
      const atom = {
        id: nextAtomId(),
        x,
        y,
        label: isPlainC && explicit ? label : label,
        autoH: clean === "C",
      };
      atoms.push(atom);
      return atom;
    }

    // Recursive chain parser from index i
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

    function parseBranch(parentAtom, branchSign) {
      // Expect '(' already consumed
      const order = readBond();
      const tok = readToken();
      if (!tok) return;
      const bx = parentAtom.x;
      const by = parentAtom.y + branchSign * (BOND_LEN + 4);
      const node = addAtom(bx, by, tok);
      bonds.push({ from: parentAtom.id, to: node.id, order });
      // Support simple nested chain inside branch (like -CH2-CH3)
      let cur = node;
      let stepX = BOND_LEN;
      while (pos < src.length && src[pos] !== ")") {
        if (src[pos] === "(") {
          pos++;
          parseBranch(cur, branchSign);
          if (src[pos] === ")") pos++;
        } else {
          const bo = readBond();
          const nt = readToken();
          if (!nt) break;
          const next = addAtom(cur.x + stepX, cur.y, nt);
          bonds.push({ from: cur.id, to: next.id, order: bo });
          cur = next;
        }
      }
    }

    let curX = 0;
    let prevAtom = null;
    let branchToggle = -1; // first branch goes UP (-1), second goes DOWN (+1)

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
        // Place benzene ring centered at curX + radius, attach right-most vertex to next group
        const r = BOND_LEN * 0.92;
        const ring = createRingData(curX + r, 0, 6, r, true, uid + 1);
        // Rotate ring so vertex 0 is at right (+x) for clean horizontal substituent attachment
        const cxR = curX + r;
        ring.atoms.forEach((a, idx) => {
          const ang = (idx * Math.PI) / 3; // idx 0 is right (+x), idx 3 is left (-x)
          a.x = Number((cxR + r * Math.cos(ang)).toFixed(2));
          a.y = Number((r * Math.sin(ang)).toFixed(2));
          a.autoH = false;
          a.aromatic = true;
          a.label = "C";
        });
        uid += 6;
        atoms.push(...ring.atoms);
        bonds.push(...ring.bonds);
        aromaticRings.push(...ring.aromaticRings);

        if (prevAtom) {
          bonds.push({ from: prevAtom.id, to: ring.atoms[3].id, order: bondOrder });
        }
        prevAtom = ring.atoms[0];
        curX = ring.atoms[0].x + BOND_LEN + 8;
      } else {
        const yOff = style === "skeletal" && atoms.length > 0 ? (atoms.length % 2 === 1 ? -14 : 0) : 0;
        const node = addAtom(curX, yOff, tok);
        if (prevAtom) {
          bonds.push({ from: prevAtom.id, to: node.id, order: bondOrder });
        }
        prevAtom = node;
        curX += BOND_LEN + (tok.length > 3 ? 12 : 4);
        branchToggle = -1;
      }

      // Handle immediate branches attached to prevAtom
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
    return { name: src, style, atoms, bonds, aromaticRings, scale: 1.0 };
  }

  // Built-in high-school organic molecule templates
  const ORGANIC_PRESETS = [
    {
      id: "benzene",
      name: "苯 (C₆H₆)",
      build() {
        const r = createRingData(0, 0, 6, BOND_LEN * 0.92, true, 1);
        r.atoms.forEach((a) => { a.autoH = false; a.label = "C"; });
        return { name: "苯", style: "skeletal", scale: 1.0, ...r };
      },
    },
    {
      id: "toluene",
      name: "甲苯 (C₇H₈)",
      build() {
        return parseCondensedToMolecule("Ph-CH_3", "condensed");
      },
    },
    {
      id: "phenol",
      name: "苯酚 (C₆H₅OH)",
      build() {
        return parseCondensedToMolecule("Ph-OH", "condensed");
      },
    },
    {
      id: "nitrobenzene",
      name: "硝基苯 (C₆H₅NO₂)",
      build() {
        return parseCondensedToMolecule("Ph-NO_2", "condensed");
      },
    },
    {
      id: "ethene",
      name: "乙烯 (CH₂=CH₂)",
      build() {
        return parseCondensedToMolecule("CH_2=CH_2", "condensed");
      },
    },
    {
      id: "ethyne",
      name: "乙炔 (HC≡CH)",
      build() {
        return parseCondensedToMolecule("HC≡CH", "condensed");
      },
    },
    {
      id: "ethanol",
      name: "乙醇 (CH₃CH₂OH)",
      build() {
        return parseCondensedToMolecule("CH_3-CH_2-OH", "condensed");
      },
    },
    {
      id: "acetaldehyde",
      name: "乙醛 (CH₃CHO)",
      build() {
        return parseCondensedToMolecule("CH_3-CHO", "condensed");
      },
    },
    {
      id: "acetic_acid",
      name: "乙酸 (CH₃COOH)",
      build() {
        return parseCondensedToMolecule("CH_3-COOH", "condensed");
      },
    },
    {
      id: "ethyl_acetate",
      name: "乙酸乙酯",
      build() {
        return parseCondensedToMolecule("CH_3-C(=O)-O-CH_2-CH_3", "condensed");
      },
    },
    {
      id: "isobutane",
      name: "异丁烷 (支链烷烃)",
      build() {
        return parseCondensedToMolecule("CH_3-CH(CH_3)-CH_3", "condensed");
      },
    },
    {
      id: "cyclohexane",
      name: "环己烷 (C₆H₁₂)",
      build() {
        const r = createRingData(0, 0, 6, BOND_LEN * 0.92, false, 1);
        return { name: "环己烷", style: "skeletal", scale: 1.0, ...r };
      },
    },
  ];

  global.ChemMolecule = {
    BOND_LEN,
    buildMoleculePart,
    createRingData,
    parseCondensedToMolecule,
    ORGANIC_PRESETS,
  };
})(window);
