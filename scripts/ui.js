// scripts/ui.js
(() => {
  const $ = (q) => document.querySelector(q);
  const $$ = (q) => Array.from(document.querySelectorAll(q));

  function showBottomLoader() {
    $("#bottomLoader")?.classList.add("is-on");
  }
  function hideBottomLoader() {
    $("#bottomLoader")?.classList.remove("is-on");
  }

  // mobile menu
  function openMobileMenu() {
    const el = $("#menuMobile");
    if (el) el.style.display = "block";
  }
  function closeMobileMenu() {
    const el = $("#menuMobile");
    if (el) el.style.display = "none";
  }
  function toggleMobileMenu() {
    const el = $("#menuMobile");
    if (!el) return;
    const show = getComputedStyle(el).display === "none";
    show ? openMobileMenu() : closeMobileMenu();
  }

  // smooth nav
  function scrollToHash(hash) {
    const id = String(hash || "").replace("#", "");
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: y, behavior: "smooth" });
  }

  function setActiveNavByScroll() {
    const links = $$("[data-nav]");
    const sections = ["home", "dashboard", "faq"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const y = window.scrollY + 120;
    let current = "home";
    for (const s of sections) if (y >= s.offsetTop) current = s.id;

    links.forEach((a) => {
      const target = String(a.getAttribute("href") || "").replace("#", "");
      a.classList.toggle("is-active", target === current);
    });
  }

  // sheets
  function openSheet() {
    const sheet = $("#qrSheet");
    if (!sheet) return;
    sheet.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
  }
  function closeSheet() {
    const sheet = $("#qrSheet");
    if (!sheet) return;
    sheet.classList.remove("is-open");
    sheet.setAttribute("aria-hidden", "true");
  }

  function openPresetSheet() {
    $("#presetSheet")?.classList.add("is-open");
    const i = $("#presetInput");
    if (i) {
      i.value = "";
      setTimeout(() => i.focus(), 50);
    }
  }
  function closePresetSheet() {
    $("#presetSheet")?.classList.remove("is-open");
  }

  function openPaid() {
    $("#paidScreen")?.classList.add("is-open");
  }
  function closePaid() {
    $("#paidScreen")?.classList.remove("is-open");
  }

  // steps + QR show/hide
  function stepsEl() {
    return document.getElementById("steps");
  }
  function qrWrapEl() {
    return document.getElementById("qrWrap") || document.querySelector(".qrWrap");
  }

  function setStepState(n, mode) {
    const el = document.getElementById(`step${n}`);
    if (!el) return;
    el.classList.remove("is-active", "is-done");
    if (mode === "active") el.classList.add("is-active");
    if (mode === "done") el.classList.add("is-done");
  }

  function setStepText(n, txt) {
    const el = document.querySelector(`#step${n} .step__text`);
    if (el) el.textContent = txt;
  }

  function showOnlySteps() {
    const q = qrWrapEl();
    if (q) q.classList.add("qrWrap--hidden");

    const s = stepsEl();
    if (s) s.classList.remove("steps--hidden");

    setStepState(1, "active");
    setStepState(2, "");
    setStepState(3, "");

    setStepText(1, "Menghubungkan ke server…");
    setStepText(2, "Membuat QR Code…");
    setStepText(3, "Menyiapkan tampilan…");
  }

  function revealQRCardAndHideSteps() {
    const q = qrWrapEl();
    if (q) q.classList.remove("qrWrap--hidden");

    const s = stepsEl();
    if (s) s.classList.add("steps--hidden");
  }

  window.LevPayUI = {
    $,
    $$,
    showBottomLoader,
    hideBottomLoader,
    toggleMobileMenu,
    closeMobileMenu,
    scrollToHash,
    setActiveNavByScroll,
    openSheet,
    closeSheet,
    openPresetSheet,
    closePresetSheet,
    openPaid,
    closePaid,
    showOnlySteps,
    revealQRCardAndHideSteps,
    setStepState,
    setStepText,
  };
})();