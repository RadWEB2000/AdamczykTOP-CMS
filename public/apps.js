// Shared by the four dashboards and the account page. No remote dependencies.
(() => {
  // Keep the switcher self-contained on the shared /auth/account page.
  const quadrant = "M32 0L39 25L35 28L32 10V27L29 28L25 25Z M38 7Q44 8 47 11L44 14Q41 12 39 12ZM53 17Q56 20 57 26L52 25Q52 23 50 20Z M55 9L46 23L41 23L41 18Z";
  const marks = {
    Nexus: `<svg aria-hidden="true" viewBox="0 0 64 64" fill="#335bfa">
      <path d="M5 31A27 30 0 0 1 52 12L47 13A23 26 0 0 0 9 25ZM59 33A27 30 0 0 1 12 52L17 51A23 26 0 0 0 55 39Z"/>
      <path d="M11 25C-13 57 10 54 26 40C9 48-1 48 11 25ZM53 39C77 7 54 10 38 24C55 16 65 16 53 39Z"/>
      <path d="M32 9C26 16 28 20 32 25C36 20 38 16 32 9ZM16 16C18 23 22 26 29 26C27 19 24 17 16 16ZM45 13Q36 14 36 22Q43 17 45 13Z"/>
      <path d="M12 26C24 29 28 28 32 34C36 28 40 29 52 26C47 34 36 31 36 39C36 45 44 43 48 50C41 48 36 49 32 44C28 49 23 48 16 50C20 43 28 45 28 39C28 31 17 34 12 26ZM32 47Q35 51 41 54Q36 54 32 52Q28 54 23 54Q29 51 32 47Z"/>
    </svg>`,
    Atlas: `<svg aria-hidden="true" viewBox="0 0 64 64" fill="#335bfa">
      ${[0, 90, 180, 270].map(angle => `<path transform="rotate(${angle} 32 32)" d="${quadrant}"/>`).join("")}
      <circle cx="32" cy="32" r="3"/>
    </svg>`,
    Forge: `<svg aria-hidden="true" viewBox="0 0 64 54" fill="#335bfa">
      <path d="M1 22h25l3-8h34l-2 7-24 3h22l-7 4c-10 0-14 11-5 15l5 2 2 7H37l-2-4h-7l-3 4H10l3-7c8-1 14-6 13-10C24 28 10 36 1 22Z"/>
      <path d="M1 1c10 6 22 0 25 17C21 9 6 15 1 1ZM4 12c6 4 14 0 18 7H12q-6-1-8-7Z"/>
    </svg>`,
    Vault: `<svg aria-hidden="true" viewBox="0 0 44 44">
      <rect width="44" height="44" rx="10" fill="#2857ce"/>
      <path fill="#fff" fill-rule="evenodd" d="M5 9h7l3 15 7-15h7L16 35h-6zm14 26L32 9h7L26 35z"/>
    </svg>`,
  };
  const css = new CSSStyleSheet();
  css.replaceSync(`
    button[data-apps] { flex:0 0 35px;display:grid;place-items:center;min-height:0;width:35px;height:35px;padding:0;border:0;border-radius:10px;color:inherit;background:transparent;cursor:pointer }
    button[data-apps] svg {width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.1}
    button[data-apps]:is(:hover,[aria-expanded=true]) {color:#3646e2;background:#edf0ff}
    #suite-panel {position:fixed;inset:auto;margin:0;padding:14px;width:min(298px,calc(100vw - 20px));max-height:calc(100dvh - 24px);overflow:auto;background:white;color:#192041;border:1px solid #e1e4f0;border-radius:18px;box-sizing:border-box;box-shadow:0 14px 52px #151b481e,0 3px 8px #151b480a;font:500 13px/1.35 Inter,Arial,sans-serif}
    #suite-panel strong {display:block;margin:4px 6px 12px;font-size:14px;letter-spacing:-.03em}
    #suite-panel section {display:grid;grid-template-columns:repeat(2,1fr);gap:5px;margin:0;padding:0}
    #suite-panel a {display:flex;flex-direction:column;justify-content:center;align-items:center;color:inherit;text-decoration:none;gap:6px;min-height:82px;padding:6px;border-radius:12px;font:inherit}
    #suite-panel a svg {height:35px;width:35px}
    #suite-panel a[aria-current] {background:#f0f2ff;color:#3544db}
    #suite-panel a:is(:hover,:focus-visible) {background:#e8ebff;color:#3544db}
    #suite-panel footer {display:flex;gap:4px;border-top:1px solid #e5e7ee;margin-top:12px;padding:10px 0 0}
    #suite-panel footer a {min-height:34px;flex:1;font-size:12px}
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
  let closing;
  document.addEventListener("pointerdown", (e) => {
    closing = e.target.closest('button[data-apps][aria-expanded="true"]');
  }, true);
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("button[data-apps]");
    if (!trigger) return;
    if (e.detail && closing === trigger) {
      closing = null;
      document.getElementById("suite-panel")?.hidePopover();
      return;
    }
    const old = document.getElementById("suite-panel");
    if (trigger.getAttribute("aria-expanded") === "true") {
      old?.hidePopover();
      return;
    }
    old?.hidePopover();
    const box = document.createElement("div");
    box.id = "suite-panel";
    box.popover = "auto";
    box.setAttribute("role", "navigation");
    box.setAttribute("aria-label", "Aplikacje Adamczyk.TOP");
    const page = trigger.dataset.apps;
    const apps = Object.entries(marks)
      .map(
        ([name, icon]) =>
          `<a href="https://${name.toLowerCase()}.adamczyk.top/" ${page === name ? 'aria-current="page"' : ""} target="_blank" rel="noopener noreferrer">${icon}${name}</a>`,
      )
      .join("");
    box.innerHTML =
      "<strong>Aplikacje Adamczyk.TOP</strong><section>" +
      apps +
      '</section><footer><a href="https://vault.adamczyk.top/auth/account" target="_blank" rel="noreferrer">Moje konto</a><a href="https://adamczyk.top" target="_blank" rel="noreferrer">adamczyk.top ↗</a></footer>';
    document.body.append(box);
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-controls", box.id);
    function place() {
      const r = trigger.getBoundingClientRect();
      box.style.top =
        Math.max(
          8,
          Math.min(innerHeight - box.offsetHeight - 8, r.bottom + 10),
        ) + "px";
      box.style.left =
        Math.max(
          8,
          Math.min(innerWidth - box.offsetWidth - 8, r.right - box.offsetWidth),
        ) + "px";
    }
    function close() {
      trigger.setAttribute("aria-expanded", "false");
      trigger.removeAttribute("aria-controls");
      window.removeEventListener("resize", place);
      box.remove();
    }
    box.addEventListener("beforetoggle", (e) => {
      if (e.newState === "closed") queueMicrotask(close);
    });
    box.addEventListener("click", (e) => {
      if (e.target.closest("a")) box.hidePopover();
    });
    box.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        box.hidePopover();
        trigger.focus();
      }
    });
    window.addEventListener("resize", place);
    box.showPopover();
    place();
    box.querySelector("a").focus({ preventScroll: true });
  });
})();
