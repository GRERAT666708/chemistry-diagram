(function (global) {
  "use strict";

  const THEMES = {
    "exam-bw": {
      name: "exam-bw",
      strokeColor: "#000000",
      bgColor: "#FFFFFF",
      strokeMain: 1.6,
      strokeThin: 1.1,
      strokeDash: 1.0,
      strokeCallout: 1.1,
      glassFill: "none",
      occlusionFill: "#FFFFFF",
      standFill: "#FFFFFF",
      standMetalFill: "#FFFFFF",
      stopperFill: "#FFFFFF",
      rubberFill: "#E8E8E8",
      liquidTint1: "none",
      liquidTint2: "none",
      solidFill: "#E0E0E0",
      fontLatin: '"Times New Roman", "STIX Two Text", Times, serif',
      fontCjk: '"Songti SC", "SimSun", "Noto Serif CJK SC", serif',
      fontSize: 16,
      labelFontSize: 15,
    },
    "slide-tint": {
      name: "slide-tint",
      strokeColor: "#111827",
      bgColor: "#FFFFFF",
      strokeMain: 1.6,
      strokeThin: 1.1,
      strokeDash: 1.0,
      strokeCallout: 1.1,
      glassFill: "none",
      occlusionFill: "#FFFFFF",
      standFill: "#E5E7EB",
      standMetalFill: "#D1D5DB",
      stopperFill: "#F3F4F6",
      rubberFill: "#9CA3AF",
      liquidTint1: "#E0F2FE",
      liquidTint2: "#FEF3C7",
      solidFill: "#FDE68A",
      fontLatin: '"Times New Roman", "STIX Two Text", Times, serif',
      fontCjk: '"Songti SC", "SimSun", "Noto Serif CJK SC", serif',
      fontSize: 16,
      labelFontSize: 15,
    },
  };

  function getTheme(name) {
    return THEMES[name] || THEMES["exam-bw"];
  }

  global.ChemTheme = { THEMES, getTheme };
})(window);
