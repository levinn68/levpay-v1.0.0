// scripts/payments.core.ui.js (FINAL FIX - setStepState aman + gak crash)
(() => {
  const API = window.LevPayAPI;
  if (!API) {
    console.warn("[LevPayPayments] LevPayAPI belum ada. Pastikan scripts/api.js diload dulu.");
    return;
  }

  const $ = (q) => document.querySelector(q);

  // ========= DOM =========
  const amountInput = $("#amountInput");
  const voucherInput = $("#voucherInput");
  const createBtn = $("#createBtn");
  const cancelBtn = $("#cancelBtn");

  const qrSheet = $("#qrSheet");
  const closeSheetBtn = $("#closeSheetBtn");

  const steps = $("#steps");
  const step1 = $("#step1");
  const step2 = $("#step2");
  const step3 = $("#step3");

  const qrWrap = $("#qrWrap");
  const qrCard = $("#qrCard");
  const qrImg = $("#qrImg");

  const liveText = $("#liveText");
  const liveStatus = $("#liveStatus");
  const spinner = liveStatus?.querySelector(".spinner") || null;

  const qr_id = $("#qr_id");
  const qr_amt = $("#qr_amt");
  const qr_disc = $("#qr_disc");
  const qr_final = $("#qr_final");
  const qr_applied = $("#qr_applied");
  const qr_exp = $("#qr_exp");
  const countdownEl = $("#countdown");

  const downloadQrBtn = $("#downloadQrBtn");
  const copyQrIdBtn = $("#copyQrIdBtn");
  const cancelQrBtn = $("#cancelQrBtn");

  const paidScreen = $("#paidScreen");
  const paidTime = $("#paidTime");
  const paidCode = $("#paidCode");
  const paidOrder = $("#paidOrder");
  const closePaidBtn = $("#closePaidBtn");
  const closePaidBtn2 = $("#closePaidBtn2");

  // ========= SETTINGS =========
  const QR_ZOOM = (() => {
    const v = Number(window.LevPayQRZoom);
    if (Number.isFinite(v) && v >= 1.02 && v <= 1.25) return v;
    return 1.16;
  })();

  // ========= INLINE STYLE =========
  const styleId = "levpay-payments-inline-style";
  if (!document.getElementById(styleId)) {
    const st = document.createElement("style");
    st.id = styleId;
    st.textContent = `
      @keyframes levpayPopIn {
        0% { transform: translateY(10px) scale(.985); opacity: 0; }
        100% { transform: translateY(0) scale(1); opacity: 1; }
      }
      .levpay-pop { animation: levpayPopIn .22s ease both; }

      @keyframes levpayDot {
        0%,100% { transform: scale(1); opacity: .75; }
        50% { transform: scale(1.22); opacity: 1; }
      }
      .levpay-dot{
        width:10px;height:10px;border-radius:999px;
        display:inline-block;
        animation: levpayDot .9s ease-in-out infinite;
        background: rgba(255,255,255,.55);
      }
      .levpay-dot.is-pending{ background: rgba(249,115,22,.95); }
      .levpay-dot.is-paid{ background: rgba(34,197,94,.95); }
      .levpay-dot.is-expired{ background: rgba(148,163,184,.95); }
      .levpay-dot.is-cancelled{ background: rgba(239,68,68,.95); }
      .levpay-dot.is-failed{ background: rgba(239,68,68,.95); }

      #liveStatus.is-pending{ color: rgba(249,115,22,.95); }
      #liveStatus.is-paid{ color: rgba(34,197,94,.95); }
      #liveStatus.is-expired{ color: rgba(148,163,184,.95); }
      #liveStatus.is-cancelled{ color: rgba(239,68,68,.95); }
      #liveStatus.is-failed{ color: rgba(239,68,68,.95); }

      #txBarStatus.is-pending{ background: rgba(249,115,22,.14); border-color: rgba(249,115,22,.35); }
      #txBarStatus.is-paid{ background: rgba(34,197,94,.14); border-color: rgba(34,197,94,.35); }
      #txBarStatus.is-expired{ background: rgba(148,163,184,.14); border-color: rgba(148,163,184,.35); }
      #txBarStatus.is-cancelled{ background: rgba(239,68,68,.14); border-color: rgba(239,68,68,.35); }
      #txBarStatus.is-failed{ background: rgba(239,68,68,.14); border-color: rgba(239,68,68,.35); }

      /* ✅ QR crop zoom */
      #qrImg{
        transform: scale(${QR_ZOOM});
        transform-origin: center;
        display:block;
        will-change: transform;
      }
      .qrCard__qr{ overflow:hidden; }

      /* ✅ Sheet fit no-scroll */
      #qrSheet .sheet__panel{
        max-height: calc(100dvh - 18px - env(safe-area-inset-bottom));
        overflow: hidden !important;
      }
      #qrSheet .sheet__head{ padding: 12px 14px 8px; }
      #qrSheet .qrWrap{ padding: 0 14px 12px; }
      #qrSheet .qrMeta{ padding: 10px 14px 12px; gap: 8px; }
      #qrSheet .btnRow{ margin-top: 2px; }
      #qrSheet .countdown{ margin-top: 6px; padding: 10px 12px; }
      #qrSheet .qrCard__qr{ padding: 12px !important; }
      #qrSheet .qrCard__qr img{
        width: min(360px, 86vw);
        max-height: 42dvh;
        height: auto;
      }

      /* confirm sheet */
      #confirmSheet.sheet--mini .sheet__panel--mini { width: min(520px, 94vw); }
      #confirmText { white-space: pre-line; }
    `;
    document.head.appendChild(st);
  }

  // ========= UTIL =========
  const digitsOnly = (s) => String(s || "").replace(/[^\d]/g, "");
  const rupiah = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");
  const isTerminal = (st) =>
    ["paid", "expired", "cancelled", "failed"].includes(String(st || "").toLowerCase());

  function parseISO(t) {
    const ms = Date.parse(t);
    return Number.isFinite(ms) ? ms : NaN;
  }

  function wibExpTime(expiredAtISO) {
    const ms = parseISO(expiredAtISO);
    if (!Number.isFinite(ms)) return "—";
    return (
      new Date(ms).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    );
  }

  function secondsToMMSS(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  // ✅ FIX: bisa nerima (el) atau (angka 1/2/3)
  function setStepState(elOrN, state) {
    let el = elOrN;

    if (typeof elOrN === "number") el = document.getElementById(`step${elOrN}`);
    else if (typeof elOrN === "string") el = document.getElementById(elOrN) || document.querySelector(elOrN);

    if (!el || !el.classList) return;

    el.classList.remove("is-active", "is-done");
    if (state === "active") el.classList.add("is-active");
    if (state === "done") el.classList.add("is-done");
  }

  // ========= EVENTS =========
  function pushTxUpdate(tx) {
    window.dispatchEvent(new CustomEvent("levpay:tx_update", { detail: { tx } }));
  }
  function pushTxClear() {
    window.dispatchEvent(new CustomEvent("levpay:tx_clear", { detail: {} }));
  }

  // ========= SHEET / UI =========
  function openSheet({ showSteps = true } = {}) {
    if (!qrSheet) return;

    qrSheet.classList.add("is-open");
    qrSheet.setAttribute("aria-hidden", "false");

    if (steps) {
      steps.classList.toggle("steps--hidden", !showSteps);
      steps.classList.toggle("is-hidden", !showSteps);
    }

    if (qrWrap) qrWrap.classList.toggle("qrWrap--hidden", showSteps);
    if (qrCard) qrCard.classList.add("is-loading");

    setStepState(step1, showSteps ? "active" : null);
    setStepState(step2, null);
    setStepState(step3, null);

    if (liveText) liveText.textContent = "Menunggu pembayaran…";
    setStatusDot("pending");
  }

  function closeSheet() {
    if (!qrSheet) return;
    qrSheet.classList.remove("is-open");
    qrSheet.setAttribute("aria-hidden", "true");
  }

  function showQRDirect() {
    if (steps) {
      steps.classList.add("steps--hidden");
      steps.classList.add("is-hidden");
    }
    if (qrWrap) qrWrap.classList.remove("qrWrap--hidden");
  }

  function popQRCard() {
    if (!qrCard) return;
    qrCard.classList.remove("levpay-pop");
    void qrCard.offsetWidth;
    qrCard.classList.add("levpay-pop");
  }

  // ========= CONFIRM =========
  function niceConfirm({ title, text, yesText = "Oke", noText = "Batal" }) {
    // kalau user udah punya #confirmSheet di HTML, gak bikin baru
    const sheet = $("#confirmSheet");
    const t = $("#confirmTitle");
    const d = $("#confirmText");
    const x = $("#confirmClose");
    const no = $("#confirmNo");
    const yes = $("#confirmYes");

    if (!sheet || !t || !d || !no || !yes) return Promise.resolve(window.confirm(text || "Yakin?"));

    t.textContent = title || "Konfirmasi";
    d.textContent = text || "—";
    yes.textContent = yesText;
    no.textContent = noText;

    return new Promise((resolve) => {
      const close = () => {
        sheet.classList.remove("is-open");
        sheet.setAttribute("aria-hidden", "true");
      };
      const open = () => {
        sheet.classList.add("is-open");
        sheet.setAttribute("aria-hidden", "false");
      };

      const cleanup = () => {
        yes.removeEventListener("click", onYes);
        no.removeEventListener("click", onNo);
        x?.removeEventListener("click", onNo);
        sheet.removeEventListener("click", onBackdrop);
      };

      const onYes = () => { cleanup(); close(); resolve(true); };
      const onNo = () => { cleanup(); close(); resolve(false); };
      const onBackdrop = (e) => { if (e.target === sheet) onNo(); };

      yes.addEventListener("click", onYes);
      no.addEventListener("click", onNo);
      x?.addEventListener("click", onNo);
      sheet.addEventListener("click", onBackdrop);

      open();
    });
  }

  // ========= STATUS =========
  function setStatusDot(status) {
    const s = String(status || "pending").toLowerCase();

    if (spinner) {
      spinner.className = "levpay-dot";
      spinner.classList.remove("is-pending", "is-paid", "is-expired", "is-cancelled", "is-failed");
      spinner.classList.add(`is-${s}`);
      spinner.style.border = "none";
    }

    if (liveStatus) {
      liveStatus.classList.remove("is-pending", "is-paid", "is-expired", "is-cancelled", "is-failed");
      liveStatus.classList.add(`is-${s}`);
    }

    const pill = $("#txBarStatus");
    if (pill) {
      pill.classList.remove("is-pending", "is-paid", "is-expired", "is-cancelled", "is-failed");
      pill.classList.add(`is-${s}`);
    }

    if (!liveText) return;
    if (s === "paid") liveText.textContent = "Pembayaran berhasil ✅";
    else if (s === "expired") liveText.textContent = "QR expired ⏳";
    else if (s === "cancelled") liveText.textContent = "QR dibatalkan ❌";
    else if (s === "failed") liveText.textContent = "Gagal, coba lagi";
    else liveText.textContent = "Menunggu pembayaran…";
  }

  // ========= RENDER =========
  function renderTxMeta(tx) {
    if (!tx) return;

    if (qr_id) qr_id.textContent = tx.idTransaksi || "—";

    const pricing = tx.pricing || {};
    const amountOriginal = Number(pricing.amountOriginal ?? tx.amount ?? 0);
    const amountFinal = Number(pricing.amountFinal ?? tx.amount ?? amountOriginal);
    const discountRp = Number(pricing.discountRp ?? Math.max(0, amountOriginal - amountFinal));
    const applied = Array.isArray(pricing.applied) ? pricing.applied : [];

    if (qr_amt) qr_amt.textContent = rupiah(amountOriginal);
    if (qr_disc) qr_disc.textContent = rupiah(discountRp);
    if (qr_final) qr_final.textContent = rupiah(amountFinal);

    if (qr_applied) {
      if (!applied.length) qr_applied.textContent = "—";
      else qr_applied.textContent = applied.map((x) => x?.name || x?.type).filter(Boolean).join(", ");
    }

    if (qr_exp) qr_exp.textContent = tx.expiredAt ? wibExpTime(tx.expiredAt) : "—";
  }

  function renderQRImage(tx) {
    if (!qrImg || !tx?.idTransaksi) return;

    const id = tx.idTransaksi;
    const src = tx.qrPngUrl || tx.qrUrl || API.QR_URL(id);

    qrCard?.classList.add("is-loading");

    let retried = false;

    const setSrc = (u) => {
      const url = u + (String(u).includes("?") ? "&" : "?") + "_t=" + Date.now();
      qrImg.src = url;
    };

    qrImg.onload = () => {
      qrCard?.classList.remove("is-loading");
      popQRCard();
    };

    qrImg.onerror = () => {
      if (retried) {
        qrCard?.classList.remove("is-loading");
        return;
      }
      retried = true;
      setSrc(API.QR_URL(id));
    };

    setSrc(src);
  }

  function closePaidUI() {
    if (!paidScreen) return;
    paidScreen.classList.remove("is-open");
    paidScreen.setAttribute("aria-hidden", "true");
  }

  // ========= EXPORT =========
  window.LevPayPaymentsUI = {
    $,
    dom: {
      amountInput, voucherInput,
      createBtn, cancelBtn,
      qrSheet, closeSheetBtn,
      steps, step1, step2, step3,
      qrWrap, qrCard, qrImg,
      liveText, liveStatus, spinner,
      qr_id, qr_amt, qr_disc, qr_final, qr_applied, qr_exp, countdownEl,
      downloadQrBtn, copyQrIdBtn, cancelQrBtn,
      paidScreen, paidTime, paidCode, paidOrder, closePaidBtn, closePaidBtn2,
    },
    digitsOnly, rupiah,
    parseISO, wibExpTime, secondsToMMSS,
    isTerminal,
    setStepState,
    pushTxUpdate, pushTxClear,
    openSheet, closeSheet, showQRDirect,
    setStatusDot,
    renderTxMeta, renderQRImage,
    popQRCard,
    niceConfirm,
    closePaidUI,
  };
})();