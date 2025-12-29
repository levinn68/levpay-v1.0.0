// scripts/app.js
(() => {
  const UI = window.LevPayUI || {};
  const $ = UI.$ || ((q) => document.querySelector(q));

  const toggleMobileMenu = UI.toggleMobileMenu || (() => {});
  const closeMobileMenu = UI.closeMobileMenu || (() => {});
  const scrollToHash = UI.scrollToHash || (() => {});
  const setActiveNavByScroll = UI.setActiveNavByScroll || (() => {});

  const state = {
    tx: null,
    pollTimer: null,
    countdownTimer: null,
    bgPollTimer: null,
    deviceId: null,
    presets: [1000, 2000, 5000, 10000, 20000],
  };

  const LAST_TX_KEY = "levpay_last_tx";

  // ===== helper unwrap status response (axios/fetch/wrapper) =====
  function unwrapResp(resp) {
    const a = resp?.data ?? resp;
    const b = a?.data ?? a;
    return b || {};
  }

  function saveLastTx(tx) {
    if (!tx?.idTransaksi) return;
    try {
      localStorage.setItem(
        LAST_TX_KEY,
        JSON.stringify({
          idTransaksi: tx.idTransaksi,
          amount: tx.amount,
          createdAt: tx.createdAt,
          expired: tx.expired || tx.expiredAt || null,
          qrUrl: tx.qrUrl,
          voucher: tx.voucher || "",
          pricing: tx.pricing || null,
          status: tx.status || "pending",
        })
      );
    } catch {}
  }

  function loadLastTx() {
    try {
      const raw = localStorage.getItem(LAST_TX_KEY);
      if (!raw) return null;
      const tx = JSON.parse(raw);
      if (!tx?.idTransaksi) return null;
      return tx;
    } catch {
      return null;
    }
  }

  function clearLastTx() {
    try {
      localStorage.removeItem(LAST_TX_KEY);
    } catch {}
  }

  window.LevPayStorage = window.LevPayStorage || {};
  window.LevPayStorage.saveLastTx = saveLastTx;
  window.LevPayStorage.loadLastTx = loadLastTx;
  window.LevPayStorage.clearLastTx = clearLastTx;

  // ===== PAID SEEN GUARD (anti paid UI kebuka ulang otomatis) =====
  // - dipakai buat AUTO POPUP dari background poll (txBar)
  // - TIDAK ngeblok manual open dari history (itu urusan tx.inject.js)
  const PAID_SEEN_KEY = "levpay_paid_seen_v1";

  function loadPaidSeen() {
    try {
      const raw = localStorage.getItem(PAID_SEEN_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function savePaidSeen(set) {
    try {
      // cap biar ga bloat (200 trx terakhir)
      localStorage.setItem(PAID_SEEN_KEY, JSON.stringify(Array.from(set).slice(0, 200)));
    } catch {}
  }

  function hasPaidSeen(id) {
    if (!id) return false;
    const set = loadPaidSeen();
    return set.has(String(id));
  }

  function markPaidSeen(id) {
    if (!id) return;
    const set = loadPaidSeen();
    set.add(String(id));
    savePaidSeen(set);
  }

  // ===== TX BAR =====
  const txBar = $("#txBar");
  const txBarId = $("#txBarId");
  const txBarStatus = $("#txBarStatus");

  function showTxBar(tx) {
    if (!txBar) return;
    txBar.setAttribute("aria-hidden", "false");
    if (txBarId) txBarId.textContent = tx?.idTransaksi || "—";
    if (txBarStatus) txBarStatus.textContent = String(tx?.status || "pending").toUpperCase();
  }

  function hideTxBar() {
    if (!txBar) return;
    txBar.setAttribute("aria-hidden", "true");
  }

  function isTerminal(s) {
    const st = String(s || "").toLowerCase();
    return ["paid", "expired", "cancelled", "canceled", "failed"].includes(st);
  }

  function stopBgPoll() {
    if (state.bgPollTimer) {
      clearInterval(state.bgPollTimer);
      state.bgPollTimer = null;
    }
  }

  // ===== background polling (buat txBar + auto paid UI) =====
  function startBgPoll() {
    const api = window.LevPayAPI;
    if (!api?.getStatus) return;
    if (!state?.tx?.idTransaksi) return;

    stopBgPoll();

    state.bgPollTimer = setInterval(async () => {
      if (!state?.tx?.idTransaksi) return;

      // expired locally? clear
      const exp = state.tx.expired || state.tx.expiredAt;
      if (exp && Date.now() > Date.parse(exp)) {
        state.tx.status = "expired";
        showTxBar(state.tx);
        state.tx = null;
        hideTxBar();
        clearLastTx();
        stopBgPoll();
        return;
      }

      try {
        const r = await api.getStatus(state.tx.idTransaksi);
        const d = unwrapResp(r);

        const status = String(d?.status || "pending").toLowerCase();

        // sync tx data dari server biar pricing/voucher ikut kebawa
        state.tx = {
          ...state.tx,
          status,
          reference: d?.reference ?? state.tx.reference ?? null,
          expired: d?.expiredAt ?? d?.expired ?? state.tx.expired ?? state.tx.expiredAt ?? null,
          expiredAt: d?.expiredAt ?? state.tx.expiredAt ?? null,
          paidAt: d?.paidAt ?? state.tx.paidAt ?? null,
          paidVia: d?.paidVia ?? state.tx.paidVia ?? null,
          voucher: d?.voucher ?? state.tx.voucher ?? "",
          applied: d?.applied ?? state.tx.applied ?? [],
          pricing: d?.pricing ?? state.tx.pricing ?? null,
          amountOriginal: d?.amountOriginal ?? state.tx.amountOriginal ?? null,
          amountFinal: d?.amountFinal ?? state.tx.amountFinal ?? null,
          discountRp: d?.discountRp ?? state.tx.discountRp ?? null,
          // optional: brand_name / buyer_reff kalo backend ngirim
          payerName:
            d?.payerName ||
            d?.accountName ||
            d?.customerName ||
            d?.paidName ||
            d?.nama ||
            d?.brand_name ||
            d?.brandName ||
            d?.buyer_reff ||
            d?.buyerReff ||
            state.tx.payerName ||
            "",
        };

        showTxBar(state.tx);
        saveLastTx(state.tx);

        if (!isTerminal(status)) return;

        // ✅ kalau PAID: tampilkan paid UI cuma SEKALI per idTransaksi (AUTO)
        if (status === "paid") {
          const Paid = window.LevPayPaid;
          const trxId = d?.idTransaksi || state.tx.idTransaksi;

          if (!hasPaidSeen(trxId)) {
            const pricing = d?.pricing || {};

            const payload = {
              idTransaksi: trxId,
              paidAt: d?.paidAt || state.tx.paidAt || new Date().toISOString(),
              paidVia: d?.paidVia || state.tx.paidVia || "UNKNOWN",

              amountOriginal: d?.amountOriginal ?? pricing.amountOriginal ?? state.tx.amountOriginal ?? null,
              amountFinal: d?.amountFinal ?? pricing.amountFinal ?? d?.amount ?? state.tx.amountFinal ?? null,
              discountRp: d?.discountRp ?? pricing.discountRp ?? state.tx.discountRp ?? 0,

              voucher: d?.voucher ?? state.tx.voucher ?? null,
              applied: pricing.applied ?? d?.applied ?? state.tx.applied ?? [],
              reference: d?.reference ?? state.tx.reference ?? null,

              payerName:
                d?.payerName ||
                d?.accountName ||
                d?.customerName ||
                d?.paidName ||
                d?.nama ||
                d?.brand_name ||
                d?.brandName ||
                d?.buyer_reff ||
                d?.buyerReff ||
                "",
            };

            markPaidSeen(trxId);

            if (Paid?.show) Paid.show(payload);
            else if (Paid?.open) Paid.open(payload);
          }
        }

        // clear txBar & storage
        state.tx = null;
        hideTxBar();
        clearLastTx();
        stopBgPoll();
      } catch {
        // silent (txBar tetep ada)
      }
    }, 3000);
  }

  function init() {
    const y = $("#year");
    if (y) y.textContent = String(new Date().getFullYear());

    // deviceId persistent
    state.deviceId =
      window.LevPayStorage?.getOrCreateDeviceId?.() ||
      (() => {
        const key = "levpay_device_id";
        let id = localStorage.getItem(key);
        if (id) return id;
        id = "dev_" + Math.random().toString(16).slice(2) + "_" + Date.now().toString(16);
        localStorage.setItem(key, id);
        return id;
      })();

    $("#burgerBtn")?.addEventListener("click", toggleMobileMenu);

    document.addEventListener("click", (e) => {
      const a = e.target.closest("[data-nav]");
      if (!a) return;
      e.preventDefault();
      closeMobileMenu();
      scrollToHash(a.getAttribute("href") || "#home");
    });

    window.addEventListener("scroll", setActiveNavByScroll);
    setActiveNavByScroll();

    window.LevPayPresets?.initPresets?.(state);
    window.LevPayPayments?.bindPaymentUI?.(state);
    window.LevPayFAQ?.renderFAQ?.();

    // resume txBar
    const last = loadLastTx();
    if (last?.idTransaksi) {
      state.tx = { ...last, status: last.status || "pending" };
      showTxBar(state.tx);
      startBgPoll();
    } else {
      hideTxBar();
    }

    // tap txBar -> buka sheet QR
    txBar?.addEventListener("click", () => {
      if (!state?.tx?.idTransaksi) return;
      window.LevPayPayments?.resumeTx?.(state, state.tx);
    });

    // updates dari flow (levpay:tx_update)
    window.addEventListener("levpay:tx_update", (e) => {
      const tx = e?.detail?.tx;
      if (!tx?.idTransaksi) return;
      state.tx = tx;
      showTxBar(tx);
      saveLastTx(tx);
      startBgPoll();
    });

    window.addEventListener("levpay:tx_clear", () => {
      state.tx = null;
      hideTxBar();
      clearLastTx();
      stopBgPoll();
    });
  }

  init();
})();