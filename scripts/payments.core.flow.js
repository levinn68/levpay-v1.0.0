// scripts/payments.core.flow.js (FINAL LOCK AMOUNT)
// FIX: Nominal selalu harga sebelum diskon (LOCK dari input)
// Diskon = Nominal - TotalBayar
// TotalBayar = amountFinal (pricing) / fallback aman
// Promo/voucher tetap stabil pas polling

(() => {
  const API = window.LevPayAPI;

  if (!API?.createQR || !API?.getStatus) {
    console.warn("[LevPayPaymentsCore] butuh api.js dulu.");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const dom = {
    amountInput: $("amountInput"),
    voucherInput: $("voucherInput"),
    dashPill: $("dashPill"),
    bottomLoader: $("bottomLoader"),

    qrSheet: $("qrSheet"),
    closeSheetBtn: $("closeSheetBtn"),
    steps: $("steps"),
    step1: $("step1"),
    step2: $("step2"),
    step3: $("step3"),
    qrWrap: $("qrWrap"),
    qrCard: $("qrCard"),

    qrImg: $("qrImg"),
    qr_id: $("qr_id"),
    qr_amt: $("qr_amt"),
    qr_disc: $("qr_disc"),
    qr_final: $("qr_final"),
    qr_applied: $("qr_applied"),
    qr_exp: $("qr_exp"),
    liveStatus: $("liveStatus"),
    liveText: $("liveText"),
    countdown: $("countdown"),

    cancelQrBtn: $("cancelQrBtn"),
    copyQrIdBtn: $("copyQrIdBtn"),
    downloadQrBtn: $("downloadQrBtn"),
    createBtn: $("createBtn"),
  };

  const UI = window.LevPayPaymentsUI || {};
  const UIdom = UI.dom || {};
  const D = new Proxy(
    {},
    {
      get: (_, k) => (k in UIdom ? UIdom[k] : dom[k]),
    }
  );

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const isTerminal = (s) => {
    const st = String(s || "").toLowerCase();
    return ["paid", "expired", "cancelled", "canceled", "failed"].includes(st);
  };

  const normalizeTx = (tx) => {
    if (!tx) return null;
    const idTransaksi = tx.idTransaksi ?? tx.idtransaksi ?? tx.id ?? tx.trxId ?? null;
    if (!idTransaksi) return null;
    return {
      ...tx,
      idTransaksi: String(idTransaksi),
      status: String(tx.status || "pending").toLowerCase(),
    };
  };

  const rupiah = (n) => {
    const x = Number(n || 0);
    if (!Number.isFinite(x)) return "Rp 0";
    return "Rp " + Math.round(x).toLocaleString("id-ID");
  };

  function mergePricing(prev, incoming) {
    const a = prev && typeof prev === "object" ? prev : {};
    const b = incoming && typeof incoming === "object" ? incoming : {};
    const out = { ...a, ...b };

    // jangan biarin null/undefined dari polling nimpain data lama
    for (const k of Object.keys(out)) {
      if (out[k] === undefined || out[k] === null) out[k] = a[k];
    }
    return out;
  }

  function normalizeApplied(applied) {
    if (!applied) return [];
    if (Array.isArray(applied)) return applied.filter(Boolean);
    if (typeof applied === "string") return applied.trim() ? [applied.trim()] : [];
    return [];
  }

  function deriveApplied(tx) {
    const pricing = tx?.pricing || {};
    const a0 = normalizeApplied(pricing.applied);
    if (a0.length) return a0;

    const a1 = normalizeApplied(tx?.applied);
    if (a1.length) return a1;

    const voucher = String(tx?.voucher || "").trim();
    if (voucher) return [{ type: "voucher", code: voucher, name: voucher }];

    return [];
  }

  function setPill(text, tone = "ready") {
    const el = D.dashPill;
    if (!el) return;
    el.textContent = text;
    el.dataset.tone = tone;
  }

  function showLoader(show) {
    const el = D.bottomLoader;
    if (!el) return;
    el.classList?.toggle("is-on", !!show);
    el.setAttribute?.("aria-hidden", show ? "false" : "true");
  }

  function disableCreate(disabled) {
    if (D.createBtn) D.createBtn.disabled = !!disabled;
  }

  function openSheet() {
    if (UI?.openSheet) return UI.openSheet({ showSteps: true });
    const s = D.qrSheet;
    if (!s) return;
    s.classList?.add("is-open");
    s.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeSheet() {
    if (UI?.closeSheet) return UI.closeSheet();
    const s = D.qrSheet;
    if (!s) return;
    s.classList?.remove("is-open");
    s.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function setSteps(active = 1) {
    const items = [D.step1, D.step2, D.step3].filter(Boolean);
    items.forEach((el, i) => {
      const n = i + 1;
      const state = n < active ? "done" : n === active ? "active" : "idle";
      el.dataset.state = state;

      el.classList.remove("is-active", "is-done");
      if (state === "active") el.classList.add("is-active");
      if (state === "done") el.classList.add("is-done");
    });
  }

  function showStepsOnly() {
    if (UI?.openSheet) UI.openSheet({ showSteps: true });
    const w = D.qrWrap;
    if (w) w.classList.add("qrWrap--hidden");

    const s = D.steps;
    if (s) {
      s.classList.remove("steps--hidden");
      s.classList.remove("is-hidden");
    }
    setSteps(1);
  }

  function revealQRHideSteps() {
    if (UI?.showQRDirect) UI.showQRDirect();
    const w = D.qrWrap;
    if (w) w.classList.remove("qrWrap--hidden");

    const s = D.steps;
    if (s) {
      s.classList.add("steps--hidden");
      s.classList.add("is-hidden");
    }
  }

  function setLive(text, mode = "pending") {
    const t = D.liveText;
    if (t) t.textContent = text || "—";
    const box = D.liveStatus;
    if (box) box.dataset.mode = mode;
    if (UI?.setStatusDot) UI.setStatusDot(mode);
  }

  // ✅ KUNCI NOMINAL: selalu harga sebelum diskon
  function setKV(tx) {
    if (!tx) return;

    if (D.qr_id) D.qr_id.textContent = tx.idTransaksi || "—";

    const pricing = tx.pricing || {};

    // ✅ Nominal di-LOCK dari input pertama
    const lockedOriginal = Number(tx._amountInput || 0);
    const amountOriginal =
      lockedOriginal > 0
        ? lockedOriginal
        : (pricing.amountOriginal ?? tx.amountOriginal ?? tx.amount ?? null);

    // Total bayar dari server (final), fallback aman
    const amountFinal =
      pricing.amountFinal ??
      tx.amountFinal ??
      (pricing.amountOriginal ?? tx.amount ?? null);

    const disc = (amountOriginal != null && amountFinal != null)
      ? Math.max(0, Number(amountOriginal) - Number(amountFinal))
      : (pricing.discountRp ?? tx.discountRp ?? 0);

    const applied = deriveApplied(tx);

    if (D.qr_amt) D.qr_amt.textContent = amountOriginal != null ? rupiah(amountOriginal) : "—";
    if (D.qr_disc) D.qr_disc.textContent = disc ? "- " + rupiah(disc) : "Rp 0";
    if (D.qr_final) D.qr_final.textContent = amountFinal != null ? rupiah(amountFinal) : "—";

    if (D.qr_applied)
      D.qr_applied.textContent =
        Array.isArray(applied) && applied.length
          ? applied.map((x) => x?.label || x?.name || x?.code || x).join(", ")
          : "—";

    const exp = tx.expiredAt || tx.expired || null;
    if (D.qr_exp) D.qr_exp.textContent = exp ? new Date(exp).toLocaleString("id-ID") : "—";
  }

  let lastQrKey = "";
  function setQRImageOnce(tx) {
    const img = D.qrImg;
    if (!img || !tx?.idTransaksi) return;

    const card = D.qrCard || img.closest?.(".qrCard");
    const urlBase =
      tx.qrPngUrl || tx.qrUrl || (API.QR_URL ? API.QR_URL(tx.idTransaksi) : "");
    if (!urlBase) return;

    const key = String(urlBase);

    if (card?.classList?.contains("is-loading") && img.complete && img.naturalWidth > 0) {
      card.classList.remove("is-loading");
    }

    if (key === lastQrKey && img.getAttribute("src")) {
      if (card?.classList?.contains("is-loading") && img.complete && img.naturalWidth > 0) {
        card.classList.remove("is-loading");
      }
      return;
    }

    lastQrKey = key;

    if (card) card.classList.add("is-loading");

    const withBust = (u) => (u.includes("?") ? u + "&" : u + "?") + "_t=" + Date.now();

    img.onload = () => {
      if (card) card.classList.remove("is-loading");
      if (UI?.popQRCard) UI.popQRCard();
    };

    img.onerror = () => {
      if (card) card.classList.remove("is-loading");
      img.src = withBust(API.QR_URL ? API.QR_URL(tx.idTransaksi) : urlBase);
    };

    img.src = urlBase.startsWith("data:image") ? urlBase : withBust(urlBase);
  }

  function dispatchTxUpdate(tx) {
    window.dispatchEvent(new CustomEvent("levpay:tx_update", { detail: { tx } }));
  }

  function dispatchTxClear() {
    window.dispatchEvent(new CustomEvent("levpay:tx_clear"));
  }

  function stopTimers(S) {
    if (S?.pollTimer) clearInterval(S.pollTimer);
    if (S?.countdownTimer) clearInterval(S.countdownTimer);
    S.pollTimer = null;
    S.countdownTimer = null;
  }

  function startCountdown(S, tx) {
    if (!S || !tx || !D.countdown) return;

    const exp = tx.expiredAt || tx.expired || null;
    const expMs = exp ? Date.parse(exp) : NaN;
    if (!Number.isFinite(expMs)) {
      D.countdown.textContent = "—";
      return;
    }

    if (S.countdownTimer) clearInterval(S.countdownTimer);

    const tick = () => {
      const left = expMs - Date.now();
      if (left <= 0) {
        D.countdown.textContent = "00:00";
        return;
      }
      const s = Math.floor(left / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, "0");
      const ss = String(s % 60).padStart(2, "0");
      D.countdown.textContent = `${mm}:${ss}`;
    };

    tick();
    S.countdownTimer = setInterval(tick, 1000);
  }

  async function safeCopy(text) {
    const v = String(text || "");
    if (!v) return false;
    try {
      await navigator.clipboard.writeText(v);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = v;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        ta.remove();
        return true;
      } catch {
        return false;
      }
    }
  }

  async function postPaidlog(payload) {
    try {
      if (typeof API?.paidlogPost === "function") {
        await API.paidlogPost({
          idTransaksi: payload?.idTransaksi,
          paidAt: payload?.paidAt,
          paidVia: payload?.paidVia,
          payerName: payload?.payerName || payload?.name || "",
          amountFinal: payload?.amountFinal ?? null,
          voucher: payload?.voucher || "",
          reference: payload?.reference || null,
          raw: payload,
        });
      }
    } catch {}
  }

  function startPoll(S, tx) {
    if (!S || !tx?.idTransaksi) return;

    stopTimers(S);
    startCountdown(S, tx);

    S.pollTimer = setInterval(async () => {
      try {
        const r = await API.getStatus(tx.idTransaksi);
        const d = r?.data ?? r;

        const status = String(d?.status || tx.status || "pending").toLowerCase();

        const mergedPricing = mergePricing(tx.pricing, d?.pricing);

        const next = {
          ...tx,
          ...d,
          idTransaksi: tx.idTransaksi,
          status,
          pricing: mergedPricing,

          // ✅ carry lock nominal
          _amountInput: tx._amountInput,

          qrPngUrl: d?.qrPngUrl ?? tx.qrPngUrl ?? null,
          qrUrl: d?.qrUrl ?? tx.qrUrl ?? null,
          voucher: String(d?.voucher ?? tx.voucher ?? "").trim(),
          expiredAt: d?.expiredAt ?? d?.expired ?? tx.expiredAt ?? tx.expired ?? null,
        };

        next.applied = deriveApplied(next);

        tx = next;
        S.tx = next;
        dispatchTxUpdate(next);

        setKV(next);
        setQRImageOnce(next);

        if (status === "pending") setLive("Menunggu pembayaran…", "pending");
        else if (status === "paid") setLive("Pembayaran diterima ✅", "paid");
        else if (status === "expired") setLive("Expired ⏳", "expired");
        else if (status === "cancelled" || status === "canceled") setLive("Dibatalkan", "cancelled");
        else setLive(String(status).toUpperCase(), "pending");

        if (!isTerminal(status)) return;

        stopTimers(S);

        if (status === "paid") {
          const Paid = window.LevPayPaid;
          const pricing = next.pricing || {};

          const amountOriginal = Number(next._amountInput || pricing.amountOriginal || next.amount || 0) || null;
          const amountFinal = pricing.amountFinal ?? next.amountFinal ?? next.amount ?? null;

          const payload = {
            idTransaksi: next.idTransaksi,
            paidAt: next.paidAt || new Date().toISOString(),
            paidVia: next.paidVia || "UNKNOWN",
            payerName: next.payerName || next.name || "",
            voucher: next.voucher || "",
            reference: next.reference || null,
            amountOriginal,
            amountFinal,
            discountRp: (amountOriginal != null && amountFinal != null)
              ? Math.max(0, Number(amountOriginal) - Number(amountFinal))
              : (pricing.discountRp ?? next.discountRp ?? null),
            applied: next.applied ?? pricing.applied ?? [],
            raw: next.raw || next,
          };

          await postPaidlog(payload);

          if (Paid?.show) Paid.show(payload);
          else if (Paid?.open) Paid.open(payload);
        }

        S.tx = null;
        dispatchTxClear();

        closeSheet();
        setPill("Siap", "ready");
        showLoader(false);
        disableCreate(false);
      } catch {}
    }, 3000);
  }

  async function createFlow(S) {
    if (!S) return;

    if (S._creating) return;
    S._creating = true;

    try {
      const existing = normalizeTx(S.tx);
      const alive = !!(existing?.idTransaksi && !isTerminal(existing.status));

      const last = window.LevPayStorage?.loadLastTx?.() || null;
      const lastNorm = normalizeTx(last);
      const aliveLast = !!(lastNorm?.idTransaksi && !isTerminal(lastNorm.status));

      if (alive || aliveLast) {
        const curTx = alive ? existing : lastNorm;

        disableCreate(true);

        const msg = "Masih ada transaksi PENDING. Selesaikan / batalkan dulu ya.";
        setPill("Masih ada PENDING", "warn");
        UI?.toast?.(msg);

        const go =
          typeof UI?.niceConfirm === "function"
            ? await UI.niceConfirm({
                title: "Transaksi masih berjalan",
                text: `${msg}\n\nBuka transaksi yang berjalan sekarang?`,
                yesText: "Buka",
                noText: "Nanti",
              })
            : window.confirm("Masih ada transaksi PENDING. Buka transaksi yang berjalan?");

        if (go) {
          S.tx = curTx;
          await resumeTx(S, curTx);
        }

        disableCreate(false);
        return;
      }

      const amountRaw = String(D.amountInput?.value || "").replace(/[^\d]/g, "");
      const amount = Number(amountRaw || 0);
      const voucher = String(D.voucherInput?.value || "").trim();

      if (!amount || amount < 1) {
        setPill("Nominal?", "warn");
        UI?.toast?.("Isi nominal dulu");
        return;
      }

      disableCreate(true);

      setPill("Proses…", "warn");
      showLoader(true);
      openSheet();
      showStepsOnly();
      setLive("Menghubungkan ke server…", "pending");

      await sleep(220);
      setSteps(2);
      setLive("Membuat QR Code…", "pending");
      await sleep(220);

      const r = await API.createQR(amount, S.deviceId, voucher);
      const d = r?.data ?? r;

      const tx0 = normalizeTx({
        ...d,
        amount,
        voucher,
        status: String(d?.status || "pending").toLowerCase(),
        qrPngUrl: d?.qrPngUrl || null,
        qrUrl: d?.qrUrl || null,
        createdAt: d?.createdAt || new Date().toISOString(),
        expiredAt: d?.expiredAt || d?.expired || null,
        pricing: d?.pricing || null,

        // ✅ lock nominal asli
        _amountInput: amount,
      });

      if (!tx0?.idTransaksi) throw new Error("create mismatch (no idTransaksi)");

      // pastiin pricing minimal ada amountFinal kalau server ngasih
      tx0.pricing = mergePricing(
        { amountOriginal: amount }, // dipake cuma kalau mau, tapi UI tetap pakai _amountInput
        tx0.pricing
      );

      tx0.applied = deriveApplied(tx0);

      S.tx = tx0;
      dispatchTxUpdate(tx0);

      setSteps(3);
      setLive("Menyiapkan tampilan…", "pending");
      await sleep(220);

      revealQRHideSteps();
      D.qrCard?.classList?.add("is-loading");
      setKV(tx0);
      setQRImageOnce(tx0);
      setLive("Menunggu pembayaran…", "pending");

      setPill("Menunggu…", "warn");
      showLoader(false);

      startPoll(S, tx0);
      startCountdown(S, tx0);
    } catch (e) {
      showLoader(false);
      setPill("Gagal", "bad");
      setLive("Gagal create QR", "failed");
      UI?.toast?.("Gagal create QR: " + (e?.message || "Failed to fetch"));
      disableCreate(false);
    } finally {
      S._creating = false;
    }
  }

  async function resumeTx(S, tx) {
    if (!S) return;
    const t0 = normalizeTx(tx);
    if (!t0?.idTransaksi) return;

    // ✅ kalau resume dari storage & ga ada lock, ambil dari pricing/amount
    if (!t0._amountInput) {
      const p = t0.pricing || {};
      const guess = p.amountOriginal ?? t0.amountOriginal ?? t0.amount ?? 0;
      t0._amountInput = Number(guess || 0) || null;
    }

    t0.pricing = mergePricing({ amountOriginal: t0._amountInput }, t0.pricing);
    t0.applied = deriveApplied(t0);

    S.tx = t0;
    dispatchTxUpdate(t0);

    disableCreate(true);

    setPill("Resume…", "warn");
    openSheet();

    revealQRHideSteps();

    D.qrCard?.classList?.add("is-loading");
    setKV(t0);
    setQRImageOnce(t0);
    setLive("Melanjutkan transaksi…", "pending");

    startPoll(S, t0);
    startCountdown(S, t0);
  }

  async function cancelCurrentTx(S) {
    if (!S) return;

    const tx = normalizeTx(S.tx);
    if (!tx?.idTransaksi) {
      closeSheet();
      return;
    }

    const ok =
      typeof UI?.niceConfirm === "function"
        ? await UI.niceConfirm({
            title: "Batalkan QR?",
            text: `Yakin mau batalin transaksi ini?\n\nID: ${tx.idTransaksi}`,
            yesText: "Batalkan",
            noText: "Tidak",
          })
        : window.confirm(`Batalkan transaksi?\n\nID: ${tx.idTransaksi}`);

    if (!ok) return;

    setPill("Batal…", "warn");
    showLoader(true);

    try {
      await API.cancelTx(tx.idTransaksi);
    } catch {}

    stopTimers(S);
    S.tx = null;
    dispatchTxClear();

    showLoader(false);
    setPill("Siap", "ready");
    setLive("Dibatalkan", "cancelled");
    closeSheet();
    disableCreate(false);
  }

  async function copyTxId(S) {
    const tx = normalizeTx(S?.tx);
    if (!tx?.idTransaksi) return;
    const ok = await safeCopy(tx.idTransaksi);
    UI?.toast?.(ok ? "ID disalin" : "Gagal copy");
  }

  function downloadQR(S) {
    const tx = normalizeTx(S?.tx);
    if (!tx?.idTransaksi) return;

    const url = tx.qrPngUrl || tx.qrUrl || (API.QR_URL ? API.QR_URL(tx.idTransaksi) : null);
    if (!url) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = `LevPay_${tx.idTransaksi}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  D.closeSheetBtn?.addEventListener("click", () => closeSheet());
  D.cancelQrBtn?.addEventListener("click", () => cancelCurrentTx(window.LevPaySession));
  D.copyQrIdBtn?.addEventListener("click", () => copyTxId(window.LevPaySession));
  D.downloadQrBtn?.addEventListener("click", () => downloadQR(window.LevPaySession));

  window.LevPayPaymentsCore = {
    isTerminal,
    normalizeTx,
    createFlow,
    resumeTx,
    cancelCurrentTx,
    copyTxId,
    downloadQR,
  };
})();