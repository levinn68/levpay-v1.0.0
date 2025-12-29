// scripts/payments.bind.js (CLEAN)
(() => {
  const UI = window.LevPayPaymentsUI;
  const Core = window.LevPayPaymentsCore;
  const API = window.LevPayAPI;

  if (!UI || !Core || !API) {
    console.warn("[LevPayPayments] butuh api.js + payments.core.ui.js + payments.core.flow.js dulu.");
    return;
  }

  const { dom, closePaidUI } = UI;
  const { createFlow, resumeTx, cancelCurrentTx, copyTxId, downloadQR } = Core;

  function bindPaymentUI(S) {
    if (!S) return;

    // close sheet
    dom.closeSheetBtn?.addEventListener("click", UI.closeSheet);
    dom.qrSheet?.addEventListener("click", (e) => {
      if (e.target === dom.qrSheet) UI.closeSheet();
    });

    // create
    dom.createBtn?.addEventListener("click", () => createFlow(S));

    // cancel main (button luar)
    dom.cancelBtn?.addEventListener("click", async () => {
      // behavior: kalau ada tx berjalan => resume aja
      const tx = Core.normalizeTx(S.tx);
      if (tx?.idTransaksi && !Core.isTerminal(tx.status)) {
        await resumeTx(S, tx);
        return;
      }
      UI.closeSheet();
    });

    // cancel QR
    dom.cancelQrBtn?.addEventListener("click", () => cancelCurrentTx(S));

    // copy / download
    dom.copyQrIdBtn?.addEventListener("click", () => copyTxId(S));
    dom.downloadQrBtn?.addEventListener("click", () => downloadQR(S));

    // close paid screen
    dom.closePaidBtn?.addEventListener("click", closePaidUI);
    dom.closePaidBtn2?.addEventListener("click", closePaidUI);
    dom.paidScreen?.addEventListener("click", (e) => {
      if (e.target === dom.paidScreen) closePaidUI();
    });
  }

  window.LevPayPayments = { bindPaymentUI, resumeTx };
})();