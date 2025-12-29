// scripts/paid.js (FINAL - no double ID on watermark)
(() => {
  const $id = (id) => document.getElementById(id);

  const el = {
    screen: $id("paidScreen"),
    close1: $id("closePaidBtn"),
    close2: $id("closePaidBtn2"),

    amount: $id("paidAmount"),
    time: $id("paidTime"),
    code: $id("paidCode"),
    name: $id("paidName"),
    via: $id("paidVia"),
    voucher: $id("paidVoucher"),

    canvas: $id("paidWmCanvas"),
    trxMini: $id("paidTrxMini"),
  };

  if (!el.screen) {
    console.warn("[paid.js] #paidScreen ga ketemu. Cek index.html.");
    return;
  }

  const rupiah = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");

  function fmtWIB(iso) {
    try {
      const d = iso ? new Date(iso) : new Date();
      return d.toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "-";
    }
  }

  function voucherLabel(v) {
    const s = String(v || "").trim();
    return s ? s : "—";
  }

  // ===== seeded random (stable per transaksi) =====
  function seededRand(seedStr) {
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h += 0x6d2b79f5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const WM = {
    COUNT: 6,
    ALPHA_MIN: 0.1,
    ALPHA_MAX: 0.18,
    SIZE_MIN: 42,
    SIZE_MAX: 64,
    LINES_ALPHA: 0.04,
  };

  const wmLogo = new Image();
  wmLogo.src = "./img/logo.png";

  let lastSeed = "";
  let drawQueued = false;
  let pendingArgs = null;

  function openUI() {
    el.screen.classList.add("is-open");
    el.screen.setAttribute("aria-hidden", "false");
  }

  function closeUI() {
    el.screen.classList.remove("is-open");
    el.screen.setAttribute("aria-hidden", "true");
  }

  function drawWatermark({ idTransaksi, paidAt }) {
    const c = el.canvas;
    if (!c) return;

    const rect = c.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);

    const cssW = Math.max(320, rect.width);
    const cssH = Math.max(180, rect.height);

    c.width = Math.floor(cssW * dpr);
    c.height = Math.floor(cssH * dpr);

    const ctx = c.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const seed = String(idTransaksi || "LEVPAY") + "|" + String(paidAt || "");
    const rnd = seededRand(seed);

    // diagonal micro lines
    ctx.save();
    ctx.globalAlpha = WM.LINES_ALPHA;
    ctx.strokeStyle = "rgba(255,255,255,1)";
    ctx.lineWidth = 1;
    for (let i = -cssH; i < cssW + cssH; i += 30) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + cssH, cssH);
      ctx.stroke();
    }
    ctx.restore();

    // logo stamps
    if (wmLogo.complete) {
      for (let i = 0; i < WM.COUNT; i++) {
        const x = 18 + rnd() * (cssW - 36);
        const y = 18 + rnd() * (cssH - 36);
        const size = WM.SIZE_MIN + rnd() * (WM.SIZE_MAX - WM.SIZE_MIN);
        const rot = rnd() * 1.2 - 0.6;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);

        ctx.globalAlpha = WM.ALPHA_MIN + rnd() * (WM.ALPHA_MAX - WM.ALPHA_MIN);
        ctx.filter = "brightness(1.1) contrast(1.05) saturate(1.05)";
        ctx.shadowColor = "rgba(34,197,94,.25)";
        ctx.shadowBlur = 14;

        ctx.drawImage(wmLogo, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }

    // ✅ FIX: jangan tulis ID trx di watermark canvas (biar ga double)
    // (ID udah ada di kotak + di bawah QRIS overlay)
  }

  function scheduleDraw(args) {
    pendingArgs = args;
    if (drawQueued) return;
    drawQueued = true;

    requestAnimationFrame(() => {
      drawQueued = false;
      if (!el.screen.classList.contains("is-open")) return;
      if (!pendingArgs) return;

      const { idTransaksi, paidAt } = pendingArgs;
      const seed = String(idTransaksi || "") + "|" + String(paidAt || "");
      if (seed && seed === lastSeed) return;

      lastSeed = seed;
      drawWatermark({ idTransaksi, paidAt });
    });
  }

  function show(payload = {}) {
    const idTransaksi =
      payload.idTransaksi || payload.id || payload.trxId || payload.transactionId || "—";

    const amountFinal = payload.amountFinal ?? payload.amount ?? payload.total ?? null;

    const paidVia =
      payload.paidVia || payload.via || payload.channel || payload.method || "UNKNOWN";

    const payerName =
      payload.payerName ||
      payload.accountName ||
      payload.customerName ||
      payload.paidName ||
      payload.nama ||
      payload.brand_name ||
      payload.brandName ||
      payload.buyer_reff ||
      payload.buyerReff ||
      "—";

    const voucher = voucherLabel(payload.voucher || payload.voucherCode || "");
    const paidAt = payload.paidAt || payload.paid_at || null;

    openUI();

    if (el.code) el.code.textContent = String(idTransaksi || "—");
    if (el.amount) el.amount.textContent = amountFinal != null ? rupiah(amountFinal) : "—";
    if (el.time) el.time.textContent = paidAt ? fmtWIB(paidAt) : fmtWIB();

    if (el.via) el.via.textContent = String(paidVia || "UNKNOWN").toUpperCase();
    if (el.name) el.name.textContent = String(payerName || "—");
    if (el.voucher) el.voucher.textContent = voucher;

    // ID kecil di bawah QRIS
    if (el.trxMini) el.trxMini.textContent = String(idTransaksi || "—");

    scheduleDraw({ idTransaksi, paidAt });
  }

  el.close1?.addEventListener("click", closeUI);
  el.close2?.addEventListener("click", closeUI);

  el.screen?.addEventListener("click", (e) => {
    if (e.target === el.screen || e.target?.classList?.contains("paid__backdrop")) closeUI();
  });

  wmLogo.onload = () => {
    if (el.screen?.classList?.contains("is-open")) {
      const id = el.code?.textContent || "—";
      scheduleDraw({ idTransaksi: id, paidAt: null });
    }
  };

  window.LevPayPaid = { show, hide: closeUI, open: show, close: closeUI };
})();