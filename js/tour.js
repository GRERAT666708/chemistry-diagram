(function (global) {
  "use strict";

  const STORAGE_KEY = "chem_tour_done_v1";

  function isMobileLayout() {
    return window.innerWidth <= 768;
  }

  function getSteps() {
    const mobile = isMobileLayout();
    return [
      {
        selector: mobile ? '.mb-btn[data-mb="presets"]' : ".panel-tabs",
        title: "1. 仪器库与经典预设",
        desc: mobile
          ? "点击下方「仪器库」或「预设」，可一键载入萃取/蒸馏/回流等 22 套实验装置，或点选 72 种仪器与微观结构添加。"
          : "左侧可切换「仪器组件库」与「经典装置预设」：拖拽或点击即可添入 72 种仪器与结构模型，或一键套用 22 类试卷实验图例。",
      },
      {
        selector: "#canvas-viewport",
        title: "2. 自由拖动与智能吸附",
        desc: mobile
          ? "单指拖动仪器靠近其他接口会自动吸附对齐；双指捏合可缩放画布，点击仪器即可打开属性滑块调液面与铁圈高度。"
          : "在画布上自由拖动仪器，靠近其他接口时自动吸附；选中铁架台可拖动蓝色圆点调节铁圈/铁夹，右侧实时调整液面与倾斜角。",
      },
      {
        selector: mobile ? '.mb-btn[data-mb="molecule"]' : "#btn-open-mol",
        title: "3. 免公式编辑器打化学式与有机结构式",
        desc: "点击「结构式」可用类似 ChemDraw 画板点选苯环/双叁键，或直接输入 Ph-OH、CH3-CH(CH3)-COOH 速成二维结构；引线标注也内置化学符号小键盘。",
      },
      {
        selector: mobile ? '.mb-btn[data-mb="export"]' : "#btn-export-png",
        title: "4. 导出试卷高清图",
        desc: mobile
          ? "点击右下角「导出」可生成 3x 高清印刷级 PNG 大图，在微信或手机浏览器内长按图片即可直接保存或转发！"
          : "支持一键导出矢量 SVG、3x 高清 PNG（白底/透明底可选），或直接「复制图片」粘贴到 Word / WPS / PPT！",
      },
    ];
  }

  let curIdx = 0;
  let active = false;

  function renderStep() {
    const steps = getSteps();
    const step = steps[curIdx];
    const overlay = document.getElementById("tour-overlay");
    const spot = document.getElementById("tour-spotlight");
    const tip = document.getElementById("tour-tooltip");
    if (!overlay || !spot || !tip || !step) return;

    document.getElementById("tour-step-tag").textContent = `${curIdx + 1} / ${steps.length}`;
    document.getElementById("tour-title").textContent = step.title;
    document.getElementById("tour-desc").textContent = step.desc;
    document.getElementById("tour-prev").style.visibility = curIdx === 0 ? "hidden" : "visible";
    document.getElementById("tour-next").textContent = curIdx === steps.length - 1 ? "开始使用" : "下一步";

    const target = document.querySelector(step.selector);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let rect = target ? target.getBoundingClientRect() : null;
    if (!rect || rect.width < 10 || rect.height < 10) {
      rect = { left: vw * 0.2, top: vh * 0.25, width: vw * 0.6, height: vh * 0.4, right: vw * 0.8, bottom: vh * 0.65 };
    }

    const pad = 6;
    const sx = Math.max(4, rect.left - pad);
    const sy = Math.max(4, rect.top - pad);
    const sw = Math.min(vw - sx - 4, rect.width + pad * 2);
    const sh = Math.min(vh - sy - 4, rect.height + pad * 2);

    spot.style.left = `${sx}px`;
    spot.style.top = `${sy}px`;
    spot.style.width = `${sw}px`;
    spot.style.height = `${sh}px`;

    // Position tooltip intelligently inside viewport
    const tipW = Math.min(320, vw - 24);
    const tipH = 175;
    let tx = Math.max(12, Math.min(vw - tipW - 12, sx + sw * 0.5 - tipW * 0.5));
    let ty;
    if (sy + sh + tipH + 16 < vh) {
      ty = sy + sh + 12;
    } else if (sy - tipH - 16 > 8) {
      ty = sy - tipH - 12;
    } else {
      ty = Math.max(12, (vh - tipH) * 0.5);
    }

    tip.style.left = `${tx}px`;
    tip.style.top = `${ty}px`;
  }

  function startTour() {
    active = true;
    curIdx = 0;
    document.getElementById("tour-overlay").classList.remove("hidden");
    renderStep();
  }

  function finishTour() {
    active = false;
    document.getElementById("tour-overlay").classList.add("hidden");
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch (_) {}
  }

  function initTour() {
    const prevBtn = document.getElementById("tour-prev");
    const nextBtn = document.getElementById("tour-next");
    const skipBtn = document.getElementById("tour-skip");
    const helpBtn = document.getElementById("btn-start-tour");

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (curIdx > 0) {
          curIdx -= 1;
          renderStep();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        const steps = getSteps();
        if (curIdx < steps.length - 1) {
          curIdx += 1;
          renderStep();
        } else {
          finishTour();
        }
      });
    }
    if (skipBtn) skipBtn.addEventListener("click", finishTour);
    if (helpBtn) helpBtn.addEventListener("click", startTour);

    window.addEventListener("resize", () => {
      if (active) renderStep();
    });

    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        setTimeout(startTour, 260);
      }
    } catch (_) {}
  }

  window.addEventListener("DOMContentLoaded", initTour);
  global.ChemTour = { startTour, finishTour };
})(window);
