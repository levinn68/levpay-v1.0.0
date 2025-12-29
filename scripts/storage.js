// scripts/storage.js
(() => {
  function getOrCreateDeviceId() {
    const key = "levpay_device_id";
    let id = localStorage.getItem(key);
    if (id) return id;
    id = "dev_" + Math.random().toString(16).slice(2) + "_" + Date.now().toString(16);
    localStorage.setItem(key, id);
    return id;
  }

  function presetsKey(deviceId) {
    return `levpay_presets_${deviceId}`;
  }

  function loadPresetsLocal(deviceId) {
    const raw = localStorage.getItem(presetsKey(deviceId));
    if (!raw) return null;
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return null;
      return arr.map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 10);
    } catch {
      return null;
    }
  }

  function savePresetsLocal(deviceId, presets) {
    const clean = (Array.isArray(presets) ? presets : [])
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .slice(0, 10);
    localStorage.setItem(presetsKey(deviceId), JSON.stringify(clean));
  }

  // local cooldown (anti spam dari frontend)
  function cooldownKey(deviceId) {
    return `levpay_cooldown_${deviceId}`;
  }

  function setCooldown(deviceId, ms) {
    const until = Date.now() + Math.max(0, Number(ms) || 0);
    localStorage.setItem(cooldownKey(deviceId), String(until));
  }

  function getCooldownRemaining(deviceId) {
    const v = Number(localStorage.getItem(cooldownKey(deviceId)) || 0);
    if (!v || Number.isNaN(v)) return 0;
    return Math.max(0, v - Date.now());
  }

  window.LevPayStorage = {
    getOrCreateDeviceId,
    loadPresetsLocal,
    savePresetsLocal,
    setCooldown,
    getCooldownRemaining,
  };
})();