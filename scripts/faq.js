// scripts/faq.js
(() => {
  const { $ } = window.LevPayUI;

  const FAQ = [
    {
      q: "Kenapa status yang valid harus dari server, bukan screenshot?",
      a: "Karena screenshot bisa dipalsukan/di-reuse. Status resmi harus dicek dari server yang memverifikasi transaksi."
    },
    {
      q: "Berapa lama QR aktif?",
      a: "Mengikuti waktu expired dari provider. Jika tidak ada, default sekitar 5 menit sejak QR dibuat."
    },
    {
      q: "Kalau status belum berubah padahal sudah bayar?",
      a: "Tunggu beberapa detik. Sistem mengecek berkala. Pastikan nominal benar dan jaringan stabil."
    },
    {
      q: "Pembayaran didukung apa saja?",
      a: "QRIS dapat dibayar lewat e-wallet/bank yang mendukung QRIS (contoh: DANA, OVO, mobile banking, dll)."
    }
  ];

  function renderFAQ() {
    const root = $("#faqRoot");
    if (!root) return;
    root.innerHTML = "";

    FAQ.forEach((item) => {
      const wrap = document.createElement("div");
      wrap.className = "qa";
      wrap.innerHTML = `
        <button class="qa__q" aria-expanded="false" type="button">
          <span>${item.q}</span>
          <span class="qa__chev">⌄</span>
        </button>
        <div class="qa__aOuter" data-outer>
          <div class="qa__aInner" data-inner>${item.a}</div>
        </div>
      `;

      const btn = wrap.querySelector(".qa__q");
      const outer = wrap.querySelector("[data-outer]");
      const inner = wrap.querySelector("[data-inner]");

      const open = () => {
        wrap.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        outer.style.height = "0px";
        const h = inner.getBoundingClientRect().height + 14;
        requestAnimationFrame(() => { outer.style.height = h + "px"; });
        const onEnd = () => {
          outer.style.height = "auto";
          outer.removeEventListener("transitionend", onEnd);
        };
        outer.addEventListener("transitionend", onEnd);
      };

      const close = () => {
        btn.setAttribute("aria-expanded", "false");
        const current = outer.getBoundingClientRect().height;
        outer.style.height = current + "px";
        requestAnimationFrame(() => { outer.style.height = "0px"; });
        wrap.classList.remove("is-open");
      };

      btn.addEventListener("click", () => {
        const isOpen = wrap.classList.contains("is-open");
        isOpen ? close() : open();
      });

      root.appendChild(wrap);
    });
  }

  window.LevPayFAQ = { renderFAQ };
})();