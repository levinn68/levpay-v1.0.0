// scripts/tx.inject.js
// Paid History inline (10 latest) + global sync via /api/paidlog
// - auto update w/o refresh: poll global
// - tap item instant (no await)
// - expose window.LevPayPaidlogPush(payload) => panggil dari watcher pas status jadi PAID

(() => {
  const BASE = String(
    window.LevPayAPI?.API_BASE ||
    window.LevPayAPIBase ||
    "https://levpay-api.vercel.app"
  ).replace(/\/+$/, "");

  const PAIDLOG_URL = `${BASE}/api/paidlog`;
  const LIMIT_RENDER = 10;
  const LIMIT_FETCH = 50;
  const POLL_MS = 6000;

  const elList = document.getElementById("paidInlineList");
  const elMeta = document.getElementById("paidInlineMeta");
  const elQ = document.getElementById("paidInlineSearch");
  const elClearQ = document.getElementById("paidInlineClearSearch");
  const elClearAll = document.getElementById("paidInlineClearAll");

  if (!elList || !elMeta || !elQ || !elClearQ || !elClearAll) return;

  const state = { items: [], q: "", lastTopKey: "" };

  const fmtRp = (n) => {
    const v = Number(n);
    return Number.isFinite(v) ? `Rp ${v.toLocaleString("id-ID")}` : "Rp —";
  };

  const fmtTime = (iso) => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "—";
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const yy = d.getFullYear();
      const hh = String(d.getHours()).padStart(2, "0");
      const mi = String(d.getMinutes()).padStart(2, "0");
      const ss = String(d.getSeconds()).padStart(2, "0");
      return `${dd}/${mm}/${yy}, ${hh}.${mi}.${ss}`;
    } catch { return "—"; }
  };

  const escapeHtml = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;").replaceAll("'", "&#039;");

  function setMeta(total, shown) {
    elMeta.textContent = `Total ${total} (tampil ${shown})`;
  }

  function render(list) {
    setMeta(state.items.length, Math.min(list.length, LIMIT_RENDER));

    if (!list.length) {
      elList.innerHTML = `<div class="paidEmpty">Belum ada transaksi <b>PAID</b>.</div>`;
      return;
    }

    const top10 = list.slice(0, LIMIT_RENDER);

    elList.innerHTML = top10.map((it) => `
      <div class="paidItem">
        <button class="paidItemBtn" type="button" data-paid-id="${escapeHtml(it.idTransaksi)}">
          <div class="paidItemTop">
            <div class="paidId">${escapeHtml(it.idTransaksi)}</div>
            <div class="paidAmount">${fmtRp(it.amountFinal)}</div>
          </div>
          <div class="paidMeta">
            <span class="paidChip paidChip--brand">${escapeHtml(it.paidVia || "UNKNOWN")}</span>
            ${it.payerName ? `<span class="paidChip">${escapeHtml(it.payerName)}</span>` : ""}
            ${it.voucher ? `<span class="paidChip paidChip--voucher">${escapeHtml(it.voucher)}</span>` : ""}
            <span class="muted">•</span>
            <span class="muted">${escapeHtml(fmtTime(it.paidAt))}</span>
          </div>
        </button>
      </div>
    `).join("");

    // ✅ tap instant
    elList.querySelectorAll("[data-paid-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-paid-id");
        const item = state.items.find((x) => String(x.idTransaksi) === String(id));
        if (item) window.LevPayPaid?.show(item);
        else window.LevPayPaid?.show({ idTransaksi: id });
      });
    });
  }

  function applyFilter() {
    const q = String(state.q || "").trim().toLowerCase();
    if (!q) return render([...state.items]);

    const has = (v) => String(v || "").toLowerCase().includes(q);
    return render(state.items.filter((it) =>
      has(it.idTransaksi) || has(it.payerName) || has(it.paidVia) || has(it.voucher)
    ));
  }

  async function apiGet() {
    const url = new URL(PAIDLOG_URL);
    url.searchParams.set("limit", String(LIMIT_FETCH));

    const res = await fetch(url.toString(), { method: "GET", mode: "cors", credentials: "omit" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false) throw new Error(json?.error || `HTTP ${res.status}`);
    return Array.isArray(json?.data) ? json.data : [];
  }

  async function apiPost(payload) {
    const body = {
      idTransaksi: payload?.idTransaksi,
      paidAt: payload?.paidAt,
      paidVia: payload?.paidVia,
      payerName: payload?.payerName || "",
      amountFinal: payload?.amountFinal ?? null,
      voucher: payload?.voucher || "",
      reference: null,
      raw: payload,
    };
    if (!body.idTransaksi) return;

    await fetch(PAIDLOG_URL, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  function merge(list) {
    const map = new Map(state.items.map((x) => [String(x.idTransaksi), x]));
    for (const it of list) {
      if (!it?.idTransaksi) continue;
      map.set(String(it.idTransaksi), it);
    }

    state.items = Array.from(map.values()).sort((a, b) => {
      const ta = Date.parse(a.paidAt || 0) || 0;
      const tb = Date.parse(b.paidAt || 0) || 0;
      return tb - ta;
    });

    const top = state.items[0];
    state.lastTopKey = top ? `${top.idTransaksi}|${top.paidAt}` : "";
  }

  async function refresh() {
    try {
      const before = state.lastTopKey;
      const list = await apiGet();
      merge(list);
      if (state.lastTopKey !== before) applyFilter();
    } catch {
      // keep UI
    }
  }

  // expose: panggil ini pas watcher nemu PAID
  window.LevPayPaidlogPush = async (payload) => {
    try {
      // fire-and-forget biar UI ga delay
      apiPost(payload).catch(() => {});
      // merge local langsung biar nongol tanpa refresh
      merge([payload]);
      applyFilter();
    } catch {}
  };

  elQ.addEventListener("input", () => { state.q = elQ.value; applyFilter(); });
  elClearQ.addEventListener("click", () => { elQ.value=""; state.q=""; applyFilter(); });

  elClearAll.addEventListener("click", () => {
    // ini cuma clear tampilan lokal
    state.items = [];
    state.q = "";
    elQ.value = "";
    applyFilter();
    // refill dari global
    refresh();
  });

  // boot
  applyFilter();
  refresh();
  setInterval(refresh, POLL_MS);
})();