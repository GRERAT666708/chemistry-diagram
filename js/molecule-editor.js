(function (global) {
  "use strict";

  const { fmt, LAYER_ORDER } = global.ChemSVG;
  const { getTheme } = global.ChemTheme;
  const { BOND_LEN, buildMoleculePart, createRingData, parseCondensedToMolecule, ORGANIC_PRESETS } = global.ChemMolecule;

  const GROUP_CHIPS = [
    { text: "C", display: "C (自动H)" },
    { text: "CH_3", display: "CH₃" },
    { text: "CH_2", display: "CH₂" },
    { text: "OH", display: "—OH" },
    { text: "CHO", display: "—CHO" },
    { text: "COOH", display: "—COOH" },
    { text: "COO", display: "—COO—" },
    { text: "NH_2", display: "—NH₂" },
    { text: "NO_2", display: "—NO₂" },
    { text: "Cl", display: "—Cl" },
    { text: "Br", display: "—Br" },
    { text: "O", display: "O" },
    { text: "N", display: "N" },
    { text: "+", display: "+", symbol: true },
    { text: "→", display: "→", symbol: true },
    { text: "⇌", display: "⇌", symbol: true },
  ];

  const mState = {
    open: false,
    onConfirm: null,
    tool: "bond1", // bond1 | bond2 | bond3 | benzene | cyclohexane | cyclopentane | move | label | erase
    activeGroup: "OH",
    activeIsSymbol: false,
    style: "condensed",
    ringStyle: "circle", // circle | kekule
    atoms: [],
    bonds: [],
    aromaticRings: [],
    uid: 100,
    history: [],
    drag: null,
    viewBox: { x: -190, y: -130, w: 380, h: 260 },
  };

  function cloneMol() {
    return JSON.stringify({
      style: mState.style,
      ringStyle: mState.ringStyle,
      atoms: mState.atoms,
      bonds: mState.bonds,
      aromaticRings: mState.aromaticRings,
    });
  }

  function pushMolHistory() {
    const snap = cloneMol();
    if (mState.history[mState.history.length - 1] !== snap) {
      mState.history.push(snap);
      if (mState.history.length > 40) mState.history.shift();
    }
  }

  function undoMol() {
    if (mState.history.length <= 1) return;
    mState.history.pop();
    const prev = JSON.parse(mState.history[mState.history.length - 1]);
    mState.style = prev.style || "condensed";
    mState.ringStyle = prev.ringStyle || "circle";
    mState.atoms = prev.atoms || [];
    mState.bonds = prev.bonds || [];
    mState.aromaticRings = prev.aromaticRings || [];
    syncControls();
    renderPad();
  }

  function nextAtomId() {
    mState.uid += 1;
    return `ma${mState.uid}`;
  }

  function getPadSvg() {
    return document.getElementById("mol-pad-svg");
  }

  function computePadViewBox() {
    if (!mState.atoms.length) return { x: -190, y: -130, w: 380, h: 260 };
    const xs = mState.atoms.map((a) => a.x);
    const ys = mState.atoms.map((a) => a.y);
    const minX = Math.min(-150, Math.min(...xs) - 55);
    const maxX = Math.max(150, Math.max(...xs) + 55);
    const minY = Math.min(-105, Math.min(...ys) - 45);
    const maxY = Math.max(105, Math.max(...ys) + 45);
    const w = Math.max(380, maxX - minX);
    const h = Math.max(260, maxY - minY);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    return { x: cx - w * 0.5, y: cy - h * 0.5, w, h };
  }

  function clientToPad(clientX, clientY) {
    const svg = getPadSvg();
    const rect = svg.getBoundingClientRect();
    const vb = mState.viewBox;
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    return [vb.x + nx * vb.w, vb.y + ny * vb.h];
  }

  function findAtomNear(pt, radius = 14) {
    let best = null, bestD = radius;
    for (const a of mState.atoms) {
      const d = Math.hypot(a.x - pt[0], a.y - pt[1]);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  function distToSegment(pt, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-4) return Math.hypot(pt[0] - a.x, pt[1] - a.y);
    let t = ((pt[0] - a.x) * dx + (pt[1] - a.y) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(pt[0] - (a.x + t * dx), pt[1] - (a.y + t * dy));
  }

  function findBondNear(pt, maxDist = 10) {
    const byId = Object.fromEntries(mState.atoms.map((a) => [a.id, a]));
    let best = null, bestD = maxDist;
    for (const b of mState.bonds) {
      const a1 = byId[b.from], a2 = byId[b.to];
      if (!a1 || !a2) continue;
      const d = distToSegment(pt, a1, a2);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  // Pick angle farthest from existing bonds when user taps an atom without dragging
  function smartFreeAngle(atom) {
    const byId = Object.fromEntries(mState.atoms.map((a) => [a.id, a]));
    const usedAngles = [];
    for (const b of mState.bonds) {
      if (b.from === atom.id && byId[b.to]) {
        usedAngles.push(Math.atan2(byId[b.to].y - atom.y, byId[b.to].x - atom.x));
      } else if (b.to === atom.id && byId[b.from]) {
        usedAngles.push(Math.atan2(byId[b.from].y - atom.y, byId[b.from].x - atom.x));
      }
    }
    if (!usedAngles.length) return -Math.PI / 6;

    let bestAng = 0;
    let bestScore = -1;
    for (let k = 0; k < 12; k++) {
      const cand = -Math.PI + (k * Math.PI) / 6;
      let minDiff = Math.PI;
      for (const u of usedAngles) {
        let diff = Math.abs(cand - u);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        if (diff < minDiff) minDiff = diff;
      }
      if (minDiff > bestScore + 1e-3) {
        bestScore = minDiff;
        bestAng = cand;
      }
    }
    return bestAng;
  }

  function snap30(startPt, curPt, startAtom) {
    const dx = curPt[0] - startPt[0], dy = curPt[1] - startPt[1];
    const dist = Math.hypot(dx, dy);
    if (dist < 10) {
      const ang = startAtom ? smartFreeAngle(startAtom) : -Math.PI / 6;
      return [
        Number((startPt[0] + BOND_LEN * Math.cos(ang)).toFixed(2)),
        Number((startPt[1] + BOND_LEN * Math.sin(ang)).toFixed(2)),
      ];
    }
    const step = Math.PI / 6;
    const ang = Math.round(Math.atan2(dy, dx) / step) * step;
    return [
      Number((startPt[0] + BOND_LEN * Math.cos(ang)).toFixed(2)),
      Number((startPt[1] + BOND_LEN * Math.sin(ang)).toFixed(2)),
    ];
  }

  function loadMolData(data) {
    if (!data) return;
    const atoms = (data.atoms || []).map((a) => ({ ...a }));
    if (atoms.length) {
      const cx = (Math.min(...atoms.map((a) => a.x)) + Math.max(...atoms.map((a) => a.x))) * 0.5;
      const cy = (Math.min(...atoms.map((a) => a.y)) + Math.max(...atoms.map((a) => a.y))) * 0.5;
      for (const a of atoms) {
        a.x = Number((a.x - cx).toFixed(2));
        a.y = Number((a.y - cy).toFixed(2));
      }
    }
    mState.style = data.style || "condensed";
    mState.ringStyle = data.ringStyle || "circle";
    mState.atoms = atoms;
    mState.bonds = (data.bonds || []).map((b) => ({ ...b }));
    mState.aromaticRings = (data.aromaticRings || []).map((r) => ({ ...r }));
    mState.uid = Math.max(mState.uid, atoms.length + 100);
    syncControls();
    renderPad();
    pushMolHistory();
  }

  function renderPad() {
    const svg = getPadSvg();
    if (!svg) return;
    const theme = getTheme("exam-bw");

    const vb = computePadViewBox();
    mState.viewBox = vb;
    svg.setAttribute("viewBox", `${fmt(vb.x)} ${fmt(vb.y)} ${fmt(vb.w)} ${fmt(vb.h)}`);

    let cx0 = 0, cy0 = 0;
    if (mState.atoms.length) {
      cx0 = (Math.min(...mState.atoms.map((a) => a.x)) + Math.max(...mState.atoms.map((a) => a.x))) * 0.5;
      cy0 = (Math.min(...mState.atoms.map((a) => a.y)) + Math.max(...mState.atoms.map((a) => a.y))) * 0.5;
    }

    const rendered = buildMoleculePart(cx0, cy0, theme, {
      atoms: mState.atoms,
      bonds: mState.bonds,
      aromaticRings: mState.aromaticRings,
      style: mState.style,
      ringStyle: mState.ringStyle,
      scale: 1.0,
    });

    const parts = [
      `<defs><pattern id="mol-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="0.8" fill="#cbd5e1"/></pattern></defs>`,
      `<rect x="${fmt(vb.x)}" y="${fmt(vb.y)}" width="${fmt(vb.w)}" height="${fmt(vb.h)}" fill="#ffffff"/>`,
      `<rect x="${fmt(vb.x)}" y="${fmt(vb.y)}" width="${fmt(vb.w)}" height="${fmt(vb.h)}" fill="url(#mol-grid)"/>`,
    ];

    for (const lname of LAYER_ORDER) {
      if (rendered.layers[lname] && rendered.layers[lname].length) {
        parts.push(`<g pointer-events="none">${rendered.layers[lname].join("")}</g>`);
      }
    }

    for (const a of mState.atoms) {
      const col = a.isSymbol ? "#16a34a" : "#1f5eff";
      parts.push(`<circle cx="${fmt(a.x)}" cy="${fmt(a.y)}" r="5" fill="rgba(31,94,255,0.12)" stroke="${col}" stroke-width="0.9" pointer-events="none"/>`);
    }

    if (mState.drag && mState.drag.mode === "bond") {
      const [sx, sy] = mState.drag.startPt;
      const [ex, ey] = mState.drag.endPt;
      parts.push(`<line x1="${fmt(sx)}" y1="${fmt(sy)}" x2="${fmt(ex)}" y2="${fmt(ey)}" stroke="#1f5eff" stroke-width="1.8" stroke-dasharray="4,2" pointer-events="none"/>`);
      parts.push(`<circle cx="${fmt(ex)}" cy="${fmt(ey)}" r="4.5" fill="#1f5eff" pointer-events="none"/>`);
    }

    svg.innerHTML = parts.join("");
  }

  function syncControls() {
    const selStyle = document.getElementById("mol-style-select");
    if (selStyle) selStyle.value = mState.style;
    const selRing = document.getElementById("mol-ring-style");
    if (selRing) selRing.value = mState.ringStyle;
    document.querySelectorAll(".mol-tool-btn").forEach((b) => b.classList.toggle("active", b.dataset.mtool === mState.tool));
    document.querySelectorAll(".mol-group-chip").forEach((b) => b.classList.toggle("active", b.dataset.group === mState.activeGroup));
  }

  // Fuse ring onto an existing bond, or attach onto an atom along its free direction, or drop at click point
  function addRingAt(pt, sides, aromatic) {
    const r = BOND_LEN * 0.92;
    const hitAtom = findAtomNear(pt, 14);
    const hitBond = !hitAtom ? findBondNear(pt, 10) : null;

    let cx = pt[0], cy = pt[1], rotOffset = -Math.PI / 2;
    if (hitBond) {
      const byId = Object.fromEntries(mState.atoms.map((a) => [a.id, a]));
      const a1 = byId[hitBond.from], a2 = byId[hitBond.to];
      if (a1 && a2) {
        const mx = (a1.x + a2.x) * 0.5, my = (a1.y + a2.y) * 0.5;
        const dx = a2.x - a1.x, dy = a2.y - a1.y;
        const edgeLen = Math.hypot(dx, dy) || r;
        const apothem = (edgeLen * 0.5) / Math.tan(Math.PI / sides);
        const rad = (edgeLen * 0.5) / Math.sin(Math.PI / sides);
        let nx = -dy / edgeLen, ny = dx / edgeLen;
        // Pick normal pointing toward the side where other atoms are sparser
        const scoreSide = (sx, sy) =>
          mState.atoms.reduce((acc, a) => acc + (Math.hypot(a.x - sx, a.y - sy) < rad * 1.1 ? 1 : 0), 0);
        const c1 = [mx + nx * apothem, my + ny * apothem];
        const c2 = [mx - nx * apothem, my - ny * apothem];
        if (scoreSide(c2[0], c2[1]) < scoreSide(c1[0], c1[1])) {
          cx = c2[0]; cy = c2[1];
        } else {
          cx = c1[0]; cy = c1[1];
        }
        rotOffset = Math.atan2(a1.y - cy, a1.x - cx);
        // Build ring using exact radius rad
        const ring = createRingData(cx, cy, sides, rad, aromatic, mState.uid + 1, rotOffset);
        mState.uid += sides + 2;
        mergeRingIntoState(ring, aromatic);
        return;
      }
    } else if (hitAtom) {
      const ang = smartFreeAngle(hitAtom);
      cx = hitAtom.x + r * Math.cos(ang);
      cy = hitAtom.y + r * Math.sin(ang);
      rotOffset = ang + Math.PI; // place a vertex right on hitAtom
    }

    const ring = createRingData(cx, cy, sides, r, aromatic, mState.uid + 1, rotOffset);
    mState.uid += sides + 2;
    mergeRingIntoState(ring, aromatic);
  }

  function mergeRingIntoState(ring, aromatic) {
    const idMap = {};
    for (const na of ring.atoms) {
      const ex = findAtomNear([na.x, na.y], 10);
      if (ex) {
        idMap[na.id] = ex.id;
        if (aromatic) { ex.autoH = false; ex.aromatic = true; }
      } else {
        idMap[na.id] = na.id;
        mState.atoms.push(na);
      }
    }
    for (const nb of ring.bonds) {
      const f = idMap[nb.from], t = idMap[nb.to];
      if (!mState.bonds.some((b) => (b.from === f && b.to === t) || (b.from === t && b.to === f))) {
        mState.bonds.push({ from: f, to: t, order: nb.order });
      }
    }
    for (const ar of ring.aromaticRings) {
      mState.aromaticRings.push({ atomIds: ar.atomIds.map((id) => idMap[id]) });
    }
    renderPad();
    pushMolHistory();
  }

  function bindPadEvents() {
    const modal = document.getElementById("mol-modal");
    const svg = getPadSvg();
    if (!modal || !svg) return;

    const presetSel = document.getElementById("mol-preset-select");
    presetSel.innerHTML = `<option value="">-- 载入高频有机物 --</option>`;
    for (const pr of ORGANIC_PRESETS) {
      const opt = document.createElement("option");
      opt.value = pr.id;
      opt.textContent = pr.name;
      presetSel.appendChild(opt);
    }
    presetSel.addEventListener("change", () => {
      const pr = ORGANIC_PRESETS.find((x) => x.id === presetSel.value);
      if (pr) loadMolData(pr.build());
      presetSel.value = "";
    });

    const parseInput = document.getElementById("mol-text-input");
    const parseBtn = document.getElementById("mol-parse-btn");
    function doParse() {
      const parsed = parseCondensedToMolecule(parseInput.value, mState.style, mState.ringStyle);
      if (parsed) loadMolData(parsed);
    }
    parseBtn.addEventListener("click", doParse);
    parseInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doParse(); } });

    document.querySelectorAll(".mol-tool-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        mState.tool = btn.dataset.mtool;
        syncControls();
      });
    });

    document.getElementById("mol-style-select").addEventListener("change", (e) => {
      mState.style = e.target.value;
      renderPad();
      pushMolHistory();
    });
    const ringStyleSel = document.getElementById("mol-ring-style");
    if (ringStyleSel) {
      ringStyleSel.addEventListener("change", (e) => {
        mState.ringStyle = e.target.value;
        renderPad();
        pushMolHistory();
      });
    }

    const chipsWrap = document.getElementById("mol-group-chips");
    chipsWrap.innerHTML = "";
    for (const g of GROUP_CHIPS) {
      const b = document.createElement("button");
      b.className = "mol-group-chip";
      b.dataset.group = g.text;
      b.textContent = g.display;
      b.addEventListener("click", () => {
        mState.activeGroup = g.text;
        mState.activeIsSymbol = Boolean(g.symbol);
        mState.tool = "label";
        document.getElementById("mol-custom-group").value = g.text;
        syncControls();
      });
      chipsWrap.appendChild(b);
    }

    document.getElementById("mol-custom-group").addEventListener("input", (e) => {
      mState.activeGroup = e.target.value.trim() || "C";
      mState.activeIsSymbol = ["+", "→", "⇌"].includes(mState.activeGroup);
      mState.tool = "label";
      syncControls();
    });

    document.getElementById("mol-undo-btn").addEventListener("click", undoMol);
    document.getElementById("mol-clear-btn").addEventListener("click", () => {
      mState.atoms = []; mState.bonds = []; mState.aromaticRings = [];
      renderPad();
      pushMolHistory();
    });
    document.getElementById("mol-close-btn").addEventListener("click", closeEditor);
    document.getElementById("mol-cancel-btn").addEventListener("click", closeEditor);
    document.getElementById("mol-insert-btn").addEventListener("click", () => {
      if (!mState.atoms.length) return;
      const result = {
        style: mState.style,
        ringStyle: mState.ringStyle,
        atoms: mState.atoms.map((a) => ({ ...a })),
        bonds: mState.bonds.map((b) => ({ ...b })),
        aromaticRings: mState.aromaticRings.map((r) => ({ ...r })),
        scale: 1.0,
      };
      const cb = mState.onConfirm;
      closeEditor();
      if (cb) cb(result);
    });

    // Local Ctrl/Cmd+Z undo inside modal
    window.addEventListener("keydown", (e) => {
      if (!mState.open) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoMol();
      } else if (e.key === "Escape") {
        closeEditor();
      }
    });

    svg.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const pt = clientToPad(e.clientX, e.clientY);

      if (mState.tool === "benzene") { addRingAt(pt, 6, true); return; }
      if (mState.tool === "cyclohexane") { addRingAt(pt, 6, false); return; }
      if (mState.tool === "cyclopentane") { addRingAt(pt, 5, false); return; }

      if (mState.tool === "move") {
        const hitAtom = findAtomNear(pt, 16);
        if (hitAtom) {
          mState.drag = { mode: "move", atomId: hitAtom.id };
          svg.setPointerCapture(e.pointerId);
        }
        return;
      }

      if (mState.tool === "erase") {
        const hitAtom = findAtomNear(pt, 14);
        if (hitAtom) {
          mState.atoms = mState.atoms.filter((a) => a.id !== hitAtom.id);
          mState.bonds = mState.bonds.filter((b) => b.from !== hitAtom.id && b.to !== hitAtom.id);
          mState.aromaticRings = mState.aromaticRings.filter((r) => !r.atomIds.includes(hitAtom.id));
          renderPad();
          pushMolHistory();
          return;
        }
        const hitBond = findBondNear(pt, 10);
        if (hitBond) {
          mState.bonds = mState.bonds.filter((b) => b !== hitBond);
          // Clean up orphaned plain carbons left behind after deleting a bond
          const connected = new Set();
          mState.bonds.forEach((b) => { connected.add(b.from); connected.add(b.to); });
          if (mState.atoms.length > 1) {
            mState.atoms = mState.atoms.filter((a) => connected.has(a.id) || a.isSymbol);
          }
          renderPad();
          pushMolHistory();
        }
        return;
      }

      if (mState.tool === "label") {
        const hitAtom = findAtomNear(pt, 16);
        const grp = mState.activeGroup || "C";
        if (hitAtom) {
          hitAtom.label = grp;
          hitAtom.autoH = grp === "C";
          hitAtom.isSymbol = mState.activeIsSymbol;
          renderPad();
          pushMolHistory();
        } else if (mState.activeIsSymbol) {
          // Allow placing standalone '+' / '→' / '⇌' directly on empty canvas
          mState.atoms.push({ id: nextAtomId(), x: pt[0], y: pt[1], label: grp, autoH: false, isSymbol: true });
          renderPad();
          pushMolHistory();
        }
        return;
      }

      const order = mState.tool === "bond2" ? 2 : mState.tool === "bond3" ? 3 : 1;
      const hitAtom = findAtomNear(pt, 14);
      if (!hitAtom) {
        const hitBond = findBondNear(pt, 8);
        if (hitBond) {
          hitBond.order = hitBond.order === order ? (order % 3) + 1 : order;
          renderPad();
          pushMolHistory();
          return;
        }
      }

      const startPt = hitAtom ? [hitAtom.x, hitAtom.y] : pt;
      mState.drag = {
        mode: "bond",
        order,
        startAtomId: hitAtom ? hitAtom.id : null,
        startAtom: hitAtom || null,
        startPt,
        endPt: snap30(startPt, pt, hitAtom),
      };
      svg.setPointerCapture(e.pointerId);
      renderPad();
    });

    svg.addEventListener("pointermove", (e) => {
      if (!mState.drag) return;
      const pt = clientToPad(e.clientX, e.clientY);

      if (mState.drag.mode === "move") {
        const atom = mState.atoms.find((a) => a.id === mState.drag.atomId);
        if (atom) {
          atom.x = Number(pt[0].toFixed(2));
          atom.y = Number(pt[1].toFixed(2));
          renderPad();
        }
        return;
      }

      const nearEnd = findAtomNear(pt, 13);
      if (nearEnd && nearEnd.id !== mState.drag.startAtomId) {
        mState.drag.endPt = [nearEnd.x, nearEnd.y];
        mState.drag.endAtomId = nearEnd.id;
      } else {
        mState.drag.endPt = snap30(mState.drag.startPt, pt, mState.drag.startAtom);
        mState.drag.endAtomId = null;
      }
      renderPad();
    });

    svg.addEventListener("pointerup", () => {
      if (!mState.drag) return;
      const d = mState.drag;
      mState.drag = null;

      if (d.mode === "move") {
        renderPad();
        pushMolHistory();
        return;
      }

      let a1;
      if (d.startAtomId) {
        a1 = mState.atoms.find((a) => a.id === d.startAtomId);
      } else {
        a1 = { id: nextAtomId(), x: d.startPt[0], y: d.startPt[1], label: "C", autoH: true };
        mState.atoms.push(a1);
      }

      let a2;
      if (d.endAtomId) {
        a2 = mState.atoms.find((a) => a.id === d.endAtomId);
      } else {
        const near = findAtomNear(d.endPt, 10);
        if (near && near.id !== a1.id) {
          a2 = near;
        } else {
          a2 = { id: nextAtomId(), x: d.endPt[0], y: d.endPt[1], label: "C", autoH: true };
          mState.atoms.push(a2);
        }
      }

      if (a1 && a2 && a1.id !== a2.id) {
        const existing = mState.bonds.find((b) => (b.from === a1.id && b.to === a2.id) || (b.from === a2.id && b.to === a1.id));
        if (existing) {
          existing.order = d.order;
        } else {
          mState.bonds.push({ from: a1.id, to: a2.id, order: d.order });
        }
      }
      renderPad();
      pushMolHistory();
    });
  }

  function openEditor(initialMol, onConfirm) {
    mState.open = true;
    mState.onConfirm = onConfirm;
    mState.history = [];
    document.getElementById("mol-modal").classList.remove("hidden");
    if (initialMol) {
      loadMolData(initialMol);
    } else {
      loadMolData(ORGANIC_PRESETS[2].build());
    }
    syncControls();
  }

  function closeEditor() {
    mState.open = false;
    mState.drag = null;
    document.getElementById("mol-modal").classList.add("hidden");
  }

  window.addEventListener("DOMContentLoaded", bindPadEvents);
  global.ChemMolEditor = { openEditor, closeEditor, isOpen: () => mState.open };
})(window);
