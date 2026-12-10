(function (global) {
  "use strict";

  const { LAYER_ORDER, fmt, esc } = global.ChemSVG;
  const { getTheme } = global.ChemTheme;
  const { CATALOG, META_BY_TYPE, createApparatus } = global.ChemApparatus;
  const { PRESETS, resolveSpecToSceneState } = global.ChemPresets;
  const {
    renderSceneElements,
    buildExportSvg,
    buildQuadExportSvg,
    svgToPngBlob,
    downloadBlob,
    buildCompatibleJson,
  } = global.ChemExporter;

  const CIRCLED_NUMS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];

  const CHEM_KEYPAD_KEYS = [
    { label: "₂", insert: "_2" },
    { label: "₃", insert: "_3" },
    { label: "₄", insert: "_4" },
    { label: "⁺", insert: "^+" },
    { label: "²⁺", insert: "^{2+}" },
    { label: "⁻", insert: "^-" },
    { label: "²⁻", insert: "^{2-}" },
    { label: "·", insert: "·" },
    { label: "↑", insert: "↑" },
    { label: "↓", insert: "↓" },
    { label: "⇌", insert: "⇌" },
    { label: "→", insert: "→" },
    { label: "△", insert: "△" },
    { label: "CCl₄", replace: "CCl_4" },
    { label: "H₂SO₄", replace: "H_2SO_4" },
    { label: "CuSO₄·5H₂O", replace: "CuSO_4·5H_2O" },
    { label: "Fe³⁺", replace: "Fe^{3+}" },
    { label: "CH₃COOH", replace: "CH_3COOH" },
    { label: "①", replace: "①" },
    { label: "②", replace: "②" },
    { label: "③", replace: "③" },
  ];

  const state = {
    themeName: "exam-bw",
    background: "white",
    parts: [],
    molecules: [],
    tubes: [],
    callouts: [],
    labels: [],
    selection: null,  // { kind, id } when single selected
    multiSel: [],     // [{ kind, id }, ...] when 1+ selected
    tool: "select",   // 'select' | 'marquee' | 'tube' | 'callout' | 'label'
    snap: true,
    showGrid: true,
    quadMode: false,
    quadPanel: "A",
    quadLayout: "2x2",
    quadPanels: { A: null, B: null, C: null, D: null },
    view: { cx: 260, cy: 210, zoom: 1.0 },
    uidCounter: 1,
    labelCounter: 0,
    snapHint: null,
    marqueeBox: null,
    drawingTube: null,
    drawingCallout: null,
    drag: null,
    pointers: new Map(),
    pinch: null,
    pinchJustEnded: false,
    lastWasMobile: window.innerWidth <= 768,
    history: [],
    redoStack: [],
  };

  // DOM refs
  const svgEl = document.getElementById("editor-svg");
  const viewportEl = document.getElementById("canvas-viewport");
  const paletteListEl = document.getElementById("palette-list");
  const presetListEl = document.getElementById("preset-list");
  const inspectorBodyEl = document.getElementById("inspector-body");
  const inspectorBadgeEl = document.getElementById("inspector-badge");
  const statusCoordsEl = document.getElementById("status-coords");
  const zoomLabelEl = document.getElementById("zoom-label");
  const modeBannerEl = document.getElementById("mode-banner");
  const mobileSelBarEl = document.getElementById("mobile-sel-bar");
  const toastEl = document.getElementById("toast");
  const sidebarLeftEl = document.getElementById("sidebar-left");
  const sidebarRightEl = document.getElementById("sidebar-right");
  const sheetBackdropEl = document.getElementById("sheet-backdrop");
  const quadBarEl = document.getElementById("quad-bar");

  function isMobile() {
    return window.innerWidth <= 768;
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2400);
  }

  function nextId(prefix) {
    state.uidCounter += 1;
    return `${prefix}_${state.uidCounter}`;
  }

  function clonePanelData() {
    return {
      parts: state.parts.map((p) => ({ id: p.id, type: p.type, x: p.x, y: p.y, params: JSON.parse(JSON.stringify(p.params)) })),
      molecules: state.molecules.map((m) => ({ id: m.id, x: m.x, y: m.y, data: JSON.parse(JSON.stringify(m.data)) })),
      tubes: state.tubes.map((t) => ({
        id: t.id,
        points: t.points.map((pt) => [...pt]),
        corner_radius: t.corner_radius,
        outer_width: t.outer_width,
        inner_width: t.inner_width,
        rubber_joint_at: [...(t.rubber_joint_at || [])],
      })),
      callouts: state.callouts.map((c) => ({ id: c.id, start: [...c.start], end: [...c.end], text: c.text, dot: c.dot, font_size: c.font_size })),
      labels: state.labels.map((lb) => ({ id: lb.id, pos: [...lb.pos], text: lb.text, anchor: lb.anchor, font_size: lb.font_size })),
    };
  }

  function applyPanelData(panel) {
    const p = panel || { parts: [], molecules: [], tubes: [], callouts: [], labels: [] };
    state.parts = (p.parts || []).map((x) => ({ ...x, rendered: null }));
    state.molecules = (p.molecules || []).map((x) => ({ ...x, rendered: null }));
    state.tubes = (p.tubes || []).map((x) => ({ ...x, rendered: null }));
    state.callouts = (p.callouts || []).map((x) => ({ ...x, rendered: null }));
    state.labels = (p.labels || []).map((x) => ({ ...x, rendered: null }));
    clearSelection();
  }

  function snapshot() {
    if (state.quadMode) state.quadPanels[state.quadPanel] = clonePanelData();
    return JSON.stringify({
      themeName: state.themeName,
      background: state.background,
      quadMode: state.quadMode,
      quadPanel: state.quadPanel,
      quadLayout: state.quadLayout,
      quadPanels: state.quadPanels,
      current: clonePanelData(),
    });
  }

  function pushHistory() {
    const snap = snapshot();
    if (state.history.length && state.history[state.history.length - 1] === snap) return;
    state.history.push(snap);
    if (state.history.length > 60) state.history.shift();
    state.redoStack = [];
    saveDraft();
  }

  function restoreSnapshot(snapStr) {
    const data = JSON.parse(snapStr);
    state.themeName = data.themeName || "exam-bw";
    state.background = data.background || "white";
    state.quadMode = Boolean(data.quadMode);
    state.quadPanel = data.quadPanel || "A";
    state.quadLayout = data.quadLayout || "2x2";
    state.quadPanels = data.quadPanels || { A: null, B: null, C: null, D: null };
    applyPanelData(data.current || data);
    syncQuadUI();
    document.getElementById("select-theme").value = state.themeName;
    document.getElementById("select-bg").value = state.background;
    renderAll();
    renderInspector();
    saveDraft();
  }

  function saveDraft() {
    try {
      localStorage.setItem("chem_diagram_draft_v3", snapshot());
    } catch (_) {}
  }

  function undo() {
    if (state.history.length <= 1) return;
    const cur = state.history.pop();
    state.redoStack.push(cur);
    restoreSnapshot(state.history[state.history.length - 1]);
  }

  function redo() {
    if (!state.redoStack.length) return;
    const next = state.redoStack.pop();
    state.history.push(next);
    restoreSnapshot(next);
  }

  // Selection helpers
  function isSelected(kind, id) {
    return state.multiSel.some((s) => s.kind === kind && s.id === id);
  }

  function setSingleSelection(kind, id) {
    state.selection = { kind, id };
    state.multiSel = [{ kind, id }];
  }

  function clearSelection() {
    state.selection = null;
    state.multiSel = [];
  }

  function toggleMultiSelection(kind, id) {
    const idx = state.multiSel.findIndex((s) => s.kind === kind && s.id === id);
    if (idx >= 0) state.multiSel.splice(idx, 1);
    else state.multiSel.push({ kind, id });
    state.selection = state.multiSel.length === 1 ? state.multiSel[0] : null;
  }

  function selectAll() {
    const all = [
      ...state.parts.map((p) => ({ kind: "part", id: p.id })),
      ...state.molecules.map((m) => ({ kind: "molecule", id: m.id })),
      ...state.tubes.map((t) => ({ kind: "tube", id: t.id })),
      ...state.callouts.map((c) => ({ kind: "callout", id: c.id })),
      ...state.labels.map((l) => ({ kind: "label", id: l.id })),
    ];
    state.multiSel = all;
    state.selection = all.length === 1 ? all[0] : null;
    setTool("select");
    renderAll();
    renderInspector();
    if (all.length) showToast(`已选中全部 ${all.length} 项，可直接一起拖动`);
  }

  function findItemByRef(ref) {
    if (!ref) return null;
    if (ref.kind === "part") return state.parts.find((p) => p.id === ref.id) || null;
    if (ref.kind === "molecule") return state.molecules.find((m) => m.id === ref.id) || null;
    if (ref.kind === "tube") return state.tubes.find((t) => t.id === ref.id) || null;
    if (ref.kind === "callout") return state.callouts.find((c) => c.id === ref.id) || null;
    if (ref.kind === "label") return state.labels.find((l) => l.id === ref.id) || null;
    return null;
  }

  function getSelectedItem() {
    if (state.multiSel.length !== 1) return null;
    return findItemByRef(state.multiSel[0]);
  }

  // Mobile Bottom Sheets
  function closeMobileSheets() {
    sidebarLeftEl.classList.remove("mobile-open");
    sidebarRightEl.classList.remove("mobile-open");
    sheetBackdropEl.classList.add("hidden");
    document.querySelectorAll(".mb-btn").forEach((b) => b.classList.remove("active"));
  }

  function openMobileSheet(which) {
    closeMobileSheets();
    if (which === "apparatus" || which === "presets") {
      switchLeftTab(which);
      sidebarLeftEl.classList.add("mobile-open");
      sheetBackdropEl.classList.remove("hidden");
    } else if (which === "inspector") {
      renderInspector();
      sidebarRightEl.classList.add("mobile-open");
      sheetBackdropEl.classList.remove("hidden");
    }
    const btn = document.querySelector(`.mb-btn[data-mb="${which}"]`);
    if (btn) btn.classList.add("active");
  }

  function switchLeftTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabName}`));
  }

  // Quad Mode (A/B/C/D)
  function syncQuadUI() {
    const btn = document.getElementById("btn-quad-mode");
    if (btn) btn.classList.toggle("active", state.quadMode);
    if (quadBarEl) quadBarEl.classList.toggle("hidden", !state.quadMode);
    document.querySelectorAll(".quad-tab").forEach((t) => t.classList.toggle("active", t.dataset.panel === state.quadPanel));
    const layoutSel = document.getElementById("quad-layout");
    if (layoutSel) layoutSel.value = state.quadLayout;
  }

  function toggleQuadMode() {
    const theme = getTheme(state.themeName);
    if (!state.quadMode) {
      state.quadMode = true;
      state.quadPanel = "A";
      state.quadPanels.A = clonePanelData();
      const defaults = { B: "filtration", C: "distillation", D: "gas_solid_heat" };
      for (const [k, pid] of Object.entries(defaults)) {
        if (!state.quadPanels[k]) {
          const pr = PRESETS.find((x) => x.id === pid);
          if (pr) {
            const res = resolveSpecToSceneState(pr.buildSpec(), theme);
            state.quadPanels[k] = { parts: res.parts, molecules: [], tubes: res.tubes, callouts: res.callouts, labels: res.labels };
          }
        }
      }
      showToast("已开启 A·B·C·D 四联图模式，点击顶部标签切换编辑各子图");
    } else {
      state.quadPanels[state.quadPanel] = clonePanelData();
      state.quadMode = false;
      showToast("已切换回单图模式");
    }
    syncQuadUI();
    renderAll();
    renderInspector();
    pushHistory();
  }

  function switchQuadPanel(targetKey) {
    if (!state.quadMode || targetKey === state.quadPanel) return;
    state.quadPanels[state.quadPanel] = clonePanelData();
    state.quadPanel = targetKey;
    applyPanelData(state.quadPanels[targetKey]);
    syncQuadUI();
    centerViewOnContent();
    renderAll();
    renderInspector();
    pushHistory();
  }

  // Coordinate conversions
  function getViewportBox() {
    const rect = viewportEl.getBoundingClientRect();
    const w = Math.max(240, rect.width || 800);
    const h = Math.max(240, rect.height || 600);
    const vw = w / state.view.zoom;
    const vh = h / state.view.zoom;
    return { x: state.view.cx - vw / 2, y: state.view.cy - vh / 2, w: vw, h: vh, pxW: w, pxH: h };
  }

  function clientToSvg(clientX, clientY) {
    const rect = svgEl.getBoundingClientRect();
    const vb = getViewportBox();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    return [vb.x + nx * vb.w, vb.y + ny * vb.h];
  }

  function findNearestAnchor(pt, excludeId = null, maxDist = 14) {
    let best = null;
    let bestDist = maxDist;
    for (const p of [...state.parts, ...state.molecules]) {
      if (p.id === excludeId || !p.rendered) continue;
      for (const [aname, apt] of Object.entries(p.rendered.anchors)) {
        const d = Math.hypot(pt[0] - apt[0], pt[1] - apt[1]);
        if (d < bestDist) {
          bestDist = d;
          best = { partId: p.id, anchorName: aname, pt: [apt[0], apt[1]], dist: d };
        }
      }
    }
    return best;
  }

  function centerViewOnContent() {
    const theme = getTheme(state.themeName);
    const items = renderSceneElements(state, theme);
    if (!items.length) {
      state.view = { cx: 260, cy: 210, zoom: 1.0 };
      return;
    }
    const xmin = Math.min(...items.map((i) => i.bbox[0]));
    const ymin = Math.min(...items.map((i) => i.bbox[1]));
    const xmax = Math.max(...items.map((i) => i.bbox[2]));
    const ymax = Math.max(...items.map((i) => i.bbox[3]));
    state.view.cx = (xmin + xmax) * 0.5;
    state.view.cy = (ymin + ymax) * 0.5;
    const rect = viewportEl.getBoundingClientRect();
    if (rect.width > 50 && rect.height > 50) {
      const fitZoom = Math.min((rect.width * 0.8) / Math.max(80, xmax - xmin), (rect.height * 0.78) / Math.max(80, ymax - ymin));
      state.view.zoom = Math.max(0.45, Math.min(1.5, Number(fitZoom.toFixed(2))));
    }
  }

  // Render SVG canvas
  function renderAll() {
    const theme = getTheme(state.themeName);
    renderSceneElements(state, theme);
    const vb = getViewportBox();
    svgEl.setAttribute("viewBox", `${fmt(vb.x)} ${fmt(vb.y)} ${fmt(vb.w)} ${fmt(vb.h)}`);
    zoomLabelEl.textContent = `${Math.round(state.view.zoom * 100)}%`;

    const out = [];
    out.push(`<defs>
      <pattern id="chem-grid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" stroke-width="0.6"/>
      </pattern>
    </defs>`);
    out.push(`<rect x="${fmt(vb.x)}" y="${fmt(vb.y)}" width="${fmt(vb.w)}" height="${fmt(vb.h)}" fill="${state.background === "transparent" ? "#f8fafc" : "#ffffff"}" data-bg="1"/>`);
    if (state.showGrid) {
      out.push(`<rect x="${fmt(vb.x)}" y="${fmt(vb.y)}" width="${fmt(vb.w)}" height="${fmt(vb.h)}" fill="url(#chem-grid)" data-bg="1"/>`);
    }

    const allItems = [
      ...state.parts.map((p) => p.rendered),
      ...state.molecules.map((m) => m.rendered),
      ...state.tubes.map((t) => t.rendered),
      ...state.callouts.map((c) => c.rendered),
      ...state.labels.map((lb) => lb.rendered),
    ];
    for (const lname of LAYER_ORDER) {
      if (lname === "background") continue;
      const elems = [];
      for (const item of allItems) {
        if (item && item.layers[lname]) elems.push(...item.layers[lname]);
      }
      if (elems.length) out.push(`<g pointer-events="none">${elems.join("")}</g>`);
    }

    // Hitboxes
    const hitPriority = (type) => {
      if (type === "retort_stand" || type === "tripod") return 0;
      if (["water_trough", "water_bath", "beaker", "conical_flask", "round_flask", "flat_flask", "distillation_flask", "wash_bottle", "gas_bottle", "kipp_generator"].includes(type)) return 1;
      if (["separatory_funnel", "thistle_funnel", "funnel", "condenser"].includes(type)) return 2;
      return 3;
    };
    const sortedParts = [...state.parts].sort((a, b) => hitPriority(a.type) - hitPriority(b.type));
    const pad = isMobile() ? 8 : 4;
    const hitboxes = [];

    for (const p of sortedParts) {
      if (p.type === "retort_stand") {
        const bw = Number(p.params.base_width ?? 176);
        const rodH = Number(p.params.rod_height ?? 246);
        const rodSide = p.params.rod_side || "left";
        const dir = rodSide === "left" ? 1 : -1;
        const rodX = p.x + (rodSide === "left" ? -bw / 2 + 26 : bw / 2 - 26);
        hitboxes.push(`<rect class="part-hitbox" data-kind="part" data-id="${esc(p.id)}" x="${fmt(p.x - bw / 2 - 4)}" y="${fmt(p.y - 16)}" width="${fmt(bw + 8)}" height="20" fill="transparent"/>`);
        hitboxes.push(`<rect class="part-hitbox" data-kind="part" data-id="${esc(p.id)}" x="${fmt(rodX - 11)}" y="${fmt(p.y - rodH - 4)}" width="22" height="${fmt(rodH)}" fill="transparent"/>`);
        for (const att of p.params.attachments || []) {
          const ay = p.y + Number(att.y ?? -145);
          const reach = Number(att.reach ?? 96);
          const armEnd = rodX + dir * reach;
          const extra = (att.type || "ring") === "ring" ? Number(att.ring_width ?? 52) / 2 + 4 : 8;
          const minX = Math.min(rodX, armEnd + dir * extra) - 6;
          const maxX = Math.max(rodX, armEnd + dir * extra) + 6;
          hitboxes.push(`<rect class="part-hitbox" data-kind="part" data-id="${esc(p.id)}" x="${fmt(minX)}" y="${fmt(ay - 9)}" width="${fmt(maxX - minX)}" height="18" fill="transparent"/>`);
        }
        continue;
      }
      const [x1, y1, x2, y2] = p.rendered.bbox;
      hitboxes.push(`<rect class="part-hitbox" data-kind="part" data-id="${esc(p.id)}" x="${fmt(x1 - pad)}" y="${fmt(y1 - pad)}" width="${fmt(x2 - x1 + pad * 2)}" height="${fmt(y2 - y1 + pad * 2)}" fill="transparent"/>`);
    }
    for (const m of state.molecules) {
      const [x1, y1, x2, y2] = m.rendered.bbox;
      hitboxes.push(`<rect class="part-hitbox" data-kind="molecule" data-id="${esc(m.id)}" x="${fmt(x1 - pad)}" y="${fmt(y1 - pad)}" width="${fmt(x2 - x1 + pad * 2)}" height="${fmt(y2 - y1 + pad * 2)}" fill="transparent"/>`);
    }
    for (const t of state.tubes) {
      if (t.points.length >= 2) {
        const d = `M ${fmt(t.points[0][0])},${fmt(t.points[0][1])} ` + t.points.slice(1).map(([x, y]) => `L ${fmt(x)},${fmt(y)}`).join(" ");
        hitboxes.push(`<path class="part-hitbox" data-kind="tube" data-id="${esc(t.id)}" d="${d}" fill="none" stroke="transparent" stroke-width="${isMobile() ? 24 : 16}"/>`);
      }
    }
    for (const c of state.callouts) {
      const [x1, y1, x2, y2] = c.rendered.bbox;
      hitboxes.push(`<rect class="part-hitbox" data-kind="callout" data-id="${esc(c.id)}" x="${fmt(x1 - pad)}" y="${fmt(y1 - pad)}" width="${fmt(x2 - x1 + pad * 2)}" height="${fmt(y2 - y1 + pad * 2)}" fill="transparent"/>`);
    }
    for (const lb of state.labels) {
      const [x1, y1, x2, y2] = lb.rendered.bbox;
      hitboxes.push(`<rect class="part-hitbox" data-kind="label" data-id="${esc(lb.id)}" x="${fmt(x1 - pad)}" y="${fmt(y1 - pad)}" width="${fmt(x2 - x1 + pad * 2)}" height="${fmt(y2 - y1 + pad * 2)}" fill="transparent"/>`);
    }
    out.push(`<g>${hitboxes.join("")}</g>`);

    // Selection outlines & handles
    const hRad = (isMobile() ? 9.5 : 5.2) / Math.max(0.45, state.view.zoom);
    const hTouchRad = (isMobile() ? 18 : 9) / Math.max(0.45, state.view.zoom);
    const overlays = [];

    if (state.multiSel.length > 0) {
      let gxmin = Infinity, gymin = Infinity, gxmax = -Infinity, gymax = -Infinity;
      for (const ref of state.multiSel) {
        const item = findItemByRef(ref);
        if (!item || !item.rendered) continue;
        const [x1, y1, x2, y2] = item.rendered.bbox;
        gxmin = Math.min(gxmin, x1); gymin = Math.min(gymin, y1);
        gxmax = Math.max(gxmax, x2); gymax = Math.max(gymax, y2);
        overlays.push(
          `<rect x="${fmt(x1 - 4)}" y="${fmt(y1 - 4)}" width="${fmt(x2 - x1 + 8)}" height="${fmt(y2 - y1 + 8)}" fill="none" stroke="#1f5eff" stroke-width="1.1" stroke-dasharray="4,3" pointer-events="none"/>`
        );
      }
      if (state.multiSel.length > 1 && isFinite(gxmin)) {
        overlays.push(
          `<rect x="${fmt(gxmin - 10)}" y="${fmt(gymin - 10)}" width="${fmt(gxmax - gxmin + 20)}" height="${fmt(gymax - gymin + 20)}" fill="rgba(31,94,255,0.03)" stroke="#1f5eff" stroke-width="1.4" pointer-events="none"/>`
        );
      }
    }

    if (state.multiSel.length === 1) {
      const selRef = state.multiSel[0];
      const sel = findItemByRef(selRef);
      if (selRef.kind === "part" && sel) {
        for (const [aname, [ax, ay]] of Object.entries(sel.rendered.anchors)) {
          overlays.push(`<circle class="anchor-dot" cx="${fmt(ax)}" cy="${fmt(ay)}" r="2.8" fill="#ffffff" stroke="#1f5eff" stroke-width="1.2"/>`);
          if (sel.type === "retort_stand" && aname.startsWith("attach_")) {
            const idx = Number(aname.split("_")[1]);
            overlays.push(`<circle data-handle="stand_attach" data-idx="${idx}" cx="${fmt(ax)}" cy="${fmt(ay)}" r="${fmt(hTouchRad)}" fill="transparent"/>`);
            overlays.push(`<circle class="handle-vertex" data-handle="stand_attach" data-idx="${idx}" cx="${fmt(ax)}" cy="${fmt(ay)}" r="${fmt(hRad)}" fill="#1f5eff" stroke="#ffffff" stroke-width="1.6"/>`);
          }
        }
      } else if (selRef.kind === "tube" && sel) {
        sel.points.forEach(([px, py], idx) => {
          overlays.push(`<circle data-handle="tube_pt" data-idx="${idx}" cx="${fmt(px)}" cy="${fmt(py)}" r="${fmt(hTouchRad)}" fill="transparent"/>`);
          overlays.push(`<circle class="handle-vertex" data-handle="tube_pt" data-idx="${idx}" cx="${fmt(px)}" cy="${fmt(py)}" r="${fmt(hRad)}" fill="#1f5eff" stroke="#ffffff" stroke-width="1.6"/>`);
        });
      } else if (selRef.kind === "callout" && sel) {
        overlays.push(`<circle data-handle="callout_start" cx="${fmt(sel.start[0])}" cy="${fmt(sel.start[1])}" r="${fmt(hTouchRad)}" fill="transparent"/>`);
        overlays.push(`<circle class="handle-vertex" data-handle="callout_start" cx="${fmt(sel.start[0])}" cy="${fmt(sel.start[1])}" r="${fmt(hRad)}" fill="#16a34a" stroke="#ffffff" stroke-width="1.6"/>`);
        overlays.push(`<circle data-handle="callout_end" cx="${fmt(sel.end[0])}" cy="${fmt(sel.end[1])}" r="${fmt(hTouchRad)}" fill="transparent"/>`);
        overlays.push(`<circle class="handle-vertex" data-handle="callout_end" cx="${fmt(sel.end[0])}" cy="${fmt(sel.end[1])}" r="${fmt(hRad)}" fill="#1f5eff" stroke="#ffffff" stroke-width="1.6"/>`);
      }
    }

    if (state.tool === "tube" || (state.drag && (state.drag.kind === "part" || state.drag.kind === "molecule") && state.snap)) {
      for (const p of [...state.parts, ...state.molecules]) {
        if (state.drag && state.drag.id === p.id) continue;
        for (const [, [ax, ay]] of Object.entries(p.rendered.anchors)) {
          overlays.push(`<circle cx="${fmt(ax)}" cy="${fmt(ay)}" r="2.5" fill="rgba(22,163,74,0.35)" stroke="#16a34a" stroke-width="0.9" pointer-events="none"/>`);
        }
      }
    }

    if (state.snapHint) {
      const [sx, sy] = state.snapHint.to;
      overlays.push(`<circle cx="${fmt(sx)}" cy="${fmt(sy)}" r="7" fill="none" stroke="#16a34a" stroke-width="1.6" pointer-events="none"/>`);
      overlays.push(`<text x="${fmt(sx + 10)}" y="${fmt(sy - 10)}" font-size="11" fill="#15803d" font-family="sans-serif" pointer-events="none">${esc(state.snapHint.text)}</text>`);
    }

    if (state.marqueeBox) {
      const [mx1, my1, mx2, my2] = state.marqueeBox;
      overlays.push(
        `<rect x="${fmt(mx1)}" y="${fmt(my1)}" width="${fmt(mx2 - mx1)}" height="${fmt(my2 - my1)}" fill="rgba(31,94,255,0.08)" stroke="#1f5eff" stroke-width="1.2" stroke-dasharray="4,3" pointer-events="none"/>`
      );
    }

    if (state.drawingTube && state.drawingTube.points.length) {
      const pts = [...state.drawingTube.points];
      if (state.drawingTube.hover) pts.push(state.drawingTube.hover);
      const d = `M ${fmt(pts[0][0])},${fmt(pts[0][1])} ` + pts.slice(1).map(([x, y]) => `L ${fmt(x)},${fmt(y)}`).join(" ");
      overlays.push(`<path d="${d}" fill="none" stroke="#1f5eff" stroke-width="2" stroke-dasharray="5,3" pointer-events="none"/>`);
      for (const [px, py] of state.drawingTube.points) {
        overlays.push(`<circle cx="${fmt(px)}" cy="${fmt(py)}" r="4" fill="#1f5eff" stroke="#fff" stroke-width="1.2" pointer-events="none"/>`);
      }
    }
    if (state.drawingCallout) {
      const [sx, sy] = state.drawingCallout.start;
      const [ex, ey] = state.drawingCallout.end;
      overlays.push(`<line x1="${fmt(sx)}" y1="${fmt(sy)}" x2="${fmt(ex)}" y2="${fmt(ey)}" stroke="#1f5eff" stroke-width="1.5" stroke-dasharray="4,2" pointer-events="none"/>`);
    }

    out.push(`<g>${overlays.join("")}</g>`);
    svgEl.innerHTML = out.join("");
    updateMobileSelBar();
  }

  function updateMobileSelBar() {
    if (!mobileSelBarEl) return;
    if (!isMobile() || state.tool !== "select" || !state.multiSel.length || state.drag || state.pinch) {
      mobileSelBarEl.classList.add("hidden");
      return;
    }
    mobileSelBarEl.classList.remove("hidden");
    if (state.multiSel.length > 1) {
      mobileSelBarEl.innerHTML = `
        <span class="msb-title">已选 ${state.multiSel.length} 项</span>
        <button class="msb-btn" id="msb-dup">⧉ 复制</button>
        <button class="msb-btn danger" id="msb-del">🗑 删除</button>
        <button class="msb-btn" id="msb-clr">取消</button>
      `;
      document.getElementById("msb-dup").onclick = duplicateSelection;
      document.getElementById("msb-del").onclick = deleteSelection;
      document.getElementById("msb-clr").onclick = () => { clearSelection(); renderAll(); renderInspector(); };
      return;
    }

    const ref = state.multiSel[0];
    const sel = findItemByRef(ref);
    if (!sel) { mobileSelBarEl.classList.add("hidden"); return; }
    const meta = ref.kind === "part" ? (META_BY_TYPE[sel.type] || { label: sel.type, schema: [] }) : null;
    const title = ref.kind === "part" ? meta.label : ref.kind === "molecule" ? "结构式" : ref.kind === "tube" ? "导气管" : ref.kind === "callout" ? "引线标注" : "序号文字";
    const hasTilt = ref.kind === "part" && sel.params && ("tilt_deg" in sel.params);

    let extraBtns = "";
    if (hasTilt) {
      extraBtns += `<button class="msb-btn" id="msb-rot-l">↺15°</button><button class="msb-btn" id="msb-rot-r">↻15°</button>`;
    } else if (ref.kind === "molecule") {
      extraBtns += `<button class="msb-btn" id="msb-edit-mol">⬡编辑</button>`;
    }
    mobileSelBarEl.innerHTML = `
      <span class="msb-title">${esc(title)}</span>
      <button class="msb-btn primary" id="msb-insp">⚙参数</button>
      ${extraBtns}
      <button class="msb-btn" id="msb-dup">复制</button>
      <button class="msb-btn danger" id="msb-del">删除</button>
    `;
    document.getElementById("msb-insp").onclick = () => openMobileSheet("inspector");
    document.getElementById("msb-dup").onclick = duplicateSelection;
    document.getElementById("msb-del").onclick = deleteSelection;
    if (hasTilt) {
      const rotBy = (delta) => {
        sel.params.tilt_deg = Math.max(-180, Math.min(180, Number(sel.params.tilt_deg || 0) + delta));
        renderAll();
        renderInspector();
        pushHistory();
      };
      document.getElementById("msb-rot-l").onclick = () => rotBy(-15);
      document.getElementById("msb-rot-r").onclick = () => rotBy(15);
    } else if (ref.kind === "molecule") {
      document.getElementById("msb-edit-mol").onclick = () => openMoleculeForEdit(sel);
    }
  }

  // Left Palette & Presets
  function buildPalette(filter = "") {
    const q = filter.trim().toLowerCase();
    const theme = getTheme("exam-bw");
    paletteListEl.innerHTML = "";

    for (const cat of CATALOG) {
      const matched = cat.items.filter((it) => !q || it.label.toLowerCase().includes(q) || it.type.toLowerCase().includes(q));
      if (!matched.length) continue;

      const block = document.createElement("div");
      block.className = "category-block";
      block.innerHTML = `<div class="category-title">${esc(cat.category)}</div>`;
      const grid = document.createElement("div");
      grid.className = "palette-grid";

      for (const item of matched) {
        const card = document.createElement("div");
        card.className = "palette-card";
        card.draggable = !isMobile();
        card.title = isMobile() ? `点击添加「${item.label}」` : `拖拽或点击添加「${item.label}」`;

        const rendered = createApparatus(item.type, 0, 0, theme, item.defaults);
        const [xmin, ymin, xmax, ymax] = rendered.bbox;
        const pad = 6;
        const vw = Math.max(20, xmax - xmin + pad * 2);
        const vh = Math.max(20, ymax - ymin + pad * 2);
        let layersSvg = "";
        for (const lname of LAYER_ORDER) {
          if (rendered.layers[lname] && rendered.layers[lname].length) {
            layersSvg += rendered.layers[lname].join("");
          }
        }

        card.innerHTML = `
          <div class="palette-thumb">
            <svg viewBox="${fmt(xmin - pad)} ${fmt(ymin - pad)} ${fmt(vw)} ${fmt(vh)}">${layersSvg}</svg>
          </div>
          <div class="palette-name">${esc(item.label)}</div>
        `;

        card.addEventListener("dragstart", (e) => {
          e.dataTransfer.setData("text/chem-type", item.type);
          e.dataTransfer.setData("text/chem-params", JSON.stringify(item.defaults || {}));
          e.dataTransfer.effectAllowed = "copy";
        });
        card.addEventListener("click", () => {
          addPartAt(item.type, state.view.cx + (Math.random() - 0.5) * 24, state.view.cy + (Math.random() - 0.5) * 24, item.defaults);
          if (isMobile()) closeMobileSheets();
        });
        grid.appendChild(card);
      }

      block.appendChild(grid);
      paletteListEl.appendChild(block);
    }
  }

  function buildPresetList() {
    presetListEl.innerHTML = "";
    for (const pr of PRESETS) {
      const btn = document.createElement("button");
      btn.className = "preset-card";
      btn.innerHTML = `<strong>${esc(pr.name)}</strong><span>${esc(pr.desc)}</span>`;
      btn.addEventListener("click", () => {
        loadPreset(pr.id);
        if (isMobile()) closeMobileSheets();
      });
      presetListEl.appendChild(btn);
    }
  }

  function loadPreset(presetId, skipCenter = false) {
    const pr = PRESETS.find((p) => p.id === presetId);
    if (!pr) return;
    const theme = getTheme(state.themeName);
    const resolved = resolveSpecToSceneState(pr.buildSpec(), theme);
    state.parts = resolved.parts;
    state.molecules = [];
    state.tubes = resolved.tubes;
    state.callouts = resolved.callouts;
    state.labels = resolved.labels;
    clearSelection();
    if (!skipCenter) centerViewOnContent();
    renderAll();
    renderInspector();
    pushHistory();
    showToast(`已载入：${pr.name}`);
  }

  function addPartAt(type, x, y, presetParams = null) {
    const meta = META_BY_TYPE[type];
    const params = Object.assign(
      JSON.parse(JSON.stringify((meta && meta.defaults) || {})),
      presetParams ? JSON.parse(JSON.stringify(presetParams)) : {}
    );
    const part = { id: nextId(type), type, x, y, params, rendered: null };
    state.parts.push(part);
    setSingleSelection("part", part.id);
    setTool("select");
    renderAll();
    renderInspector();
    pushHistory();
  }

  function openMoleculeForNew() {
    if (!global.ChemMolEditor) return;
    global.ChemMolEditor.openEditor(null, (molData) => {
      const mol = {
        id: nextId("mol"),
        x: state.view.cx + 45,
        y: state.view.cy - 20,
        data: molData,
        rendered: null,
      };
      state.molecules.push(mol);
      setSingleSelection("molecule", mol.id);
      setTool("select");
      renderAll();
      renderInspector();
      pushHistory();
      showToast("已插入有机物结构式，可自由拖动调整位置");
    });
  }

  function openMoleculeForEdit(mol) {
    if (!global.ChemMolEditor || !mol) return;
    global.ChemMolEditor.openEditor(mol.data, (molData) => {
      mol.data = molData;
      renderAll();
      renderInspector();
      pushHistory();
    });
  }

  function buildChemKeypad(inputEl, onTextChange) {
    const box = document.createElement("div");
    box.className = "chem-keypad";
    box.innerHTML = `<div class="chem-keypad-title">快捷化学键盘（点选即可输入上下标与常用符号）</div>`;
    const grid = document.createElement("div");
    grid.className = "chem-keypad-grid";

    for (const k of CHEM_KEYPAD_KEYS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chem-key-btn";
      btn.textContent = k.label;
      btn.addEventListener("click", () => {
        if (k.replace !== undefined) {
          inputEl.value = k.replace;
        } else {
          const pos = inputEl.selectionStart ?? inputEl.value.length;
          const val = inputEl.value;
          inputEl.value = val.slice(0, pos) + k.insert + val.slice(inputEl.selectionEnd ?? pos);
          inputEl.focus();
          const nextPos = pos + k.insert.length;
          try { inputEl.setSelectionRange(nextPos, nextPos); } catch (_) {}
        }
        onTextChange(inputEl.value);
        pushHistory();
      });
      grid.appendChild(btn);
    }
    box.appendChild(grid);
    return box;
  }

  // Right Inspector
  function renderInspector() {
    if (state.multiSel.length > 1) {
      inspectorBadgeEl.textContent = `已选 ${state.multiSel.length} 项`;
      inspectorBodyEl.innerHTML = `
        <div class="prop-section">
          <h3>组合操作</h3>
          <p class="panel-hint">已选中 ${state.multiSel.length} 个元素，在画布上拖动其中任意一项即可整体平移整套装置。</p>
          <div class="prop-actions">
            <button id="btn-group-dup" class="small-btn">整体复制</button>
            <button id="btn-group-del" class="small-btn btn-delete">批量删除</button>
          </div>
          <button id="btn-group-clear-sel" class="small-btn" style="width:100%;margin-top:8px;">取消多选</button>
        </div>
      `;
      document.getElementById("btn-group-dup").onclick = duplicateSelection;
      document.getElementById("btn-group-del").onclick = deleteSelection;
      document.getElementById("btn-group-clear-sel").onclick = () => { clearSelection(); renderAll(); renderInspector(); };
      return;
    }

    const sel = getSelectedItem();
    if (!sel) {
      inspectorBadgeEl.textContent = "未选中";
      inspectorBodyEl.innerHTML = `
        <div class="empty-inspector">
          <p>点击画布上的仪器、导气管、结构式或引线标注进行精细调节。</p>
          <ul>
            <li><strong>整体移动装置</strong>：点「⬚ 框选」或「全选」，即可把整套铁架台+烧杯+漏斗一起拖动。</li>
            <li><strong>无公式编辑器打化学式</strong>：选中引线或文字后，用下方「快捷化学键盘」点选下标、电荷与反应符号。</li>
            <li><strong>有机物结构式</strong>：点击「⬡ 结构式」支持苯环手绘、按边并环、反应式（<code>+</code>/<code>→</code>/<code>⇌</code>）或文本速成。</li>
            <li><strong>A/B/C/D 四联图</strong>：点顶部「⊞ 四联图」可拼出标准选择题对比图。</li>
          </ul>
        </div>
      `;
      return;
    }

    const kind = state.multiSel[0].kind;
    if (kind === "part") {
      const meta = META_BY_TYPE[sel.type] || { label: sel.type, schema: [] };
      inspectorBadgeEl.textContent = meta.label;
      inspectorBodyEl.innerHTML = "";

      const posSec = document.createElement("div");
      posSec.className = "prop-section";
      posSec.innerHTML = `<h3>位置坐标</h3>`;
      posSec.appendChild(makeNumRow("X 坐标", sel.x, (v) => { sel.x = v; renderAll(); }, () => pushHistory()));
      posSec.appendChild(makeNumRow("Y 坐标", sel.y, (v) => { sel.y = v; renderAll(); }, () => pushHistory()));
      inspectorBodyEl.appendChild(posSec);

      if (meta.schema && meta.schema.length) {
        const pSec = document.createElement("div");
        pSec.className = "prop-section";
        pSec.innerHTML = `<h3>仪器参数</h3>`;
        for (const field of meta.schema) {
          const curVal = sel.params[field.key];
          if (field.type === "range") {
            pSec.appendChild(
              makeRangeRow(field.label, Number(curVal), field.min, field.max, field.step, (v) => {
                sel.params[field.key] = v;
                renderAll();
              }, () => pushHistory())
            );
          } else if (field.type === "boolean") {
            pSec.appendChild(
              makeBoolRow(field.label, Boolean(curVal), (v) => {
                sel.params[field.key] = v;
                renderAll();
                pushHistory();
              })
            );
          } else if (field.type === "select") {
            pSec.appendChild(
              makeSelectRow(field.label, String(curVal), field.options, (v) => {
                sel.params[field.key] = v;
                if (field.key === "preset" && global.ChemStructure) {
                  if (sel.type === "atom_shell" && global.ChemStructure.ATOM_SHELL_PRESETS[v]) {
                    sel.params.nucleus = global.ChemStructure.ATOM_SHELL_PRESETS[v].nucleus;
                    sel.params.shells = global.ChemStructure.ATOM_SHELL_PRESETS[v].shells;
                    renderInspector();
                  } else if (sel.type === "orbital_box" && global.ChemStructure.ORBITAL_BOX_PRESETS[v]) {
                    sel.params.notation = global.ChemStructure.ORBITAL_BOX_PRESETS[v];
                    renderInspector();
                  }
                }
                renderAll();
                pushHistory();
              })
            );
          } else if (field.type === "text") {
            const { row } = makeTextRowWithInput(
              field.label,
              String(curVal ?? ""),
              (v) => {
                sel.params[field.key] = v;
                if ((sel.type === "atom_shell" && (field.key === "nucleus" || field.key === "shells")) ||
                    (sel.type === "orbital_box" && field.key === "notation")) {
                  sel.params.preset = "custom";
                }
                renderAll();
              },
              () => pushHistory()
            );
            pSec.appendChild(row);
          }
        }
        inspectorBodyEl.appendChild(pSec);
      }

      if (sel.type === "retort_stand") {
        const aSec = document.createElement("div");
        aSec.className = "prop-section";
        aSec.innerHTML = `<h3>铁圈 / 铁夹组件</h3>`;
        const atts = sel.params.attachments || [];
        atts.forEach((att, idx) => {
          const card = document.createElement("div");
          card.className = "attach-card";
          const head = document.createElement("div");
          head.className = "attach-head";
          head.innerHTML = `<span>夹具 #${idx + 1}</span>`;
          const delBtn = document.createElement("button");
          delBtn.className = "small-btn";
          delBtn.textContent = "移除";
          delBtn.addEventListener("click", () => {
            atts.splice(idx, 1);
            renderAll();
            renderInspector();
            pushHistory();
          });
          head.appendChild(delBtn);
          card.appendChild(head);

          card.appendChild(makeSelectRow("类型", att.type || "ring", [["ring", "铁圈"], ["clamp", "铁夹"]], (v) => {
            att.type = v;
            renderAll();
            renderInspector();
            pushHistory();
          }));
          card.appendChild(makeRangeRow("垂直位置", Number(att.y ?? -145), -300, -25, 2, (v) => { att.y = v; renderAll(); }, () => pushHistory()));
          card.appendChild(makeRangeRow("伸出长度", Number(att.reach ?? 96), 36, 160, 2, (v) => { att.reach = v; renderAll(); }, () => pushHistory()));
          if ((att.type || "ring") === "ring") {
            card.appendChild(makeRangeRow("铁圈宽", Number(att.ring_width ?? 52), 28, 90, 2, (v) => { att.ring_width = v; renderAll(); }, () => pushHistory()));
          }
          aSec.appendChild(card);
        });
        const addBtn = document.createElement("button");
        addBtn.className = "small-btn";
        addBtn.style.width = "100%";
        addBtn.textContent = "+ 添加铁夹 / 铁圈";
        addBtn.addEventListener("click", () => {
          if (!sel.params.attachments) sel.params.attachments = [];
          sel.params.attachments.push({ type: "clamp", y: -180, reach: 90, jaw_radius: 8 });
          renderAll();
          renderInspector();
          pushHistory();
        });
        aSec.appendChild(addBtn);
        inspectorBodyEl.appendChild(aSec);
      }

      inspectorBodyEl.appendChild(makeCommonActions());
    } else if (kind === "molecule") {
      inspectorBadgeEl.textContent = "有机物结构式";
      inspectorBodyEl.innerHTML = "";
      const sec = document.createElement("div");
      sec.className = "prop-section";
      sec.innerHTML = `<h3>结构式参数</h3>`;
      sec.appendChild(makeSelectRow("显示风格", sel.data.style || "condensed", [["condensed", "结构简式 (显式CH₃)"], ["skeletal", "键线式 (隐藏碳氢)"]], (v) => {
        sel.data.style = v;
        renderAll();
        pushHistory();
      }));
      sec.appendChild(makeSelectRow("苯环样式", sel.data.ringStyle || "circle", [["circle", "内圆圈"], ["kekule", "交替双键"]], (v) => {
        sel.data.ringStyle = v;
        renderAll();
        pushHistory();
      }));
      sec.appendChild(makeRangeRow("缩放比例", Number(sel.data.scale ?? 1.0), 0.6, 1.8, 0.05, (v) => {
        sel.data.scale = v;
        renderAll();
      }, () => pushHistory()));
      const editBtn = document.createElement("button");
      editBtn.className = "action-btn primary";
      editBtn.style.width = "100%";
      editBtn.style.marginTop = "6px";
      editBtn.textContent = "⬡ 在结构式画板中编辑";
      editBtn.addEventListener("click", () => {
        if (isMobile()) closeMobileSheets();
        openMoleculeForEdit(sel);
      });
      sec.appendChild(editBtn);
      inspectorBodyEl.appendChild(sec);
      inspectorBodyEl.appendChild(makeCommonActions());
    } else if (kind === "tube") {
      inspectorBadgeEl.textContent = "导气管";
      inspectorBodyEl.innerHTML = "";
      const sec = document.createElement("div");
      sec.className = "prop-section";
      sec.innerHTML = `<h3>导气管样式</h3>`;
      sec.appendChild(makeRangeRow("拐角圆角", Number(sel.corner_radius ?? 9), 0, 24, 1, (v) => { sel.corner_radius = v; renderAll(); }, () => pushHistory()));
      sec.appendChild(makeRangeRow("管外径", Number(sel.outer_width ?? 5.4), 2.0, 8, 0.2, (v) => {
        sel.outer_width = v;
        sel.inner_width = v <= 2.4 ? 0 : Math.max(1.8, v - 2.4);
        renderAll();
      }, () => pushHistory()));
      const firstRubber = (sel.rubber_joint_at || []).includes(0);
      sec.appendChild(makeBoolRow("首段橡胶接头", firstRubber, (v) => {
        sel.rubber_joint_at = v ? [0] : [];
        renderAll();
        pushHistory();
      }));
      const addPtBtn = document.createElement("button");
      addPtBtn.className = "small-btn";
      addPtBtn.style.width = "100%";
      addPtBtn.textContent = "+ 在末端延长一节";
      addPtBtn.addEventListener("click", () => {
        const last = sel.points[sel.points.length - 1];
        sel.points.push([last[0] + 40, last[1]]);
        renderAll();
        pushHistory();
      });
      sec.appendChild(addPtBtn);
      inspectorBodyEl.appendChild(sec);
      inspectorBodyEl.appendChild(makeCommonActions());
    } else if (kind === "callout") {
      inspectorBadgeEl.textContent = "引线标注";
      inspectorBodyEl.innerHTML = "";
      const sec = document.createElement("div");
      sec.className = "prop-section";
      sec.innerHTML = `<h3>标注内容</h3>`;
      const { row, input } = makeTextRowWithInput("化学式/文字", sel.text, (v) => { sel.text = v; renderAll(); }, () => pushHistory());
      sec.appendChild(row);
      sec.appendChild(buildChemKeypad(input, (v) => { sel.text = v; renderAll(); }));
      sec.appendChild(makeRangeRow("字号", Number(sel.font_size || 16), 11, 26, 0.5, (v) => { sel.font_size = v; renderAll(); }, () => pushHistory()));
      sec.appendChild(makeBoolRow("起点圆点", Boolean(sel.dot), (v) => { sel.dot = v; renderAll(); pushHistory(); }));
      const molJumpBtn = document.createElement("button");
      molJumpBtn.className = "small-btn";
      molJumpBtn.style.width = "100%";
      molJumpBtn.textContent = "⬡ 改为插入有机物结构式";
      molJumpBtn.addEventListener("click", () => {
        if (isMobile()) closeMobileSheets();
        openMoleculeForNew();
      });
      sec.appendChild(molJumpBtn);
      inspectorBodyEl.appendChild(sec);
      inspectorBodyEl.appendChild(makeCommonActions());
    } else if (kind === "label") {
      inspectorBadgeEl.textContent = "序号 / 文字";
      inspectorBodyEl.innerHTML = "";
      const sec = document.createElement("div");
      sec.className = "prop-section";
      sec.innerHTML = `<h3>文字内容</h3>`;
      const { row, input } = makeTextRowWithInput("内容", sel.text, (v) => { sel.text = v; renderAll(); }, () => pushHistory());
      sec.appendChild(row);
      sec.appendChild(buildChemKeypad(input, (v) => { sel.text = v; renderAll(); }));
      sec.appendChild(makeRangeRow("字号", Number(sel.font_size || 15), 11, 26, 0.5, (v) => { sel.font_size = v; renderAll(); }, () => pushHistory()));
      inspectorBodyEl.appendChild(sec);
      inspectorBodyEl.appendChild(makeCommonActions());
    }
  }

  function makeRangeRow(label, val, min, max, step, onInput, onCommit) {
    const row = document.createElement("div");
    row.className = "prop-row";
    const spanVal = document.createElement("span");
    spanVal.className = "prop-val";
    spanVal.textContent = Number(val).toFixed(step < 1 ? 2 : 0).replace(/\.00$/, "");
    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = min; inp.max = max; inp.step = step; inp.value = val;
    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      spanVal.textContent = v.toFixed(step < 1 ? 2 : 0).replace(/\.00$/, "");
      onInput(v);
    });
    inp.addEventListener("change", () => onCommit && onCommit());
    row.innerHTML = `<label>${esc(label)}</label>`;
    row.appendChild(inp);
    row.appendChild(spanVal);
    return row;
  }

  function makeNumRow(label, val, onInput, onCommit) {
    const row = document.createElement("div");
    row.className = "prop-row";
    const inp = document.createElement("input");
    inp.type = "number";
    inp.step = "1";
    inp.value = Math.round(val);
    inp.addEventListener("input", () => onInput(Number(inp.value) || 0));
    inp.addEventListener("change", () => onCommit && onCommit());
    row.innerHTML = `<label>${esc(label)}</label>`;
    row.appendChild(inp);
    return row;
  }

  function makeTextRowWithInput(label, val, onInput, onCommit) {
    const row = document.createElement("div");
    row.className = "prop-row";
    const inp = document.createElement("input");
    inp.type = "text";
    inp.value = val || "";
    inp.addEventListener("input", () => onInput(inp.value));
    inp.addEventListener("change", () => onCommit && onCommit());
    row.innerHTML = `<label>${esc(label)}</label>`;
    row.appendChild(inp);
    return { row, input: inp };
  }

  function makeBoolRow(label, val, onChange) {
    const row = document.createElement("div");
    row.className = "prop-row";
    const inp = document.createElement("input");
    inp.type = "checkbox";
    inp.checked = Boolean(val);
    inp.addEventListener("change", () => onChange(inp.checked));
    row.innerHTML = `<label>${esc(label)}</label>`;
    row.appendChild(inp);
    return row;
  }

  function makeSelectRow(label, val, options, onChange) {
    const row = document.createElement("div");
    row.className = "prop-row";
    const sel = document.createElement("select");
    for (const [ov, olabel] of options) {
      const opt = document.createElement("option");
      opt.value = ov; opt.textContent = olabel;
      if (ov === val) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => onChange(sel.value));
    row.innerHTML = `<label>${esc(label)}</label>`;
    row.appendChild(sel);
    return row;
  }

  function makeCommonActions() {
    const wrap = document.createElement("div");
    wrap.className = "prop-actions";
    const dupBtn = document.createElement("button");
    dupBtn.className = "small-btn";
    dupBtn.textContent = "复制一份";
    dupBtn.addEventListener("click", duplicateSelection);

    const delBtn = document.createElement("button");
    delBtn.className = "small-btn btn-delete";
    delBtn.textContent = "删除选中";
    delBtn.addEventListener("click", () => {
      deleteSelection();
      if (isMobile()) closeMobileSheets();
    });

    wrap.appendChild(dupBtn);
    wrap.appendChild(delBtn);
    return wrap;
  }

  function duplicateSelection() {
    if (!state.multiSel.length) return;
    const newSel = [];
    for (const ref of state.multiSel) {
      const sel = findItemByRef(ref);
      if (!sel) continue;
      if (ref.kind === "part") {
        const copy = { id: nextId(sel.type), type: sel.type, x: sel.x + 24, y: sel.y + 24, params: JSON.parse(JSON.stringify(sel.params)), rendered: null };
        state.parts.push(copy);
        newSel.push({ kind: "part", id: copy.id });
      } else if (ref.kind === "molecule") {
        const copy = { id: nextId("mol"), x: sel.x + 24, y: sel.y + 24, data: JSON.parse(JSON.stringify(sel.data)), rendered: null };
        state.molecules.push(copy);
        newSel.push({ kind: "molecule", id: copy.id });
      } else if (ref.kind === "tube") {
        const copy = { ...JSON.parse(JSON.stringify(sel)), id: nextId("tube"), points: sel.points.map(([x, y]) => [x + 24, y + 24]) };
        state.tubes.push(copy);
        newSel.push({ kind: "tube", id: copy.id });
      } else if (ref.kind === "callout") {
        const copy = { id: nextId("callout"), start: [sel.start[0] + 24, sel.start[1] + 24], end: [sel.end[0] + 24, sel.end[1] + 24], text: sel.text, dot: sel.dot, font_size: sel.font_size };
        state.callouts.push(copy);
        newSel.push({ kind: "callout", id: copy.id });
      } else if (ref.kind === "label") {
        const copy = { id: nextId("label"), pos: [sel.pos[0] + 24, sel.pos[1] + 24], text: sel.text, anchor: sel.anchor, font_size: sel.font_size };
        state.labels.push(copy);
        newSel.push({ kind: "label", id: copy.id });
      }
    }
    state.multiSel = newSel;
    state.selection = newSel.length === 1 ? newSel[0] : null;
    renderAll();
    renderInspector();
    pushHistory();
  }

  function deleteSelection() {
    if (!state.multiSel.length) return;
    const delSet = new Set(state.multiSel.map((s) => `${s.kind}:${s.id}`));
    state.parts = state.parts.filter((p) => !delSet.has(`part:${p.id}`));
    state.molecules = state.molecules.filter((m) => !delSet.has(`molecule:${m.id}`));
    state.tubes = state.tubes.filter((t) => !delSet.has(`tube:${t.id}`));
    state.callouts = state.callouts.filter((c) => !delSet.has(`callout:${c.id}`));
    state.labels = state.labels.filter((l) => !delSet.has(`label:${l.id}`));
    clearSelection();
    renderAll();
    renderInspector();
    pushHistory();
  }

  function setTool(toolName) {
    state.tool = toolName;
    state.drawingTube = null;
    state.drawingCallout = null;
    state.marqueeBox = null;
    state.snapHint = null;
    document.querySelectorAll(".tool-btn[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === toolName));

    if (toolName === "marquee") {
      modeBannerEl.innerHTML = `<span>框选模式：在画布上拖出虚线框选中多个仪器整体移动</span><button id="btn-cancel-mode">退出</button>`;
      modeBannerEl.classList.remove("hidden");
      document.getElementById("btn-cancel-mode").onclick = () => setTool("select");
      svgEl.style.cursor = "crosshair";
    } else if (toolName === "tube") {
      modeBannerEl.innerHTML = `<span>画导气管(${isMobile() ? "点按" : "点击"}加拐点)</span><button id="btn-undo-tube-pt">退一点</button><button id="btn-finish-tube" class="mb-primary">✓ 完成</button><button id="btn-cancel-mode">取消</button>`;
      modeBannerEl.classList.remove("hidden");
      document.getElementById("btn-undo-tube-pt").onclick = () => {
        if (state.drawingTube && state.drawingTube.points.length > 0) {
          state.drawingTube.points.pop();
          renderAll();
        }
      };
      document.getElementById("btn-finish-tube").onclick = finishTube;
      document.getElementById("btn-cancel-mode").onclick = () => setTool("select");
      svgEl.style.cursor = "crosshair";
    } else if (toolName === "callout") {
      modeBannerEl.innerHTML = `<span>引线标注：点按拖出引线</span><button id="btn-cancel-mode">取消</button>`;
      modeBannerEl.classList.remove("hidden");
      document.getElementById("btn-cancel-mode").onclick = () => setTool("select");
      svgEl.style.cursor = "crosshair";
    } else if (toolName === "label") {
      modeBannerEl.innerHTML = `<span>文字/序号：点击画布放置标注</span><button id="btn-cancel-mode">取消</button>`;
      modeBannerEl.classList.remove("hidden");
      document.getElementById("btn-cancel-mode").onclick = () => setTool("select");
      svgEl.style.cursor = "text";
    } else {
      modeBannerEl.classList.add("hidden");
      svgEl.style.cursor = "default";
    }
    renderAll();
  }

  function finishTube() {
    if (state.drawingTube && state.drawingTube.points.length >= 2) {
      const tube = {
        id: nextId("tube"),
        points: state.drawingTube.points,
        corner_radius: 9,
        outer_width: 5.4,
        inner_width: 3.0,
        rubber_joint_at: [],
      };
      state.tubes.push(tube);
      setSingleSelection("tube", tube.id);
      pushHistory();
      renderInspector();
    }
    setTool("select");
  }

  function snapshotGroupOrigins() {
    const origins = [];
    for (const ref of state.multiSel) {
      const item = findItemByRef(ref);
      if (!item) continue;
      if (ref.kind === "part" || ref.kind === "molecule") {
        origins.push({ ref, origX: item.x, origY: item.y });
      } else if (ref.kind === "tube") {
        origins.push({ ref, origPts: item.points.map((p) => [...p]) });
      } else if (ref.kind === "callout") {
        origins.push({ ref, origStart: [...item.start], origEnd: [...item.end] });
      } else if (ref.kind === "label") {
        origins.push({ ref, origPos: [...item.pos] });
      }
    }
    return origins;
  }

  // Multi-touch & pointer canvas interactions
  svgEl.addEventListener("pointerdown", (e) => {
    state.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (state.pointers.size === 2) {
      const pts = Array.from(state.pointers.values());
      const dist = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const mid = [(pts[0][0] + pts[1][0]) * 0.5, (pts[0][1] + pts[1][1]) * 0.5];
      // Cancel any pending single-finger drag before transitioning to pinch
      for (const pid of state.pointers.keys()) {
        try { if (svgEl.hasPointerCapture(pid)) svgEl.releasePointerCapture(pid); } catch (_) {}
      }
      state.drag = null;
      state.snapHint = null;
      state.drawingCallout = null;
      state.marqueeBox = null;
      state.pinchJustEnded = false;
      state.pinch = { startDist: Math.max(12, dist), startZoom: state.view.zoom, lastMid: mid, rect: viewportEl.getBoundingClientRect() };
      renderAll();
      return;
    }
    if (state.pointers.size > 2 || state.pinchJustEnded) return;

    const pt = clientToSvg(e.clientX, e.clientY);

    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      state.drag = { kind: "pan", hasMoved: false, startClient: [e.clientX, e.clientY], startView: { cx: state.view.cx, cy: state.view.cy } };
      svgEl.setPointerCapture(e.pointerId);
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;

    if (state.tool === "tube") {
      const snapRadius = (e.pointerType === "touch" ? 20 : 14) / Math.max(0.5, state.view.zoom);
      const snap = state.snap ? findNearestAnchor(pt, null, snapRadius) : null;
      const usePt = snap ? snap.pt : pt;
      if (!state.drawingTube) {
        state.drawingTube = { points: [usePt], hover: usePt };
      } else {
        const last = state.drawingTube.points[state.drawingTube.points.length - 1];
        if (Math.hypot(usePt[0] - last[0], usePt[1] - last[1]) > 3) {
          state.drawingTube.points.push(usePt);
        }
      }
      renderAll();
      return;
    }

    if (state.tool === "callout") {
      state.drawingCallout = { start: pt, end: [pt[0] + 42, pt[1]] };
      svgEl.setPointerCapture(e.pointerId);
      renderAll();
      return;
    }

    if (state.tool === "label") {
      const text = CIRCLED_NUMS[state.labelCounter % CIRCLED_NUMS.length];
      state.labelCounter += 1;
      const lb = { id: nextId("label"), pos: pt, text, anchor: "middle", font_size: 15 };
      state.labels.push(lb);
      setSingleSelection("label", lb.id);
      setTool("select");
      renderAll();
      renderInspector();
      pushHistory();
      return;
    }

    if (state.tool === "marquee") {
      state.drag = { kind: "marquee", hasMoved: true, startClient: [e.clientX, e.clientY], startPt: pt };
      state.marqueeBox = [pt[0], pt[1], pt[0], pt[1]];
      svgEl.setPointerCapture(e.pointerId);
      renderAll();
      return;
    }

    const target = e.target;
    const isTouch = e.pointerType === "touch";
    const handleType = target.getAttribute("data-handle");
    if (handleType && state.multiSel.length === 1) {
      const sel = getSelectedItem();
      if (handleType === "stand_attach" && sel) {
        state.drag = { kind: "stand_attach", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id: sel.id, idx: Number(target.getAttribute("data-idx")) };
        svgEl.setPointerCapture(e.pointerId);
        return;
      }
      if (handleType === "tube_pt" && sel) {
        state.drag = { kind: "tube_pt", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id: sel.id, idx: Number(target.getAttribute("data-idx")) };
        svgEl.setPointerCapture(e.pointerId);
        return;
      }
      if ((handleType === "callout_start" || handleType === "callout_end") && sel) {
        state.drag = { kind: handleType, hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id: sel.id };
        svgEl.setPointerCapture(e.pointerId);
        return;
      }
    }

    const kind = target.getAttribute("data-kind");
    const id = target.getAttribute("data-id");
    if (kind && id) {
      if (e.shiftKey) {
        toggleMultiSelection(kind, id);
        renderAll();
        renderInspector();
        return;
      }
      if (!isSelected(kind, id)) {
        setSingleSelection(kind, id);
      }

      if (state.multiSel.length > 1) {
        state.drag = { kind: "group", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], startPt: pt, origins: snapshotGroupOrigins() };
      } else {
        const sel = getSelectedItem();
        if (kind === "part") state.drag = { kind: "part", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id, startPt: pt, origX: sel.x, origY: sel.y };
        else if (kind === "molecule") state.drag = { kind: "molecule", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id, startPt: pt, origX: sel.x, origY: sel.y };
        else if (kind === "tube") state.drag = { kind: "tube", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id, startPt: pt, origPts: sel.points.map((p) => [...p]) };
        else if (kind === "callout") state.drag = { kind: "callout", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id, startPt: pt, origStart: [...sel.start], origEnd: [...sel.end] };
        else if (kind === "label") state.drag = { kind: "label", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], id, startPt: pt, origPos: [...sel.pos] };
      }
      svgEl.setPointerCapture(e.pointerId);
      renderAll();
      renderInspector();
    } else if (e.shiftKey) {
      state.drag = { kind: "marquee", hasMoved: true, startClient: [e.clientX, e.clientY], startPt: pt };
      state.marqueeBox = [pt[0], pt[1], pt[0], pt[1]];
      svgEl.setPointerCapture(e.pointerId);
      renderAll();
    } else {
      clearSelection();
      state.drag = { kind: "pan", hasMoved: false, isTouch, startClient: [e.clientX, e.clientY], startView: { cx: state.view.cx, cy: state.view.cy } };
      svgEl.setPointerCapture(e.pointerId);
      renderAll();
      renderInspector();
    }
  });

  svgEl.addEventListener("pointermove", (e) => {
    if (state.pointers.has(e.pointerId)) {
      state.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    }
    if (state.pointers.size === 2 && state.pinch) {
      const pts = Array.from(state.pointers.values());
      const dist = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const mid = [(pts[0][0] + pts[1][0]) * 0.5, (pts[0][1] + pts[1][1]) * 0.5];
      const oldZoom = state.view.zoom;
      const newZoom = Math.max(0.35, Math.min(3.2, state.pinch.startZoom * (Math.max(12, dist) / state.pinch.startDist)));
      const rect = state.pinch.rect || viewportEl.getBoundingClientRect();
      // Zoom & pan anchored accurately at two-finger midpoint
      const prevOffX = (state.pinch.lastMid[0] - (rect.left + rect.width * 0.5)) / oldZoom;
      const prevOffY = (state.pinch.lastMid[1] - (rect.top + rect.height * 0.5)) / oldZoom;
      const worldX = state.view.cx + prevOffX;
      const worldY = state.view.cy + prevOffY;
      state.view.zoom = newZoom;
      state.view.cx = worldX - (mid[0] - (rect.left + rect.width * 0.5)) / newZoom;
      state.view.cy = worldY - (mid[1] - (rect.top + rect.height * 0.5)) / newZoom;
      state.pinch.lastMid = mid;
      renderAll();
      return;
    }
    if (state.pinchJustEnded || state.pointers.size > 2) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    statusCoordsEl.textContent = `X: ${Math.round(pt[0])}, Y: ${Math.round(pt[1])}`;

    if (state.tool === "tube" && state.drawingTube) {
      const snapRadius = (e.pointerType === "touch" ? 20 : 14) / Math.max(0.5, state.view.zoom);
      const snap = state.snap ? findNearestAnchor(pt, null, snapRadius) : null;
      state.drawingTube.hover = snap ? snap.pt : pt;
      state.snapHint = snap ? { from: pt, to: snap.pt, text: snap.anchorName } : null;
      renderAll();
      return;
    }

    if (state.tool === "callout" && state.drawingCallout) {
      state.drawingCallout.end = pt;
      renderAll();
      return;
    }

    if (!state.drag) return;
    const d = state.drag;

    // Anti-jitter threshold so finger taps don't nudge parts
    if (!d.hasMoved && d.startClient) {
      const threshold = d.isTouch ? 6 : 2;
      if (Math.hypot(e.clientX - d.startClient[0], e.clientY - d.startClient[1]) < threshold) {
        return;
      }
      d.hasMoved = true;
    }

    if (d.kind === "pan") {
      const dx = (e.clientX - d.startClient[0]) / state.view.zoom;
      const dy = (e.clientY - d.startClient[1]) / state.view.zoom;
      state.view.cx = d.startView.cx - dx;
      state.view.cy = d.startView.cy - dy;
      renderAll();
      return;
    }

    if (d.kind === "marquee") {
      state.marqueeBox = [
        Math.min(d.startPt[0], pt[0]),
        Math.min(d.startPt[1], pt[1]),
        Math.max(d.startPt[0], pt[0]),
        Math.max(d.startPt[1], pt[1]),
      ];
      renderAll();
      return;
    }

    if (d.kind === "group") {
      const dx = pt[0] - d.startPt[0];
      const dy = pt[1] - d.startPt[1];
      for (const entry of d.origins) {
        const item = findItemByRef(entry.ref);
        if (!item) continue;
        if (entry.ref.kind === "part" || entry.ref.kind === "molecule") {
          item.x = entry.origX + dx;
          item.y = entry.origY + dy;
        } else if (entry.ref.kind === "tube") {
          item.points = entry.origPts.map(([ox, oy]) => [ox + dx, oy + dy]);
        } else if (entry.ref.kind === "callout") {
          item.start = [entry.origStart[0] + dx, entry.origStart[1] + dy];
          item.end = [entry.origEnd[0] + dx, entry.origEnd[1] + dy];
        } else if (entry.ref.kind === "label") {
          item.pos = [entry.origPos[0] + dx, entry.origPos[1] + dy];
        }
      }
      renderAll();
      return;
    }

    const sel = getSelectedItem();
    if (!sel) return;

    if (d.kind === "part") {
      let nx = d.origX + (pt[0] - d.startPt[0]);
      let ny = d.origY + (pt[1] - d.startPt[1]);
      state.snapHint = null;
      if (state.snap) {
        const theme = getTheme(state.themeName);
        const probe = createApparatus(sel.type, nx, ny, theme, sel.params);
        let best = null;
        for (const [myName, myPt] of Object.entries(probe.anchors)) {
          const hit = findNearestAnchor(myPt, sel.id, 11);
          if (hit && (!best || hit.dist < best.dist)) best = { myName, myPt, hit, dist: hit.dist };
        }
        if (best) {
          nx += best.hit.pt[0] - best.myPt[0];
          ny += best.hit.pt[1] - best.myPt[1];
          state.snapHint = { from: best.myPt, to: best.hit.pt, text: `${best.myName} ⇄ ${best.hit.anchorName}` };
        }
      }
      sel.x = nx; sel.y = ny;
      renderAll();
    } else if (d.kind === "molecule") {
      sel.x = d.origX + (pt[0] - d.startPt[0]);
      sel.y = d.origY + (pt[1] - d.startPt[1]);
      renderAll();
    } else if (d.kind === "stand_attach") {
      const att = sel.params.attachments && sel.params.attachments[d.idx];
      if (att) {
        const rodSide = sel.params.rod_side || "left";
        const bw = Number(sel.params.base_width ?? 176);
        const rodX = sel.x + (rodSide === "left" ? -bw / 2 + 26 : bw / 2 - 26);
        const dir = rodSide === "left" ? 1 : -1;
        att.y = Math.max(-Number(sel.params.rod_height ?? 246) + 12, Math.min(-20, pt[1] - sel.y));
        att.reach = Math.max(30, Math.min(180, (pt[0] - rodX) * dir));
        renderAll();
      }
    } else if (d.kind === "tube") {
      const dx = pt[0] - d.startPt[0], dy = pt[1] - d.startPt[1];
      sel.points = d.origPts.map(([ox, oy]) => [ox + dx, oy + dy]);
      renderAll();
    } else if (d.kind === "tube_pt") {
      const snap = state.snap ? findNearestAnchor(pt, null, 12) : null;
      sel.points[d.idx] = snap ? snap.pt : pt;
      state.snapHint = snap ? { from: pt, to: snap.pt, text: snap.anchorName } : null;
      renderAll();
    } else if (d.kind === "callout") {
      const dx = pt[0] - d.startPt[0], dy = pt[1] - d.startPt[1];
      sel.start = [d.origStart[0] + dx, d.origStart[1] + dy];
      sel.end = [d.origEnd[0] + dx, d.origEnd[1] + dy];
      renderAll();
    } else if (d.kind === "callout_start") {
      sel.start = pt;
      renderAll();
    } else if (d.kind === "callout_end") {
      sel.end = pt;
      renderAll();
    } else if (d.kind === "label") {
      sel.pos = [d.origPos[0] + (pt[0] - d.startPt[0]), d.origPos[1] + (pt[1] - d.startPt[1])];
      renderAll();
    }
  });

  function clearPointer(e) {
    const hadPinch = Boolean(state.pinch);
    state.pointers.delete(e.pointerId);
    if (state.pointers.size < 2) {
      state.pinch = null;
      if (hadPinch && state.pointers.size > 0) state.pinchJustEnded = true;
    }
    if (state.pointers.size === 0) state.pinchJustEnded = false;
  }

  function boxesIntersect(a, b) {
    return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  }

  svgEl.addEventListener("pointercancel", (e) => {
    clearPointer(e);
    state.drag = null;
    state.snapHint = null;
    renderAll();
  });
  svgEl.addEventListener("pointerup", (e) => {
    clearPointer(e);
    if (state.tool === "callout" && state.drawingCallout) {
      const { start, end } = state.drawingCallout;
      const finalEnd = Math.hypot(end[0] - start[0], end[1] - start[1]) < 12 ? [start[0] + 42, start[1]] : end;
      const co = { id: nextId("callout"), start, end: finalEnd, text: "CCl_4", dot: false, font_size: 16 };
      state.callouts.push(co);
      setSingleSelection("callout", co.id);
      setTool("select");
      renderAll();
      renderInspector();
      pushHistory();
      return;
    }

    if (state.drag) {
      const movedKind = state.drag.kind;
      const didMove = Boolean(state.drag.hasMoved);
      state.drag = null;
      state.snapHint = null;

      if (movedKind === "marquee" && state.marqueeBox) {
        const mb = state.marqueeBox;
        state.marqueeBox = null;
        const picked = [];
        for (const p of state.parts) if (p.rendered && boxesIntersect(mb, p.rendered.bbox)) picked.push({ kind: "part", id: p.id });
        for (const m of state.molecules) if (m.rendered && boxesIntersect(mb, m.rendered.bbox)) picked.push({ kind: "molecule", id: m.id });
        for (const t of state.tubes) if (t.rendered && boxesIntersect(mb, t.rendered.bbox)) picked.push({ kind: "tube", id: t.id });
        for (const c of state.callouts) if (c.rendered && boxesIntersect(mb, c.rendered.bbox)) picked.push({ kind: "callout", id: c.id });
        for (const l of state.labels) if (l.rendered && boxesIntersect(mb, l.rendered.bbox)) picked.push({ kind: "label", id: l.id });
        state.multiSel = picked;
        state.selection = picked.length === 1 ? picked[0] : null;
        setTool("select");
        renderAll();
        renderInspector();
        return;
      }

      if (movedKind !== "pan" && didMove) {
        renderAll();
        renderInspector();
        pushHistory();
      } else {
        renderAll();
      }
    }
  });

  svgEl.addEventListener("dblclick", () => {
    if (state.tool === "tube") {
      finishTube();
      return;
    }
    if (state.multiSel.length === 1 && state.multiSel[0].kind === "molecule") {
      openMoleculeForEdit(getSelectedItem());
    }
  });

  svgEl.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    state.view.zoom = Math.max(0.35, Math.min(3.2, state.view.zoom * factor));
    renderAll();
  }, { passive: false });

  // Palette drag & drop
  viewportEl.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("text/chem-type")) {
      e.preventDefault();
      viewportEl.classList.add("drag-over");
    }
  });
  viewportEl.addEventListener("dragleave", () => viewportEl.classList.remove("drag-over"));
  viewportEl.addEventListener("drop", (e) => {
    e.preventDefault();
    viewportEl.classList.remove("drag-over");
    const type = e.dataTransfer.getData("text/chem-type");
    const rawParams = e.dataTransfer.getData("text/chem-params");
    let presetParams = null;
    try { if (rawParams) presetParams = JSON.parse(rawParams); } catch (_) {}
    if (type) {
      const pt = clientToSvg(e.clientX, e.clientY);
      addPartAt(type, pt[0], pt[1], presetParams);
    }
  });

  // Mobile Bottom Bar & Sheets wiring
  document.querySelectorAll(".mb-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.mb;
      if (action === "apparatus" || action === "presets" || action === "inspector") {
        openMobileSheet(action);
      } else if (action === "molecule") {
        closeMobileSheets();
        openMoleculeForNew();
      } else if (action === "export") {
        closeMobileSheets();
        exportPngWithPreview(true, state.quadMode);
      }
    });
  });

  sheetBackdropEl.addEventListener("click", closeMobileSheets);
  document.getElementById("btn-close-left-sheet").addEventListener("click", closeMobileSheets);
  document.getElementById("btn-close-right-sheet").addEventListener("click", closeMobileSheets);

  // Quad Mode wiring
  document.getElementById("btn-quad-mode").addEventListener("click", toggleQuadMode);
  document.querySelectorAll(".quad-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchQuadPanel(btn.dataset.panel));
  });
  document.getElementById("quad-layout").addEventListener("change", (e) => {
    state.quadLayout = e.target.value;
    pushHistory();
  });
  document.getElementById("btn-quad-export-svg").addEventListener("click", () => {
    state.quadPanels[state.quadPanel] = clonePanelData();
    const { svgText } = buildQuadExportSvg(state.quadPanels, state.themeName, state.background, state.quadLayout);
    downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), "chemistry-quad.svg");
    showToast("已导出 A/B/C/D 四联图矢量 SVG");
  });
  document.getElementById("btn-quad-export-png").addEventListener("click", () => exportPngWithPreview(isMobile(), true));

  // Toolbar & Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchLeftTab(btn.dataset.tab));
  });
  document.getElementById("apparatus-search").addEventListener("input", (e) => buildPalette(e.target.value));
  document.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => btn.addEventListener("click", () => setTool(btn.dataset.tool)));
  document.getElementById("btn-open-mol").addEventListener("click", openMoleculeForNew);
  document.getElementById("btn-select-all").addEventListener("click", selectAll);

  document.getElementById("btn-undo").addEventListener("click", undo);
  document.getElementById("btn-redo").addEventListener("click", redo);
  document.getElementById("btn-snap").addEventListener("click", (e) => {
    state.snap = !state.snap;
    e.currentTarget.classList.toggle("active", state.snap);
  });
  document.getElementById("btn-grid").addEventListener("click", (e) => {
    state.showGrid = !state.showGrid;
    e.currentTarget.classList.toggle("active", state.showGrid);
    renderAll();
  });
  document.getElementById("btn-clear").addEventListener("click", () => {
    state.parts = []; state.molecules = []; state.tubes = []; state.callouts = []; state.labels = [];
    clearSelection();
    renderAll();
    renderInspector();
    pushHistory();
  });

  document.getElementById("select-theme").addEventListener("change", (e) => {
    state.themeName = e.target.value;
    renderAll();
    pushHistory();
  });
  document.getElementById("select-bg").addEventListener("change", (e) => {
    state.background = e.target.value;
    renderAll();
    pushHistory();
  });

  document.getElementById("btn-zoom-in").addEventListener("click", () => { state.view.zoom = Math.min(3.2, state.view.zoom * 1.18); renderAll(); });
  document.getElementById("btn-zoom-out").addEventListener("click", () => { state.view.zoom = Math.max(0.35, state.view.zoom / 1.18); renderAll(); });
  document.getElementById("btn-zoom-reset").addEventListener("click", () => { centerViewOnContent(); renderAll(); });

  // Export & PNG Preview Modal
  let lastExport = null;

  async function exportPngWithPreview(showModal, asQuad = false) {
    try {
      let res;
      if (asQuad && state.quadMode) {
        state.quadPanels[state.quadPanel] = clonePanelData();
        res = buildQuadExportSvg(state.quadPanels, state.themeName, state.background, state.quadLayout);
      } else {
        res = buildExportSvg(state, 16);
      }
      const { svgText, width, height } = res;
      const pngBlob = await svgToPngBlob(svgText, width, height, 3, state.background);
      lastExport = { svgText, pngBlob, filename: asQuad && state.quadMode ? "chemistry-quad" : "chemistry-diagram" };

      if (showModal || isMobile()) {
        const reader = new FileReader();
        reader.onload = () => {
          document.getElementById("png-preview-img").src = reader.result;
          document.getElementById("png-preview-modal").classList.remove("hidden");
        };
        reader.readAsDataURL(pngBlob);
      } else {
        downloadBlob(pngBlob, `${lastExport.filename}.png`);
        showToast("已导出 3x 高清 PNG 文件");
      }
    } catch (err) {
      showToast("导出失败：" + err.message);
    }
  }

  document.getElementById("png-preview-close").addEventListener("click", () => {
    document.getElementById("png-preview-modal").classList.add("hidden");
  });
  document.getElementById("png-download-btn").addEventListener("click", () => {
    if (lastExport && lastExport.pngBlob) {
      downloadBlob(lastExport.pngBlob, `${lastExport.filename}.png`);
      showToast("已触发 PNG 下载");
    }
  });
  document.getElementById("png-download-svg-btn").addEventListener("click", () => {
    if (lastExport && lastExport.svgText) {
      downloadBlob(new Blob([lastExport.svgText], { type: "image/svg+xml;charset=utf-8" }), `${lastExport.filename}.svg`);
      showToast("已导出矢量 SVG 文件");
    }
  });

  document.getElementById("btn-export-svg").addEventListener("click", () => {
    let svgText, fname = "chemistry-diagram.svg";
    if (state.quadMode) {
      state.quadPanels[state.quadPanel] = clonePanelData();
      svgText = buildQuadExportSvg(state.quadPanels, state.themeName, state.background, state.quadLayout).svgText;
      fname = "chemistry-quad.svg";
    } else {
      svgText = buildExportSvg(state, 16).svgText;
    }
    downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), fname);
    showToast("已导出矢量 SVG 文件");
  });

  document.getElementById("btn-export-png").addEventListener("click", () => exportPngWithPreview(isMobile(), state.quadMode));

  document.getElementById("btn-copy-png").addEventListener("click", async () => {
    try {
      let res;
      if (state.quadMode) {
        state.quadPanels[state.quadPanel] = clonePanelData();
        res = buildQuadExportSvg(state.quadPanels, state.themeName, state.background, state.quadLayout);
      } else {
        res = buildExportSvg(state, 16);
      }
      const pngBlob = await svgToPngBlob(res.svgText, res.width, res.height, 3, state.background);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
      showToast("高清 PNG 已复制到剪贴板，可直接 Ctrl+V 粘贴到 Word/WPS");
    } catch (err) {
      showToast("剪贴板复制不可用，请点击「导出 PNG」");
    }
  });

  document.getElementById("btn-export-json").addEventListener("click", () => {
    const json = JSON.stringify(buildCompatibleJson(state), null, 2);
    downloadBlob(new Blob([json], { type: "application/json;charset=utf-8" }), "chemistry-scene.json");
    showToast("已保存 JSON 工程（兼容 Skill CLI）");
  });

  document.getElementById("input-import-json").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const spec = JSON.parse(String(reader.result));
        state.themeName = spec.theme || "exam-bw";
        state.background = spec.background || "white";
        document.getElementById("select-theme").value = state.themeName;
        document.getElementById("select-bg").value = state.background;
        const resolved = resolveSpecToSceneState(spec, getTheme(state.themeName));
        state.parts = resolved.parts;
        state.molecules = spec.molecules || [];
        state.tubes = resolved.tubes;
        state.callouts = resolved.callouts;
        state.labels = resolved.labels;
        clearSelection();
        centerViewOnContent();
        renderAll();
        renderInspector();
        pushHistory();
        if (isMobile()) closeMobileSheets();
        showToast("JSON 工程导入成功");
      } catch (err) {
        showToast("JSON 格式错误：" + err.message);
      }
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  });

  // Keyboard shortcuts (strictly isolated when modal dialogs are open!)
  window.addEventListener("keydown", (e) => {
    if (global.ChemMolEditor && global.ChemMolEditor.isOpen()) return;
    const pngModal = document.getElementById("png-preview-modal");
    if (pngModal && !pngModal.classList.contains("hidden")) {
      if (e.key === "Escape") pngModal.classList.add("hidden");
      return;
    }

    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      selectAll();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicateSelection();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      deleteSelection();
    } else if (e.key === "Enter" && state.tool === "tube") {
      finishTube();
    } else if (e.key === "Escape") {
      setTool("select");
    } else if (e.key.toLowerCase() === "v") setTool("select");
    else if (e.key.toLowerCase() === "b") setTool("marquee");
    else if (e.key.toLowerCase() === "t") setTool("tube");
    else if (e.key.toLowerCase() === "c") setTool("callout");
    else if (e.key.toLowerCase() === "l") setTool("label");
    else if (e.key.toLowerCase() === "m") openMoleculeForNew();
  });

  window.addEventListener("resize", () => {
    const nowMobile = isMobile();
    if (!nowMobile) closeMobileSheets();
    if (nowMobile !== state.lastWasMobile) {
      state.lastWasMobile = nowMobile;
      buildPalette(document.getElementById("apparatus-search").value);
    }
    renderAll();
  });

  // Boot
  buildPalette();
  buildPresetList();
  try {
    const saved = localStorage.getItem("chem_diagram_draft_v3");
    if (saved) {
      restoreSnapshot(saved);
      centerViewOnContent();
      renderAll();
      state.history = [snapshot()];
    } else {
      loadPreset("extraction_separatory");
    }
  } catch (_) {
    loadPreset("extraction_separatory");
  }
})(window);
