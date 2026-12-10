(function (global) {
  "use strict";

  const { createApparatus } = global.ChemApparatus;

  // Resolve align-based scene specs into concrete world coordinates
  function resolveSpecToSceneState(spec, theme) {
    const parts = [];
    const byId = {};

    function resolveRef(ref) {
      if (Array.isArray(ref)) return [Number(ref[0]), Number(ref[1])];
      if (typeof ref === "string") {
        const [pid, aname] = ref.split(".");
        const p = byId[pid];
        if (!p || !p.rendered.anchors[aname]) return [0, 0];
        return p.rendered.anchors[aname];
      }
      if (ref && typeof ref === "object" && ref.anchor) {
        const base = resolveRef(ref.anchor);
        return [base[0] + Number(ref.dx || 0), base[1] + Number(ref.dy || 0)];
      }
      return [0, 0];
    }

    for (const item of spec.parts || []) {
      let x = Number(item.x || 0), y = Number(item.y || 0);
      const params = JSON.parse(JSON.stringify(item.params || {}));
      if (item.align) {
        const probe = createApparatus(item.type, 0, 0, theme, params);
        const myAnchor = probe.anchors[item.align.anchor] || [0, 0];
        const target = resolveRef(item.align.to);
        x = target[0] - myAnchor[0] + Number(item.align.dx || 0);
        y = target[1] - myAnchor[1] + Number(item.align.dy || 0);
      }
      const rendered = createApparatus(item.type, x, y, theme, params);
      const node = { id: item.id, type: item.type, x, y, params, rendered };
      parts.push(node);
      byId[item.id] = node;
    }

    const tubes = (spec.tubes || []).map((t, idx) => ({
      id: `tube_${idx + 1}`,
      points: (t.points || []).map(resolveRef),
      corner_radius: Number(t.corner_radius ?? 9),
      outer_width: Number(t.outer_width ?? 5.4),
      inner_width: Number(t.inner_width ?? 3.0),
      rubber_joint_at: t.rubber_joint_at || [],
    }));

    const callouts = (spec.callouts || []).map((c, idx) => {
      const start = resolveRef(c.target);
      const dir = c.direction || "right";
      const len = Number(c.length ?? 40);
      const elbow = Number(c.elbow_dy ?? 0);
      let end;
      if (dir === "right") end = [start[0] + len, start[1] + elbow];
      else if (dir === "left") end = [start[0] - len, start[1] + elbow];
      else if (dir === "up") end = [start[0] + elbow, start[1] - len];
      else end = [start[0] + elbow, start[1] + len];
      return {
        id: `callout_${idx + 1}`,
        start,
        end,
        text: c.text || "",
        dot: Boolean(c.dot),
        font_size: c.font_size || null,
      };
    });

    const labels = (spec.labels || []).map((lb, idx) => ({
      id: `label_${idx + 1}`,
      pos: resolveRef(lb.target),
      text: lb.text || "①",
      anchor: lb.anchor || "middle",
      font_size: lb.font_size || null,
    }));

    return { parts, tubes, callouts, labels };
  }

  const PRESETS = [
    {
      id: "extraction_separatory",
      name: "萃取与分液（参考图同款）",
      desc: "铁架台 + 铁圈 + 梨形分液漏斗 + 烧杯 + CCl₄ 引线标注",
      buildSpec() {
        return {
          parts: [
            {
              id: "funnel",
              type: "separatory_funnel",
              x: 260,
              y: 165,
              params: { shape: "pear", with_stopper: true, stopcock_open: false, liquid_level: 0.30, two_layers: true, interface_frac: 0.60, stem_length: 58 },
            },
            {
              id: "beaker",
              type: "beaker",
              align: { anchor: "inner_right_wall", to: "funnel.stem_tip", dx: 0.5, dy: -18 },
              params: { width: 82, height: 94, spout: "left", liquid_level: 0.22 },
            },
            {
              id: "stand",
              type: "retort_stand",
              align: { anchor: "base_top", to: "beaker.base_center", dx: -24, dy: 0 },
              params: { base_width: 186, rod_height: 242, rod_side: "left", attachments: [{ type: "ring", y: -157.3, reach: 96, ring_width: 54 }] },
            },
          ],
          callouts: [{ target: { anchor: "funnel.lower_liquid_mid", dx: 8, dy: 0 }, text: "CCl_4", direction: "right", length: 40 }],
        };
      },
    },
    {
      id: "filtration",
      name: "过滤装置",
      desc: "铁架台 + 铁圈 + 普通漏斗 + 玻璃棒引流 + 烧杯",
      buildSpec() {
        return {
          parts: [
            { id: "funnel", type: "funnel", x: 260, y: 180, params: { cup_width: 56, cup_height: 44, stem_length: 52, filter_paper: true } },
            { id: "beaker", type: "beaker", align: { anchor: "inner_right_wall", to: "funnel.stem_tip", dx: 0.5, dy: -16 }, params: { width: 82, height: 90, spout: "left", liquid_level: 0.28 } },
            { id: "stand", type: "retort_stand", align: { anchor: "base_top", to: "beaker.base_center", dx: -22, dy: 0 }, params: { base_width: 180, rod_height: 215, rod_side: "left", attachments: [{ type: "ring", y: -135, reach: 92, ring_width: 44 }] } },
            { id: "rod", type: "glass_rod", align: { anchor: "bottom", to: "funnel.clamp_waist", dx: 6, dy: -10 }, params: { length: 115, tilt_deg: -26 } },
          ],
        };
      },
    },
    {
      id: "evaporation",
      name: "蒸发结晶装置",
      desc: "三脚架 + 蒸发皿 + 玻璃棒搅拌 + 酒精灯",
      buildSpec() {
        return {
          parts: [
            { id: "lamp", type: "alcohol_lamp", x: 260, y: 310, params: { lit: true, with_cap: false, scale: 0.86 } },
            { id: "tripod", type: "tripod", x: 260, y: 310, params: { width: 96, height: 92 } },
            { id: "dish", type: "evaporating_dish", align: { anchor: "base_center", to: "tripod.top_center", dy: 0.5 }, params: { width: 78, height: 28, liquid_level: 0.45 } },
            { id: "rod", type: "glass_rod", align: { anchor: "bottom", to: "dish.interior", dx: 4, dy: 6 }, params: { length: 96, tilt_deg: 24 } },
          ],
        };
      },
    },
    {
      id: "distillation",
      name: "蒸馏装置",
      desc: "蒸馏烧瓶 + 温度计 + 石棉网 + 冷凝管 + 锥形瓶",
      buildSpec() {
        return {
          parts: [
            { id: "lamp", type: "alcohol_lamp", x: 185, y: 340, params: { lit: true, with_cap: false, scale: 0.92 } },
            { id: "gauze", type: "wire_gauze", x: 185, y: 254, params: { width: 76 } },
            { id: "flask", type: "distillation_flask", align: { anchor: "base_center", to: "gauze.top", dy: -1 }, params: { bulb_r: 36, neck_w: 20, neck_h: 56, liquid_level: 0.42 } },
            { id: "stopper", type: "rubber_stopper", align: { anchor: "bottom", to: "flask.mouth", dy: 6 }, params: { top_width: 24, bot_width: 18, height: 14 } },
            { id: "therm", type: "thermometer", align: { anchor: "bulb", to: "flask.sidearm_level" }, params: { length: 122, mercury_frac: 0.52 } },
            {
              id: "stand_l",
              type: "retort_stand",
              x: 150,
              y: 351,
              params: {
                base_width: 145,
                rod_height: 255,
                rod_side: "left",
                attachments: [
                  { type: "ring", y: -94, reach: 82, ring_width: 66 },
                  { type: "clamp", y: -234, reach: 82, jaw_radius: 10 },
                ],
              },
            },
            { id: "condenser", type: "condenser", align: { anchor: "inlet", to: "flask.sidearm_tip", dx: 7.5, dy: 2.4 }, params: { length: 156, tilt_deg: 18, kind: "straight" } },
            {
              id: "stand_r",
              type: "retort_stand",
              align: { anchor: "attach_0", to: "condenser.center" },
              params: { base_width: 116, rod_height: 230, rod_side: "right", attachments: [{ type: "clamp", y: -158, reach: 52, jaw_radius: 6 }] },
            },
            { id: "receiver", type: "conical_flask", align: { anchor: "mouth", to: "condenser.outlet", dx: 32, dy: 55 }, params: { base_width: 68, height: 96, neck_width: 22, neck_height: 24, liquid_level: 0.22 } },
          ],
          tubes: [
            { points: ["flask.sidearm_tip", "condenser.inlet"], rubber_joint_at: [0] },
            { points: ["condenser.outlet", { anchor: "condenser.outlet", dx: 22, dy: 8 }, { anchor: "receiver.mouth", dx: 0, dy: 14 }], corner_radius: 8, rubber_joint_at: [0] },
          ],
          callouts: [
            { target: "condenser.water_in", text: "进水", direction: "left", length: 22, elbow_dy: 8, font_size: 12.5 },
            { target: "condenser.water_out", text: "出水", direction: "left", length: 22, elbow_dy: -8, font_size: 12.5 },
          ],
        };
      },
    },
    {
      id: "gas_solid_heat",
      name: "固固加热制气（排水集气）",
      desc: "管口略向下倾斜试管 + 铁架台 + 酒精灯 + 水槽排水集气",
      buildSpec() {
        return {
          parts: [
            { id: "tube", type: "test_tube", x: 260, y: 185, params: { width: 22, height: 118, tilt_deg: 100, solid_bottom: true, liquid_level: 0 } },
            { id: "stand", type: "retort_stand", x: 183, y: 316, params: { base_width: 186, rod_height: 195, rod_side: "left", attachments: [{ type: "clamp", y: -138, reach: 112, jaw_radius: 9 }] } },
            { id: "lamp", type: "alcohol_lamp", align: { anchor: "base_center", to: "tube.bottom", dx: 18, dy: 140 }, params: { lit: true, with_cap: false, scale: 0.88 } },
            { id: "stopper", type: "rubber_stopper", align: { anchor: "bottom", to: "tube.mouth", dx: -6, dy: -1 }, params: { top_width: 24, bot_width: 19, height: 14, tilt_deg: 100 } },
            { id: "trough", type: "water_trough", x: 405, y: 305, params: { width: 124, height: 56, water_level: 0.72 } },
            { id: "bottle", type: "gas_bottle", align: { anchor: "mouth", to: "trough.inside_bottom", dy: -8 }, params: { width: 52, height: 88, inverted: true, with_glass_plate: false, liquid_level: 0.62 } },
          ],
          tubes: [
            { points: ["stopper.top", { anchor: "stopper.top", dx: 34, dy: 6 }, { anchor: "trough.inside_bottom", dx: -40, dy: 2 }, { anchor: "bottle.mouth", dx: -2, dy: -4 }], corner_radius: 10 },
          ],
        };
      },
    },
    {
      id: "gas_solid_liquid",
      name: "固液常温制气 + 洗气收集",
      desc: "分液漏斗 + 锥形瓶 + 洗气瓶（长进短出）+ 集气瓶",
      buildSpec() {
        return {
          parts: [
            { id: "flask", type: "conical_flask", x: 150, y: 320, params: { base_width: 88, height: 112, neck_width: 26, neck_height: 28, liquid_level: 0.32 } },
            { id: "stopper", type: "rubber_stopper", align: { anchor: "bottom", to: "flask.mouth", dy: 6 }, params: { top_width: 30, bot_width: 23, height: 16 } },
            { id: "funnel", type: "separatory_funnel", align: { anchor: "stem_tip_center", to: "stopper.bottom", dx: -5, dy: 8 }, params: { shape: "pear", liquid_level: 0.45, two_layers: false, stem_length: 32 } },
            { id: "wash", type: "wash_bottle", x: 285, y: 320, params: { width: 68, height: 104, liquid_level: 0.45, flow: "left_to_right" } },
            { id: "bottle", type: "gas_bottle", x: 400, y: 320, params: { width: 54, height: 92, with_glass_plate: false, liquid_level: 0 } },
          ],
          tubes: [
            { points: [{ anchor: "stopper.top", dx: 6, dy: 10 }, { anchor: "stopper.top", dx: 6, dy: -18 }, { anchor: "wash.inlet_top", dx: 0, dy: -16 }, "wash.inlet_top"], corner_radius: 8 },
            { points: ["wash.outlet_top", { anchor: "wash.outlet_top", dx: 0, dy: -16 }, { anchor: "bottle.inside_bottom", dx: 0, dy: -118 }, "bottle.inside_bottom"], corner_radius: 8 },
          ],
        };
      },
    },
    {
      id: "titration",
      name: "酸碱中和滴定",
      desc: "铁架台 + 蝴蝶夹 + 酸式/碱式滴定管 + 锥形瓶",
      buildSpec() {
        return {
          parts: [
            { id: "burette", type: "burette", x: 260, y: 170, params: { kind: "acid", height: 168, liquid_level: 0.65 } },
            { id: "flask", type: "conical_flask", align: { anchor: "mouth", to: "burette.tip", dy: -8 }, params: { base_width: 84, height: 106, neck_width: 24, neck_height: 26, liquid_level: 0.28 } },
            { id: "stand", type: "retort_stand", align: { anchor: "base_top", to: "flask.base_center", dx: -25, dy: 0 }, params: { base_width: 175, rod_height: 268, rod_side: "left", attachments: [{ type: "clamp", y: -195, reach: 88, jaw_radius: 5.5 }] } },
          ],
        };
      },
    },
    {
      id: "fountain_experiment",
      name: "氨气 / HCl 喷泉实验",
      desc: "倒置圆底烧瓶 + 止水夹 + 胶头滴管 + 烧杯",
      buildSpec() {
        return {
          parts: [
            { id: "flask", type: "round_flask", x: 260, y: 80, params: { bulb_r: 40, neck_w: 22, neck_h: 44, inverted: true, fountain: true, liquid_level: 0 } },
            { id: "stopper", type: "rubber_stopper", align: { anchor: "top", to: "flask.mouth", dy: -8 }, params: { top_width: 24, bot_width: 28, height: 16 } },
            { id: "beaker", type: "beaker", align: { anchor: "top_center", to: "flask.mouth", dx: 20, dy: 64 }, params: { width: 88, height: 92, spout: "left", liquid_level: 0.55 } },
            { id: "clamp", type: "pinch_clamp", align: { anchor: "center", to: "flask.mouth", dx: 0, dy: 30 }, params: { tilt_deg: 0 } },
            {
              id: "stand",
              type: "retort_stand",
              align: { anchor: "base_top", to: "beaker.base_center", dx: -44, dy: 0 },
              params: { base_width: 184, rod_height: 270, rod_side: "left", attachments: [{ type: "clamp", y: -182, reach: 110, jaw_radius: 10 }] },
            },
          ],
          tubes: [
            { points: [{ anchor: "flask.mouth", dx: -4, dy: -16 }, { anchor: "beaker.liquid_surface", dx: -24, dy: 24 }], corner_radius: 6 },
          ],
          callouts: [
            { target: { anchor: "flask.bulb_center", dx: 18, dy: -10 }, text: "NH_3", direction: "right", length: 34 },
          ],
        };
      },
    },
    {
      id: "galvanic_cell",
      name: "铜锌原电池装置",
      desc: "烧杯 + Zn/Cu 电极板 + 灵敏电流计 G + 稀硫酸",
      buildSpec() {
        return {
          parts: [
            { id: "beaker", type: "beaker", x: 260, y: 310, params: { width: 108, height: 104, spout: "left", liquid_level: 0.62 } },
            { id: "elec_l", type: "electrode", x: 230, y: 185, params: { width: 10, height: 98, filled: true } },
            { id: "elec_r", type: "electrode", x: 290, y: 185, params: { width: 10, height: 98, filled: false } },
            { id: "meter", type: "ammeter", x: 260, y: 132, params: { kind: "G" } },
          ],
          tubes: [
            { points: ["elec_l.top", { anchor: "elec_l.top", dx: 0, dy: -50 }, "meter.left_term"], corner_radius: 4, outer_width: 2.0, inner_width: 0 },
            { points: ["elec_r.top", { anchor: "elec_r.top", dx: 0, dy: -50 }, "meter.right_term"], corner_radius: 4, outer_width: 2.0, inner_width: 0 },
          ],
          labels: [
            { target: { anchor: "elec_l.top", dx: -14, dy: 4 }, text: "Zn", anchor: "end" },
            { target: { anchor: "elec_r.top", dx: 14, dy: 4 }, text: "Cu", anchor: "start" },
          ],
          callouts: [
            { target: { anchor: "beaker.liquid_surface", dx: 16, dy: 16 }, text: "稀H_2SO_4", direction: "right", length: 44 },
          ],
        };
      },
    },
    {
      id: "water_bath_heating",
      name: "水浴加热装置",
      desc: "三脚架 + 石棉网 + 酒精灯 + 水浴锅 + 试管 + 温度计",
      buildSpec() {
        return {
          parts: [
            { id: "lamp", type: "alcohol_lamp", x: 260, y: 330, params: { lit: true, with_cap: false, scale: 0.85 } },
            { id: "tripod", type: "tripod", x: 260, y: 330, params: { width: 104, height: 88 } },
            { id: "gauze", type: "wire_gauze", align: { anchor: "bottom", to: "tripod.top_center" }, params: { width: 96 } },
            { id: "bath", type: "water_bath", align: { anchor: "base_center", to: "gauze.top" }, params: { width: 106, height: 88, water_level: 0.68 } },
            { id: "tube", type: "test_tube", align: { anchor: "bottom", to: "bath.base_center", dx: -12, dy: -14 }, params: { width: 22, height: 112, tilt_deg: 0, liquid_level: 0.35 } },
            { id: "therm", type: "thermometer", align: { anchor: "bulb", to: "bath.water_surface", dx: 22, dy: 16 }, params: { length: 112, mercury_frac: 0.62 } },
          ],
        };
      },
    },
    {
      id: "anti_suckback",
      name: "防倒吸尾气吸收",
      desc: "导气管 + 倒扣漏斗（边缘刚好接触液面）+ 烧杯",
      buildSpec() {
        return {
          parts: [
            { id: "beaker", type: "beaker", x: 260, y: 310, params: { width: 96, height: 96, spout: "left", liquid_level: 0.38 } },
            { id: "funnel", type: "funnel", align: { anchor: "top_center", to: "beaker.liquid_surface", dx: 0, dy: 0 }, params: { cup_width: 52, cup_height: 40, stem_length: 44, filter_paper: false, inverted: true } },
          ],
          tubes: [
            { points: [{ anchor: "funnel.stem_tip_center", dx: -40, dy: -36 }, { anchor: "funnel.stem_tip_center", dx: 0, dy: -36 }, "funnel.stem_tip_center"], corner_radius: 6 },
          ],
          callouts: [
            { target: { anchor: "beaker.liquid_surface", dx: 22, dy: 16 }, text: "NaOH溶液", direction: "right", length: 34 },
          ],
        };
      },
    },
    {
      id: "orbital_hybrid_compare",
      name: "物质结构：电子云、杂化轨道与 σ/π 键",
      desc: "s 电子云密度点图 + 2pz 哑铃轨道 + sp³ 杂化 + p-p σ 键与 π 键对比",
      buildSpec() {
        return {
          parts: [
            { id: "o1", type: "orbital_cloud", x: 140, y: 170, params: { kind: "s_dots", show_axes: true, show_label: true, scale: 0.92 } },
            { id: "o2", type: "orbital_cloud", x: 300, y: 170, params: { kind: "pz", show_axes: true, show_phase: true, show_label: true, scale: 0.92 } },
            { id: "o3", type: "orbital_cloud", x: 465, y: 170, params: { kind: "sp3", show_axes: false, show_phase: true, show_label: true, scale: 0.95 } },
            { id: "o4", type: "orbital_cloud", x: 210, y: 318, params: { kind: "sigma_pp", show_phase: true, show_label: true, scale: 0.95 } },
            { id: "o5", type: "orbital_cloud", x: 410, y: 318, params: { kind: "pi_pp", show_phase: true, show_label: true, scale: 0.95 } },
          ],
        };
      },
    },
    {
      id: "vsepr_compare",
      name: "物质结构：VSEPR 常见空间构型",
      desc: "直线形 CO₂ + V 形 H₂O + 三角锥 NH₃ + 正四面体 CH₄ 对比",
      buildSpec() {
        return {
          parts: [
            { id: "v1", type: "vsepr_model", x: 145, y: 175, params: { geometry: "linear", render_style: "ball_stick", center_label: "C", ligand_label: "O", show_angle: true, scale: 0.92 } },
            { id: "v2", type: "vsepr_model", x: 310, y: 175, params: { geometry: "bent_2e", render_style: "ball_stick", center_label: "O", ligand_label: "H", show_lone_pairs: true, show_angle: true, scale: 0.92 } },
            { id: "v3", type: "vsepr_model", x: 475, y: 175, params: { geometry: "trigonal_pyramidal", render_style: "ball_stick", center_label: "N", ligand_label: "H", show_lone_pairs: true, show_angle: true, scale: 0.92 } },
            { id: "v4", type: "vsepr_model", x: 225, y: 325, params: { geometry: "tetrahedral", render_style: "ball_stick", center_label: "C", ligand_label: "H", show_polyhedron: true, show_angle: true, scale: 0.95 } },
            { id: "v5", type: "vsepr_model", x: 410, y: 325, params: { geometry: "octahedral", render_style: "wedge", center_label: "S", ligand_label: "F", show_polyhedron: true, show_angle: true, scale: 0.95 } },
          ],
        };
      },
    },
    {
      id: "electron_config_compare",
      name: "物质结构：原子结构与电子排布图",
      desc: "Na⁺/Cl⁻ 原子结构示意图 + 基态 N 原子与 Cr 价电子排布图",
      buildSpec() {
        return {
          parts: [
            { id: "a1", type: "atom_shell", x: 165, y: 170, params: { preset: "Na+", scale: 1.0 } },
            { id: "a2", type: "atom_shell", x: 345, y: 170, params: { preset: "Cl-", scale: 1.0 } },
            { id: "b1", type: "orbital_box", x: 205, y: 290, params: { preset: "N_ground", arrow_style: "half", scale: 1.05 } },
            { id: "b2", type: "orbital_box", x: 435, y: 290, params: { preset: "Cr_valence", arrow_style: "half", scale: 1.05 } },
          ],
          labels: [
            { target: { anchor: "a1.bottom", dx: 0, dy: 14 }, text: "Na^+", anchor: "middle" },
            { target: { anchor: "a2.bottom", dx: 0, dy: 14 }, text: "Cl^-", anchor: "middle" },
            { target: { anchor: "b1.top", dx: 0, dy: -12 }, text: "基态 N 原子", anchor: "middle", font_size: 12.5 },
            { target: { anchor: "b2.top", dx: 0, dy: -12 }, text: "基态 Cr 价电子", anchor: "middle", font_size: 12.5 },
          ],
        };
      },
    },
    {
      id: "crystal_cells_compare",
      name: "物质结构：高频晶体晶胞模型",
      desc: "体心立方 (bcc) + 面心立方 (fcc) + NaCl 晶胞 + 金刚石晶胞",
      buildSpec() {
        return {
          parts: [
            { id: "c1", type: "crystal_cell", x: 175, y: 175, params: { kind: "bcc", show_coords: true, show_legend: true, scale: 0.92 } },
            { id: "c2", type: "crystal_cell", x: 365, y: 175, params: { kind: "fcc", show_coords: true, show_legend: true, scale: 0.92 } },
            { id: "c3", type: "crystal_cell", x: 175, y: 335, params: { kind: "nacl", show_coords: true, show_legend: true, scale: 0.92 } },
            { id: "c4", type: "crystal_cell", x: 365, y: 335, params: { kind: "diamond", show_coords: true, show_legend: true, scale: 0.92 } },
          ],
        };
      },
    },
    {
      id: "organic_reflux_prep",
      name: "有机合成回流制备（三颈烧瓶）",
      desc: "磁力加热搅拌 + 三颈烧瓶 + 斜插恒压滴液漏斗 + 斜插温度计 + 球形冷凝回流",
      buildSpec() {
        return {
          parts: [
            { id: "stirrer", type: "magnetic_stirrer", x: 260, y: 365, params: { width: 112, heating_on: true, with_stir_bar: false } },
            { id: "flask", type: "three_neck_flask", align: { anchor: "base_center", to: "stirrer.top_surface", dy: -1 }, params: { bulb_r: 44, liquid_level: 0.38, with_stir_bar: true } },
            { id: "condenser", type: "condenser", align: { anchor: "inlet", to: "flask.center_mouth", dy: 4 }, params: { kind: "spherical", length: 152, tilt_deg: -90, swap_ports: true } },
            { id: "stopper_l", type: "rubber_stopper", align: { anchor: "bottom", to: "flask.left_mouth", dx: 3, dy: 4 }, params: { top_width: 17, bot_width: 13, height: 11, tilt_deg: -40 } },
            { id: "stopper_r", type: "rubber_stopper", align: { anchor: "bottom", to: "flask.right_mouth", dx: -3, dy: 4 }, params: { top_width: 17, bot_width: 13, height: 11, tilt_deg: 40 } },
            { id: "funnel", type: "constant_pressure_funnel", align: { anchor: "stem_tip_center", to: "flask.left_mouth", dx: 4, dy: 6 }, params: { width: 32, body_height: 56, stem_length: 30, liquid_level: 0.48, stopcock_open: false, tilt_deg: -40 } },
            { id: "therm", type: "thermometer", align: { anchor: "bulb", to: "flask.right_mouth", dx: -42, dy: 50 }, params: { length: 120, mercury_frac: 0.45, tilt_deg: 40 } },
          ],
          callouts: [
            { target: "condenser.water_in", text: "冷却水进", direction: "right", length: 24, font_size: 12 },
            { target: "condenser.water_out", text: "出水", direction: "left", length: 24, font_size: 12 },
          ],
        };
      },
    },
    {
      id: "soxhlet_extraction",
      name: "索氏提取器连续萃取（图3同款）",
      desc: "磁力加热 + 圆底烧瓶 + 索氏提取器（滤纸套筒/蒸汽管/虹吸管）+ 球形冷凝管",
      buildSpec() {
        return {
          parts: [
            { id: "stirrer", type: "magnetic_stirrer", x: 260, y: 382, params: { width: 102, heating_on: true, with_stir_bar: false } },
            { id: "flask", type: "round_flask", align: { anchor: "base_center", to: "stirrer.top_surface", dy: -1 }, params: { bulb_r: 36, neck_h: 28, liquid_level: 0.42 } },
            { id: "soxhlet", type: "soxhlet_extractor", align: { anchor: "bottom_tip", to: "flask.mouth", dy: 12 }, params: { with_thimble: true } },
            { id: "condenser", type: "condenser", align: { anchor: "inlet", to: "soxhlet.top_mouth", dy: 4 }, params: { kind: "spherical", length: 132, tilt_deg: -90, swap_ports: true } },
          ],
          callouts: [
            { target: "soxhlet.vapor_tube", text: "蒸汽导管", direction: "left", length: 26, font_size: 12 },
            { target: "soxhlet.siphon_mid", text: "虹吸管", direction: "right", length: 26, font_size: 12 },
            { target: "condenser.water_in", text: "进水", direction: "right", length: 22, font_size: 12 },
            { target: "condenser.water_out", text: "出水", direction: "left", length: 22, font_size: 12 },
          ],
        };
      },
    },
    {
      id: "steam_distillation",
      name: "水蒸气蒸馏装置（图3同款）",
      desc: "左：水蒸气发生器+长安全管；中：样品圆底烧瓶；右：直形冷凝管+牛角管+锥形瓶",
      buildSpec() {
        return {
          parts: [
            { id: "lamp", type: "alcohol_lamp", x: 140, y: 345, params: { lit: true, with_cap: false, scale: 0.84 } },
            { id: "gauze", type: "wire_gauze", x: 140, y: 264, params: { width: 70 } },
            { id: "gen_flask", type: "round_flask", align: { anchor: "base_center", to: "gauze.top", dy: -1 }, params: { bulb_r: 34, neck_h: 34, liquid_level: 0.48 } },
            { id: "stopper_g", type: "rubber_stopper", align: { anchor: "bottom", to: "gen_flask.mouth", dy: 5 }, params: { top_width: 24, bot_width: 19, height: 14 } },
            { id: "safety", type: "thistle_funnel", align: { anchor: "stem_tip", to: "gen_flask.bulb_center", dx: -4, dy: 22 }, params: { stem_length: 132, liquid_in_stem: true } },
            { id: "sample", type: "round_flask", x: 256, y: 260, params: { bulb_r: 30, neck_h: 34, liquid_level: 0.32 } },
            { id: "stopper_s", type: "rubber_stopper", align: { anchor: "bottom", to: "sample.mouth", dy: 5 }, params: { top_width: 22, bot_width: 18, height: 13 } },
            { id: "condenser", type: "condenser", x: 374, y: 206, params: { kind: "straight", length: 136, tilt_deg: 20 } },
            { id: "adapter", type: "vacuum_adapter", align: { anchor: "inlet", to: "condenser.outlet", dx: 4, dy: 4 }, params: { with_vacuum_arm: false, tilt_deg: 0 } },
            { id: "receiver", type: "conical_flask", align: { anchor: "mouth", to: "adapter.outlet", dy: 12 }, params: { base_width: 66, height: 88, liquid_level: 0.25 } },
          ],
          tubes: [
            { points: [{ anchor: "stopper_g.top", dx: 6, dy: 6 }, { anchor: "stopper_g.top", dx: 6, dy: -22 }, { anchor: "stopper_s.top", dx: -4, dy: -46 }, { anchor: "sample.bulb_center", dx: -4, dy: 8 }], corner_radius: 6 },
            { points: [{ anchor: "stopper_s.top", dx: 5, dy: 6 }, { anchor: "stopper_s.top", dx: 5, dy: -26 }, { anchor: "condenser.inlet", dx: -16, dy: -6 }, "condenser.inlet"], corner_radius: 6, rubber_joint_at: [2] },
          ],
          callouts: [
            { target: "condenser.water_in", text: "进水", direction: "left", length: 20, elbow_dy: 6, font_size: 12 },
            { target: "condenser.water_out", text: "出水", direction: "left", length: 20, elbow_dy: -6, font_size: 12 },
          ],
        };
      },
    },
    {
      id: "salt_bridge_cell",
      name: "盐桥双液原电池",
      desc: "Zn/Cu 双烧杯半电池 + U形盐桥 + 灵敏电流计 G",
      buildSpec() {
        return {
          parts: [
            { id: "beaker_l", type: "beaker", x: 182, y: 325, params: { width: 92, height: 96, spout: "left", liquid_level: 0.6 } },
            { id: "beaker_r", type: "beaker", x: 338, y: 325, params: { width: 92, height: 96, spout: "right", liquid_level: 0.6 } },
            { id: "bridge", type: "salt_bridge", x: 260, y: 288, params: { span: 108, height: 76 } },
            { id: "elec_l", type: "electrode", x: 162, y: 218, params: { width: 10, height: 96, filled: true } },
            { id: "elec_r", type: "electrode", x: 358, y: 218, params: { width: 10, height: 96, filled: false } },
            { id: "meter", type: "ammeter", x: 260, y: 150, params: { kind: "G" } },
          ],
          tubes: [
            { points: ["elec_l.top", { anchor: "elec_l.top", dx: 0, dy: -46 }, "meter.left_term"], corner_radius: 4, outer_width: 2.0, inner_width: 0 },
            { points: ["elec_r.top", { anchor: "elec_r.top", dx: 0, dy: -46 }, "meter.right_term"], corner_radius: 4, outer_width: 2.0, inner_width: 0 },
          ],
          labels: [
            { target: { anchor: "elec_l.top", dx: -14, dy: 4 }, text: "Zn", anchor: "end" },
            { target: { anchor: "elec_r.top", dx: 14, dy: 4 }, text: "Cu", anchor: "start" },
          ],
          callouts: [
            { target: { anchor: "beaker_l.liquid_surface", dx: -24, dy: 20 }, text: "ZnSO_4溶液", direction: "left", length: 28, font_size: 13 },
            { target: { anchor: "beaker_r.liquid_surface", dx: 24, dy: 20 }, text: "CuSO_4溶液", direction: "right", length: 28, font_size: 13 },
          ],
        };
      },
    },
    {
      id: "membrane_electrolysis",
      name: "双室离子交换膜电解池",
      desc: "阳/阴离子交换膜双室电解槽 + 直流电源 + 电极气泡",
      buildSpec() {
        return {
          parts: [
            { id: "cell", type: "electrolytic_cell", x: 260, y: 325, params: { width: 170, height: 102, membrane: "cation", left_level: 0.65, right_level: 0.65, show_label: true } },
            { id: "power", type: "ammeter", x: 260, y: 142, params: { kind: "power" } },
            { id: "bub_l", type: "bubbles", x: 202, y: 278, params: { count: 4 } },
            { id: "bub_r", type: "bubbles", x: 318, y: 278, params: { count: 4 } },
          ],
          tubes: [
            { points: ["cell.left_term", { anchor: "cell.left_term", dx: 0, dy: -46 }, "power.left_term"], corner_radius: 4, outer_width: 2.0, inner_width: 0 },
            { points: ["cell.right_term", { anchor: "cell.right_term", dx: 0, dy: -46 }, "power.right_term"], corner_radius: 4, outer_width: 2.0, inner_width: 0 },
          ],
          labels: [
            { target: { anchor: "cell.left_term", dx: -14, dy: 4 }, text: "阳极", anchor: "end", font_size: 13 },
            { target: { anchor: "cell.right_term", dx: 14, dy: 4 }, text: "阴极", anchor: "start", font_size: 13 },
          ],
        };
      },
    },
    {
      id: "gas_volume_measure",
      name: "固液控速制气与量气管测体积",
      desc: "多孔隔板具支试管 + 注射器/分液漏斗 + U形量气管/水准管",
      buildSpec() {
        return {
          parts: [
            { id: "tube", type: "test_tube", x: 170, y: 192, params: { width: 24, height: 120, perforated_plate: true, sidearm: "right", liquid_level: 0.4 } },
            { id: "stand", type: "retort_stand", x: 112, y: 330, params: { base_width: 118, rod_height: 200, rod_side: "left", attachments: [{ type: "clamp", y: -142, reach: 58, jaw_radius: 11 }] } },
            { id: "stopper", type: "rubber_stopper", align: { anchor: "bottom", to: "tube.mouth", dy: 5 }, params: { top_width: 26, bot_width: 21, height: 14 } },
            { id: "funnel", type: "separatory_funnel", align: { anchor: "stem_tip_center", to: "stopper.bottom", dy: 10 }, params: { shape: "pear", liquid_level: 0.42, two_layers: false, stem_length: 30 } },
            { id: "burette", type: "gas_burette", x: 335, y: 322, params: { span: 68, height: 144, left_level: 0.46, right_level: 0.64 } },
          ],
          tubes: [
            { points: ["tube.sidearm_tip", { anchor: "tube.sidearm_tip", dx: 42, dy: 0 }, { anchor: "burette.gas_inlet", dx: 0, dy: -20 }, "burette.gas_inlet"], corner_radius: 8 },
          ],
        };
      },
    },
    {
      id: "hard_tube_reduction",
      name: "硬质玻璃管还原 + 尾气收集",
      desc: "硬质玻璃管与瓷舟 + 铁架台 + 酒精灯 + 洗气瓶 + 安全气球",
      buildSpec() {
        return {
          parts: [
            { id: "htube", type: "hard_glass_tube", x: 235, y: 212, params: { width: 170, radius: 11, with_boat: true, solid_pile: true } },
            { id: "stand", type: "retort_stand", x: 145, y: 335, params: { base_width: 138, rod_height: 195, rod_side: "left", attachments: [{ type: "clamp", y: -122, reach: 82, jaw_radius: 10 }] } },
            { id: "lamp", type: "alcohol_lamp", align: { anchor: "base_center", to: "htube.bottom_mid", dy: 88 }, params: { lit: true, with_cap: false, scale: 0.85 } },
            { id: "wash", type: "wash_bottle", x: 405, y: 335, params: { width: 66, height: 100, liquid_level: 0.45, flow: "left_to_right" } },
            { id: "balloon", type: "balloon", align: { anchor: "neck", to: "wash.outlet_top", dy: 1 }, params: { balloon_state: "half", tilt_deg: 10 } },
          ],
          tubes: [
            { points: [{ anchor: "htube.left_mouth", dx: -36, dy: 0 }, "htube.left_mouth"], corner_radius: 4 },
            { points: ["htube.right_mouth", { anchor: "htube.right_mouth", dx: 28, dy: 0 }, { anchor: "wash.inlet_top", dx: 0, dy: -18 }, "wash.inlet_top"], corner_radius: 8 },
          ],
          callouts: [
            { target: { anchor: "htube.left_mouth", dx: -36, dy: 0 }, text: "H_2/CO", direction: "left", length: 24, font_size: 13 },
          ],
        };
      },
    },
  ];

  global.ChemPresets = { PRESETS, resolveSpecToSceneState };
})(window);
