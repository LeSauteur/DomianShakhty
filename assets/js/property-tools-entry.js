import "./property-comparison-state.js";

const tool = document.querySelector("[data-property-tool]");
if (tool) {
  import("./property-tools.js").then(({ startPropertyTool }) => startPropertyTool(tool)).catch(() => {
    tool.querySelector("[data-tool-status]").textContent = "Инструмент не загрузился. Обновите страницу и попробуйте снова.";
    tool.querySelector("[data-tool-fallback]").hidden = false;
  });
}
