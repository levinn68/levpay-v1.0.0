// scripts/api.js
(() => {
  // ✅ override dari index.html:
  // window.LevPayAPIBase = "https://levpay-api.vercel.app"
  // window.LevPayAdminKey = "...."  (optional)

  const API_BASE = String(window.LevPayAPIBase || "https://levpay-api.vercel.app").replace(/\/+$/, "");
  const ORKUT_URL = `${API_BASE}/api/orkut`;

  const CREATE_URL = `${ORKUT_URL}?action=createqr`;
  const STATUS_URL = (id) => `${ORKUT_URL}?action=status&idTransaksi=${encodeURIComponent(id)}`;
  const CANCEL_URL = `${ORKUT_URL}?action=cancel`;
  const QR_URL = (id) => `${ORKUT_URL}?action=qr&idTransaksi=${encodeURIComponent(id)}`;

  // ✅ paidlog global
  const PAIDLOG_URL = `${API_BASE}/api/paidlog`;
  const PAIDLOG_LIST_URL = ({ limit = 10, q = "" } = {}) =>
    `${PAIDLOG_URL}?limit=${encodeURIComponent(limit)}&q=${encodeURIComponent(q || "")}`;

  // ⚠️ jangan hardcode admin key di client (bisa bocor)
  const ADMIN_KEY = String(window.LevPayAdminKey || "").trim();

  const IS_HTTPS_PAGE =
    typeof location !== "undefined" && String(location.protocol || "").toLowerCase() === "https:";

  function withTimeout(ms = 15000) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), ms);
    return { signal: controller.signal, done: () => clearTimeout(t) };
  }

  async function readJson(res) {
    const txt = await res.text();
    try {
      return JSON.parse(txt);
    } catch {
      return { raw: txt };
    }
  }

  // ✅ unwrap: {success:true,data:{...}} OR {data:{...}} OR direct obj
  function unwrap(resp) {
    const a = resp?.data ?? resp;
    const b = a?.data ?? a;
    return b || {};
  }

  const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);

  function normalizePricing(d, fallbackAmountOriginal = 0) {
    const pricing = d?.pricing || {};
    const amountOriginal = num(pricing.amountOriginal ?? d?.amountOriginal ?? fallbackAmountOriginal, 0);
    const amountFinal = num(pricing.amountFinal ?? d?.amountFinal ?? d?.amount, amountOriginal);
    const discountRp = Math.max(
      0,
      num(pricing.discountRp ?? d?.discountRp, Math.max(0, amountOriginal - amountFinal))
    );
    const applied = Array.isArray(pricing.applied ?? d?.applied) ? (pricing.applied ?? d?.applied) : [];
    return { amountOriginal, amountFinal, discountRp, applied };
  }

  function adminHeader() {
    return ADMIN_KEY ? { "X-Admin-Key": ADMIN_KEY } : {};
  }

  // ✅ Hindarin mixed-content: kalau page https tapi QR url http:// -> pakai proxy /api/orkut?action=qr
  function safeQrUrl(idTransaksi, candidateUrl) {
    if (!candidateUrl) return QR_URL(idTransaksi);
    const u = String(candidateUrl);
    if (IS_HTTPS_PAGE && /^http:\/\//i.test(u)) return QR_URL(idTransaksi);
    return u;
  }

  // =========================
  // ORKUT (QR Flow)
  // =========================
  async function createQR(amount, deviceId, voucher, theme = "theme2") {
    const { signal, done } = withTimeout(20000);
    try {
      const res = await fetch(CREATE_URL, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          ...adminHeader(),
        },
        body: JSON.stringify({
          amount: Number(amount),
          deviceId: String(deviceId || "").trim(),
          voucher: String(voucher || "").trim(),
          vouccer: String(voucher || "").trim(), // fallback typo backend (biar aman)
          theme: theme === "theme1" ? "theme1" : "theme2",
        }),
        signal,
      });

      const raw = await readJson(res);
      if (!res.ok) throw new Error(raw?.error || raw?.message || `HTTP ${res.status}`);

      const d = unwrap(raw);

      const idTransaksi =
        d?.idTransaksi ?? d?.idtransaksi ?? d?.transactionId ?? d?.trxId ?? d?.id;
      if (!idTransaksi) throw new Error("create schema mismatch (missing idTransaksi)");

      const createdAt = d?.createdAt || new Date().toISOString();
      const expiredAt = d?.expiredAt || d?.expired || null;

      // ✅ backend baru ngasih: qrUrl (proxy https) + qrVpsUrl (http)
      const serverQrUrl = d?.qrUrl || null; // biasanya aman (https proxy)
      const serverQrPngUrl = d?.qrPngUrl || d?.qrVpsUrl || null; // bisa http

      const qrUrl = safeQrUrl(idTransaksi, serverQrUrl || serverQrPngUrl || null);

      // simpen qrPngUrl hanya kalau aman di https page
      const qrPngUrl = IS_HTTPS_PAGE && /^http:\/\//i.test(String(serverQrPngUrl || "")) ? null : serverQrPngUrl;

      const pricing = normalizePricing(d, Number(amount));

      return {
        success: true,
        data: {
          ...d,
          idTransaksi,
          createdAt,
          expiredAt,
          qrPngUrl,
          qrUrl,
          pricing,
        },
      };
    } catch (e) {
      if (String(e?.name) === "AbortError") {
        throw new Error("Timeout createQR (koneksi lambat / server delay)");
      }
      throw e;
    } finally {
      done();
    }
  }

  async function getStatus(idTransaksi) {
    const { signal, done } = withTimeout(12000);
    try {
      const res = await fetch(STATUS_URL(idTransaksi), {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        headers: { ...adminHeader() },
        signal,
      });

      const raw = await readJson(res);
      if (!res.ok) throw new Error(raw?.error || raw?.message || `HTTP ${res.status}`);

      const d = unwrap(raw);
      const pricing = normalizePricing(d, d?.amountOriginal ?? d?.amount ?? 0);

      const serverQrUrl = d?.qrUrl || null;
      const serverQrPngUrl = d?.qrPngUrl || d?.qrVpsUrl || null;

      const qrUrl = safeQrUrl(idTransaksi, serverQrUrl || serverQrPngUrl || null);
      const qrPngUrl = IS_HTTPS_PAGE && /^http:\/\//i.test(String(serverQrPngUrl || "")) ? null : serverQrPngUrl;

      return {
        success: true,
        data: { ...d, qrPngUrl, qrUrl, pricing },
      };
    } catch (e) {
      if (String(e?.name) === "AbortError") throw new Error("Timeout getStatus");
      throw e;
    } finally {
      done();
    }
  }

  async function cancelTx(idTransaksi) {
    const { signal, done } = withTimeout(12000);
    try {
      const res = await fetch(CANCEL_URL, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          ...adminHeader(),
        },
        body: JSON.stringify({ idTransaksi }),
        signal,
      });

      const raw = await readJson(res);
      if (!res.ok) throw new Error(raw?.error || raw?.message || `HTTP ${res.status}`);
      return raw;
    } catch (e) {
      if (String(e?.name) === "AbortError") throw new Error("Timeout cancelTx");
      throw e;
    } finally {
      done();
    }
  }

  // =========================
  // PAIDLOG (Global Paid History)
  // =========================
  async function paidlogPing() {
    const { signal, done } = withTimeout(8000);
    try {
      const res = await fetch(`${PAIDLOG_URL}?ping=1`, {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        headers: { ...adminHeader() },
        signal,
      });

      const raw = await readJson(res);
      if (!res.ok) throw new Error(raw?.error || raw?.message || `HTTP ${res.status}`);
      return raw;
    } finally {
      done();
    }
  }

  async function paidlogList({ limit = 10, q = "" } = {}) {
    const { signal, done } = withTimeout(12000);
    try {
      const res = await fetch(PAIDLOG_LIST_URL({ limit, q }), {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        headers: { ...adminHeader() },
        signal,
      });

      const raw = await readJson(res);
      if (!res.ok) throw new Error(raw?.error || raw?.message || `HTTP ${res.status}`);
      return raw; // {success:true,data:[...]}
    } catch (e) {
      if (String(e?.name) === "AbortError") throw new Error("Timeout paidlogList");
      throw e;
    } finally {
      done();
    }
  }

  async function paidlogPost(payload = {}) {
    const { signal, done } = withTimeout(12000);
    try {
      const body = {
        idTransaksi: payload.idTransaksi,
        paidAt: payload.paidAt,
        paidVia: payload.paidVia,
        payerName: payload.payerName,
        amountFinal: payload.amountFinal,
        voucher: payload.voucher,
        reference: payload.reference || null,
        raw: payload.raw || payload,
      };

      const res = await fetch(PAIDLOG_URL, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          ...adminHeader(),
        },
        body: JSON.stringify(body),
        signal,
      });

      const raw = await readJson(res);
      if (!res.ok) throw new Error(raw?.error || raw?.message || `HTTP ${res.status}`);
      return raw;
    } catch (e) {
      if (String(e?.name) === "AbortError") throw new Error("Timeout paidlogPost");
      throw e;
    } finally {
      done();
    }
  }

  window.LevPayAPI = {
    API_BASE,
    ORKUT_URL,
    CREATE_URL,
    STATUS_URL,
    CANCEL_URL,
    QR_URL,

    // orkut
    createQR,
    getStatus,
    cancelTx,

    // paidlog global
    PAIDLOG_URL,
    paidlogPing,
    paidlogList,
    paidlogPost,
  };
})();