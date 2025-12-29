// scripts/paid.watermark.js
(() => {
  const canvas = document.getElementById("paidWm");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const logo = new Image();

  // logo LevPay (jangan gepenk). bisa override:
  // window.LevPayPaidLogo = "./img/levpay-logo.png"
  logo.src = window.LevPayPaidLogo || "./img/wm.png";

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: rect.width, h: rect.height };
  }

  function seededRand(seedStr) {
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h += 0x6D2B79F5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function draw(seed = String(Date.now())) {
    const { w, h } = resize();
    ctx.clearRect(0, 0, w, h);

    // diagonal micro lines
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = "rgba(255,255,255,1)";
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 18) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
    ctx.restore();

    const rnd = seededRand(seed);

    // stamp logo (aspek dijaga, gak gepenk)
    const count = 14;
    for (let i = 0; i < count; i++) {
      const x = 20 + rnd() * (w - 40);
      const y = 18 + rnd() * (h - 36);
      const size = 28 + rnd() * 26;     // cukup keliatan tapi halus
      const rot = (rnd() * 1.2 - 0.6);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      ctx.globalAlpha = 0.20 + rnd() * 0.12;
      ctx.filter = "brightness(1.25) contrast(1.15) saturate(1.05)";
      ctx.shadowColor = "rgba(34,197,94,.45)";
      ctx.shadowBlur = 12;

      // draw image square -> aspect aman kalau logo png transparan
      ctx.drawImage(logo, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    // center “VERIFIED” halus
    ctx.save();
    ctx.globalAlpha = 0.20;
    ctx.fillStyle = "rgba(255,255,255,1)";
    ctx.font = "900 44px 'Plus Jakarta Sans', system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(34,197,94,.55)";
    ctx.shadowBlur = 24;
    ctx.fillText("VERIFIED", w * 0.5, h * 0.55);
    ctx.restore();
  }

  function safeDraw(seed) {
    if (!logo.complete) return;
    draw(seed);
  }

  logo.onload = () => safeDraw("boot|" + Date.now());
  window.addEventListener("resize", () => safeDraw("resize|" + Date.now()));

  window.LevPayPaidWatermark = { draw: safeDraw };
})();