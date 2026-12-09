(function (global) {
  "use strict";

  const { fmt, esc, LAYER_ORDER } = global.ChemSVG;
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
    { text: "H", display: "H" },
  ];

  const mState = {
    open: false,
    editingId: null,
    onConfirm: null,
    tool: "bond1", // bond1 | bond2 | bond3 | benzene | cyclohexane | cyclopentane | label | erase
    activeGroup: "OH",
    style: "condensed",
    atoms: [],
    bonds: [],
    aromaticRings: [],
    uid: 100,
    history: [],
    drag: null, // { startAtomId, startPt, curPt, snapAtomId }
  };

  function cloneMol() {
    return JSON.stringify({
      style: mState.style,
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

  function clientToPad(clientX, clientY) {
    const svg = getPadSvg();
    const rect = svg.getBoundingClientRect();
    const vb = { x: -180, y: -125, w: 360, h: 250 };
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

  function snap30(startPt, curPt) {
    const dx = curPt[0] - startPt[0], dy = curPt[1] - startPt[1];
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return [startPt[0] + BOND_LEN * Math.cos(-Math.PI / 6), startPt[1] + BOND_LEN * Math.sin(-Math.PI / 6)];
    const step = Math.PI / 6; // 30 degrees
    const ang = Math.round(Math.atan2(dy, dx) / step) * step;
    return [
      Number((startPt[0] + BOND_LEN * Math.cos(ang)).toFixed(2)),
      Number((startPt[1] + BOND_LEN * Math.sin(ang)).toFixed(2)),
    ];
  }

  function loadMolData(data) {
    if (!data) return;
    // Center around (0, 0) in pad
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

    // Render molecule centered at its own centroid offset preserved by keeping (0,0) reference:
    // Note buildMoleculePart centers around centroid, so for interactive editing we pass raw offset!
    const atoms = mState.atoms;
    let cx0 = 0, cy0 = 0;
    if (atoms.length) {
      cx0 = (Math.min(...atoms.map((a) => a.x)) + Math.max(...atoms.map((a) => a.x))) * 0.5;
      cy0 = (Math.min(...atoms.map((a) => a.y)) + Math.max(...atoms.map((a) => a.y))) * 0.5;
    }
    const rendered = buildMoleculePart(cx0, cy0, theme, {
      atoms: mState.atoms,
      bonds: mState.bonds,
      aromaticRings: mState.aromaticRings,
      style: mState.style,
      scale: 1.1,
    });

    // Wait: if scale=1.1, world atom positions slightly shift from pad coords; for exact WYSIWYG pad editing use scale=1.0!
    const exactRendered = buildMoleculePart(cx0, cy0, theme, {
      atoms: mState.atoms,
      bonds: mState.bonds,
      aromaticRings: mState.aromaticRings,
      style: mState.style,
      scale: 1.0,
    });

    const parts = [
      `<defs><pattern id="mol-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="0.8" fill="#cbd5e1"/></pattern></defs>`,
      `<rect x="-180" y="-125" width="360" height="250" fill="#ffffff"/>`,
      `<rect x="-180" y="-125" width="360" height="250" fill="url(#mol-grid)"/>`,
    ];

    for (const lname of LAYER_ORDER) {
      if (exactRendered.layers[lname] && exactRendered.layers[lname].length) {
        parts.push(`<g pointer-events="none">${exactRendered.layers[lname].join("")}</g>`);
      }
    }

    // Interactive vertex dots
    for (const a of mState.atoms) {
      parts.push(`<circle cx="${fmt(a.x)}" cy="${fmt(a.y)}" r="5" fill="rgba(31,94,255,0.12)" stroke="#1f5eff" stroke-width="0.9" pointer-events="none"/>`);
    }

    // Live drag bond preview
    if (mState.drag) {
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
    document.querySelectorAll(".mol-tool-btn").forEach((b) => b.classList.toggle("active", b.dataset.mtool === mState.tool));
    document.querySelectorAll(".mol-group-chip").forEach((b) => b.classList.toggle("active", b.dataset.group === mState.activeGroup));
  }

  function addRingAt(pt, sides, aromatic) {
    const near = findAtomNear(pt, 16);
    const r = BOND_LEN * 0.92;
    let cx = pt[0], cy = pt[1];
    if (near) {
      cx = near.x + r;
      cy = near.y;
    }
    const ring = createRingData(cx, cy, sides, r, aromatic, mState.uid + 1);
    mState.uid += sides + 2;
    if (aromatic) {
      ring.atoms.forEach((a) => { a.autoH = false; a.aromatic = true; a.label = "C"; });
    }
    // Merge vertices close to existing atoms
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

    // Populate preset select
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

    // Quick text parse
    const parseInput = document.getElementById("mol-text-input");
    const parseBtn = document.getElementById("mol-parse-btn");
    function doParse() {
      const parsed = parseCondensedToMolecule(parseInput.value, mState.style);
      if (parsed) loadMolData(parsed);
    }
    parseBtn.addEventListener("click", doParse);
    parseInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doParse(); } });

    // Tool buttons
    document.querySelectorAll(".mol-tool-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        mState.tool = btn.dataset.mtool;
        syncControls();
      });
    });

    // Style switch
    document.getElementById("mol-style-select").addEventListener("change", (e) => {
      mState.style = e.target.value;
      renderPad();
      pushMolHistory();
    });

    // Group chips
    const chipsWrap = document.getElementById("mol-group-chips");
    chipsWrap.innerHTML = "";
    for (const g of GROUP_CHIPS) {
      const b = document.createElement("button");
      b.className = "mol-group-chip";
      b.dataset.group = g.text;
      b.textContent = g.display;
      b.addEventListener("click", () => {
        mState.activeGroup = g.text;
        mState.tool = "label";
        document.getElementById("mol-custom-group").value = g.text;
        syncControls();
      });
      chipsWrap.appendChild(b);
    }

    document.getElementById("mol-custom-group").addEventListener("input", (e) => {
      mState.activeGroup = e.target.value.trim() || "C";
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
        atoms: mState.atoms.map((a) => ({ ...a })),
        bonds: mState.bonds.map((b) => ({ ...b })),
        aromaticRings: mState.aromaticRings.map((r) => ({ ...r })),
        scale: 1.0,
      };
      const cb = mState.onConfirm;
      closeEditor();
      if (cb) cb(result);
    });

    // SVG pointer interactions
    svg.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const pt = clientToPad(e.clientX, e.clientY);

      if (mState.tool === "benzene") { addRingAt(pt, 6, true); return; }
      if (mState.tool === "cyclohexane") { addRingAt(pt, 6, false); return; }
      if (mState.tool === "cyclopentane") { addRingAt(pt, 5, false); return; }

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
          renderPad();
          pushMolHistory();
        }
        return;
      }

      if (mState.tool === "label") {
        const hitAtom = findAtomNear(pt, 16);
        if (hitAtom) {
          const grp = mState.activeGroup || "C";
          hitAtom.label = grp;
          hitAtom.autoH = grp === "C";
          renderPad();
          pushMolHistory();
        }
        return;
      }

      // Bond drawing tools (bond1, bond2, bond3)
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
        order,
        startAtomId: hitAtom ? hitAtom.id : null,
        startPt,
        endPt: snap30(startPt, pt),
        moved: false,
      };
      svg.setPointerCapture(e.pointerId);
      renderPad();
    });

    svg.addEventListener("pointermove", (e) => {
      if (!mState.drag) return;
      const pt = clientToPad(e.clientX, e.clientY);
      if (Math.hypot(pt[0] - mState.drag.startPt[0], pt[1] - mState.drag.startPt[1]) > 8) {
        mState.drag.moved = true;
      }
      const nearEnd = findAtomNear(pt, 13);
      if (nearEnd && nearEnd.id !== mState.drag.startAtomId) {
        mState.drag.endPt = [nearEnd.x, nearEnd.y];
        mState.drag.endAtomId = nearEnd.id;
      } else {
        mState.drag.endPt = snap30(mState.drag.startPt, pt);
        mState.drag.endAtomId = null;
      }
      renderPad();
    });

    svg.addEventListener("pointerup", () => {
      if (!mState.drag) return;
      const d = mState.drag;
      mState.drag = null;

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
      loadMolData(ORGANIC_PRESETS[2].build()); // Default phenol (benzene ring + OH) for immediate clarity
    }
    syncControls();
  }

  function closeEditor() {
    mState.open = false;
    mState.drag = null;
    document.getElementById("mol-modal").classList.add("hidden");
  }

  window.addEventListener("DOMContentLoaded", bindPadEvents);
  global.ChemMolEditor = { openEditor, closeEditor };
})(window);
