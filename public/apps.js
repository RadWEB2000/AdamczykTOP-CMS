// Shared by the four dashboards and the account page. No remote dependencies.
(() => {
  const marks = {
    Nexus: [
      "#3949ed",
      "M4 35 15 9h6l6 14 6-14h7L29 35h-6l-6-14-6 14z",
    ],
    Atlas: [
      "#4540da",
      "M4 35 18 9h7L11 35zm10 0L28 9h5l7 26h-7l-1-6H24l-3 6zm13-12h4l-1-6z",
    ],
    Forge: [
      "#3454e5",
      "M5 35 18 9h21l-3 6H22L12 35zm10 0 9-17h11l-3 6h-5l-5 11z",
    ],
    Vault: ["#2857ce", "M5 9h7l3 15 7-15h7L16 35h-6zm14 26L32 9h7L26 35z"],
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
        ([name, [color, path]]) =>
          `<a href="https://${name.toLowerCase()}.adamczyk.top/" ${page === name ? 'aria-current="page"' : ""} target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" viewBox="0 0 44 44"><rect width="44" height="44" rx="10" fill="${color}"/><path fill="#fff" fill-rule="evenodd" d="${path}"/></svg>${name}</a>`,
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
