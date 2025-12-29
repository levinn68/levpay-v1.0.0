(() => {
const $ = (q) => document.querySelector(q);

const paidScreen = $("#paidScreen");
if (!paidScreen) return;

const paidBackdrop = $("#paidBackdrop");
const closePaidBtn = $("#closePaidBtn");
const closePaidBtn2 = $("#closePaidBtn2");
const shuffleBtn = $("#paidShuffleBtn");

const paidAmt = $("#paidAmt");
const paidTime = $("#paidTime");
const paidCode = $("#paidCode");
const paidOrder = $("#paidOrder");
const paidVia = $("#paidVia");
const paidVoucher = $("#paidVoucher");
const paidDiscount = $("#paidDiscount");

const rupiah = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");
const fmtTime = (iso) => {
const ms = Date.parse(iso);
const d = Number.isFinite(ms) ? new Date(ms) : new Date();
return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
};

let lastSeed = String(Date.now());

function open(data = {}) {
paidScreen.classList.add("is-open");
paidScreen.setAttribute("aria-hidden", "false");

const amountFinal = Number(data.amountFinal ?? data.amount ?? 0);    
const discountRp = Number(data.discountRp ?? 0);    

if (paidAmt) paidAmt.textContent = rupiah(amountFinal);    
if (paidDiscount) paidDiscount.textContent = rupiah(discountRp);    
if (paidTime) paidTime.textContent = fmtTime(data.paidAt || data.paid_at || new Date().toISOString());    

if (paidCode) paidCode.textContent = data.idTransaksi || data.trxId || "—";    
if (paidOrder) paidOrder.textContent = data.reference || data.orderId || "—";    
if (paidVia) paidVia.textContent = (data.paidVia || "UNKNOWN").toString().toUpperCase();    

const v = (data.voucher || "").toString().trim();    
if (paidVoucher) paidVoucher.textContent = v ? v : "—";    

lastSeed = String((data.idTransaksi || "LEVPAY") + "|" + (data.paidAt || Date.now()));    

window.LevPayPaidWatermark?.draw?.(lastSeed);

}

function close() {
paidScreen.classList.remove("is-open");
paidScreen.setAttribute("aria-hidden", "true");
}

closePaidBtn?.addEventListener("click", close);
closePaidBtn2?.addEventListener("click", close);
paidBackdrop?.addEventListener("click", close);

shuffleBtn?.addEventListener("click", () => {
lastSeed = lastSeed + "|" + Date.now();
window.LevPayPaidWatermark?.draw?.(lastSeed);
});

window.LevPayPaid = { open, close };
})();