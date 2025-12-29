// scripts/presets.js
(() => {
  const UI = window.LevPayUI || {};
  const $ = UI.$ || ((q) => document.querySelector(q));

  function renderPresets(state) {
    const root = $("#chips");
    if (!root) return;

    root.innerHTML = "";
    state.presets
      .slice()
      .sort((a, b) => a - b)
      .forEach((amt) => {
        const btn = document.createElement("button");
        btn.className = "chip";
        btn.type = "button";
        btn.textContent = amt.toLocaleString("id-ID");
        btn.addEventListener("click", () => {
          const i = $("#amountInput");
          if (i) i.value = String(amt);
        });
        root.appendChild(btn);
      });
  }

  function savePresetFromModal(state) {
    const input = $("#presetInput");
    if (!input) return;

    const v = String(input.value || "").replace(/[^\d]/g, "");
    const n = Number(v);
    if (!n || Number.isNaN(n) || n <= 0) return;

    if (!state.presets.includes(n)) state.presets.push(n);
    state.presets = state.presets.slice(0, 10);

    window.LevPayStorage?.savePresetsLocal?.(state.deviceId, state.presets);
    renderPresets(state);
    window.LevPayUI?.closePresetSheet?.();
  }

  function initPresets(state) {
    const local = window.LevPayStorage?.loadPresetsLocal?.(state.deviceId);
    if (Array.isArray(local) && local.length) state.presets = local;

    renderPresets(state);

    $("#addPresetBtn")?.addEventListener("click", () => window.LevPayUI?.openPresetSheet?.());
    $("#closePresetBtn")?.addEventListener("click", () => window.LevPayUI?.closePresetSheet?.());
    $("#presetCancelBtn")?.addEventListener("click", () => window.LevPayUI?.closePresetSheet?.());
    $("#presetSaveBtn")?.addEventListener("click", () => savePresetFromModal(state));

    $("#presetSheet")?.addEventListener("click", (e) => {
      if (e.target?.id === "presetSheet") window.LevPayUI?.closePresetSheet?.();
    });
  }

  window.LevPayPresets = { initPresets, renderPresets };
})();