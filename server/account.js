"use strict";
const $ = (id) => document.getElementById(id);
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, run, cls) {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try {
      await run();
    } catch (e) {
      notice(e.message, true);
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
let state, changedPhoto, noticeTimer;
function notice(message, bad = false) {
  clearTimeout(noticeTimer);
  $("notice").hidden = !message;
  $("notice").className = bad ? "error" : "";
  $("notice").textContent = message;
  if (!bad) noticeTimer = setTimeout(() => ($("notice").hidden = true), 5000);
}
async function request(action, data) {
  const r = await fetch("/auth/account/" + action, {
    method: data ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Account": "1" },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (r.status === 401) {
    location.reload();
    throw Error("Zaloguj się ponownie.");
  }
  const value = await r.json();
  if (!r.ok) throw Error(value.error || "Nie udało się wykonać operacji.");
  return value;
}
function view() {
  if (!state) return;
  const active =
    location.hash === "#google"
      ? "google"
      : location.hash === "#firma"
        ? "team"
        : "profile";
  for (const key of ["profile", "google", "team"]) {
    $(key === "profile" ? key : key + "Panel").hidden = key !== active;
    $(key + "Tab").className = key === active ? "active" : "";
  }
  notice("");
  refreshTeam();
}
window.onhashchange = view;
function picture(id, url) {
  const n = $(id);
  n.replaceChildren();
  if (url) {
    const img = el("img");
    img.alt = "";
    img.src = url;
    n.append(img);
  } else
    n.textContent =
      [$("firstName").value[0], $("lastName").value[0]]
        .join("")
        .toUpperCase() || state.email[0].toUpperCase();
}
const fields = {
  emails: ["Adresy e-mail", "email", "nazwa@domena.pl"],
  phones: ["Numery telefonu", "tel", "+48 000 000 000"],
  socials: ["Profile społecznościowe", "url", "https://www.linkedin.com/in/…"],
};
function group(key, values) {
  const [title, type, placeholder] = fields[key],
    box = el("div", "", "group"),
    head = el("div", "", "row");
  const add = button("+ Dodaj", () => row("", true), "link");
  add.setAttribute("aria-label", "Dodaj · " + title);
  head.append(el("strong", title), add);
  box.append(head);
  function row(value, focus = false) {
    const line = el("div", "", "row"),
      input = el("input");
    input.type = type;
    input.value = value;
    input.placeholder = placeholder;
    input.name = key;
    input.setAttribute("aria-label", title);
    if (type === "url") input.pattern = "https://.+";
    const del = button(
      "Usuń",
      () => {
        line.remove();
        add.disabled = false;
      },
      "link danger",
    );
    line.append(input, del);
    box.append(line);
    if (focus) input.focus();
    if (box.children.length > 12) add.disabled = true;
  }
  $("contacts").append(box);
  (values.length ? values : [""]).forEach((v) => row(v));
}
function display() {
  const p = state.profile;
  changedPhoto = undefined;
  for (const k of ["firstName", "lastName", "bio"]) $(k).value = p[k];
  $("displayName").textContent =
    [p.firstName, p.lastName].filter(Boolean).join(" ") || "Moje konto";
  $("email").textContent = state.email;
  picture("sidePhoto", p.photo);
  picture("photo", p.photo);
  $("removePhoto").hidden = !p.photo;
  $("contacts").replaceChildren();
  for (const k of Object.keys(fields)) group(k, p[k]);
}
$("removePhoto").onclick = () => {
  changedPhoto = "";
  picture("photo", "");
  $("removePhoto").hidden = true;
};
$("upload").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (
    file.size > 8 * 1024 * 1024 ||
    !["image/jpeg", "image/webp", "image/png"].includes(file.type)
  )
    return notice("Wybierz zdjęcie JPG, PNG lub WebP do 8 MB.", true);
  $("save").disabled = true;
  try {
    const bitmap = await createImageBitmap(file);
    const c = el("canvas"),
      s = Math.min(bitmap.width, bitmap.height);
    c.width = c.height = 480;
    c.getContext("2d").drawImage(
      bitmap,
      (bitmap.width - s) / 2,
      (bitmap.height - s) / 2,
      s,
      s,
      0,
      0,
      480,
      480,
    );
    bitmap.close();
    changedPhoto = c.toDataURL("image/jpeg", 0.9);
    picture("photo", changedPhoto);
    $("removePhoto").hidden = false;
  } catch {
    notice("Nie można odczytać zdjęcia.", true);
  } finally {
    $("save").disabled = false;
  }
};
$("profile").onreset = (e) => {
  e.preventDefault();
  display();
  notice("");
};
$("profile").onsubmit = async (e) => {
  e.preventDefault();
  $("save").disabled = true;
  try {
    const form = new FormData(e.target),
      p = { revision: state.profile.revision, photo: changedPhoto };
    for (const k of ["firstName", "lastName", "bio"]) p[k] = $(k).value;
    for (const k of Object.keys(fields))
      p[k] = form
        .getAll(k)
        .map((s) => s.trim())
        .filter(Boolean);
    state.profile = await request("save", p);
    display();
    notice("Profil został zapisany.");
  } catch (e) {
    notice(e.message, true);
  } finally {
    $("save").disabled = false;
  }
};
const serviceName = (s) => (s === "gsc" ? "GSC" : "GA4");
let directoryVersion = 0;
async function refreshTeam() {
  const version = ++directoryVersion,
    root = $("directory");
  root.replaceChildren();
  if ($("teamPanel").hidden) return;
  root.append(el("p", "Sprawdzam dostęp do kont firmowych…"));
  try {
    const team = await request("team");
    if (version !== directoryVersion) return;
    root.replaceChildren();
    if (!team) return;
    if (team.accessRole === "superadmin") {
      const roles = el("article");
      roles.append(el("h2", "Moje role w firmach"));
      const titles = {
        ceo: "CEO",
        seo: "Specjalista SEO",
        account_manager: "Opiekun klienta",
        copywriter: "Copywriter",
      };
      for (const [company, job] of Object.entries(team.positions)) {
        const row = el("div", "", "entry"),
          name = el("div");
        name.append(el("strong", company), el("small", titles[job]));
        row.append(name, el("span", "Superadmin", "badge"));
        roles.append(row);
      }
      root.append(roles);
    }
    if (!team.groups.length) return;
    const card = el("article");
    card.append(
      el("h2", "Firmowe konta Google"),
      el(
        "p",
        "Adresy dla zespołów 3mindset i Baltic Digital. Odczyt poczty wymaga osobnego logowania w Google.",
      ),
    );
    for (const group of team.groups) {
      card.append(el("h3", group.company));
      for (const email of group.emails) {
        const row = el("div", "", "entry address"),
          info = el("div");
        info.append(el("strong", email));
        row.append(info);
        if (team.accessRole === "superadmin") {
          const account = state.accounts.find(
            (a) => a.email.toLowerCase() === email,
          );
          const missing = ["gsc", "ga"].filter(
            (s) => !account?.services.includes(s),
          );
          const expired =
            account && !account.persistent && account.expires < Date.now();
          info.append(
            el(
              "small",
              expired
                ? "Połączenie wygasło"
                : account
                  ? "Połączono · " +
                    account.services.map(serviceName).join(" + ")
                  : "Do połączenia · GSC + GA4",
            ),
          );
          if (missing.length || expired)
            row.append(
              button(
                expired
                  ? "Odnów"
                  : account
                    ? "Dodaj " + serviceName(missing[0])
                    : "Połącz",
                () => connect({ email, services: ["gsc", "ga"] }),
              ),
            );
        }
        row.append(
          button(
            "Kopiuj",
            async () => {
              await navigator.clipboard.writeText(email);
              notice("Skopiowano adres.");
            },
            "link",
          ),
        );
        card.append(row);
      }
    }
    root.append(card);
  } catch (e) {
    if (version === directoryVersion)
      root.replaceChildren(
        el("p", e.message),
        button("Spróbuj ponownie", refreshTeam, "link"),
      );
  }
}
let properties = [],
  catalogVersion = 0;
function filterCatalog() {
  const query = $("search").value.trim().toLowerCase(),
    root = $("properties");
  root.replaceChildren();
  for (const item of properties) {
    const label = serviceName(item.service);
    if (
      ![label, item.name, item.id, ...item.emails]
        .join(" ")
        .toLowerCase()
        .includes(query)
    )
      continue;
    const row = el("div", "", "entry address"),
      info = el("div");
    info.append(
      el(
        "strong",
        item.name === item.id ? item.name : item.name + " · " + item.id,
      ),
      el("small", [...item.emails].join(" · ")),
    );
    row.append(el("span", label, "badge"), info);
    root.append(row);
  }
  $("count").textContent =
    "Wyniki: " + root.childElementCount + " z " + properties.length;
}
$("search").oninput = filterCatalog;
$("loadAll").onclick = async () => {
  const version = ++catalogVersion,
    results = new Map(),
    errors = [];
  $("loadAll").disabled = true;
  $("loadAll").textContent = "Pobieram…";
  notice("");
  const queue = state.accounts.flatMap((a) =>
    a.services.map((service) => ({ ...a, service })),
  );
  async function worker() {
    while (version === catalogVersion && queue.length) {
      const { id, service, email } = queue.shift();
      try {
        for (const item of await request("list", { id, service })) {
          const key = service + "/" + item.id;
          if (!results.has(key))
            results.set(key, { ...item, service, emails: new Set() });
          results.get(key).emails.add(email);
        }
      } catch (e) {
        errors.push(email + " (" + serviceName(service) + ") · " + e.message);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (version !== catalogVersion) return;
  properties = [...results.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "pl"),
  );
  $("catalog").hidden = false;
  filterCatalog();
  $("loadAll").disabled = false;
  $("loadAll").textContent = "Odśwież listę";
  if (errors.length) notice("Niepełne wyniki. " + errors.join(" • "), true);
};
function connected() {
  catalogVersion++;
  properties = [];
  $("catalog").hidden = true;
  $("properties").replaceChildren();
  $("sources").replaceChildren();
  $("loadAll").textContent = "Pobierz listę";
  $("loadAll").disabled = $("loadAll").hidden = !state.accounts.length;
  if (!state.accounts.length)
    $("sources").append(el("p", "Podłącz pierwsze konto, aby pobrać dane."));
  for (const a of state.accounts)
    $("sources").append(
      el("p", a.email + " · " + a.services.map(serviceName).join(" + ")),
    );
  refreshTeam();
  $("counter").textContent = state.accounts.length;
  const root = $("accounts");
  root.replaceChildren();
  if (!state.accounts.length)
    root.append(el("p", "Nie masz jeszcze podłączonych kont Google.", "empty"));
  for (const account of state.accounts) {
    const box = el("div", "", "account"),
      row = el("div", "", "row"),
      results = el("div", "", "results");
    box.append(el("strong", account.email), row);
    for (const service of account.services)
      row.append(
        button(service === "gsc" ? "Witryny GSC" : "Usługi GA4", async () => {
          results.replaceChildren(el("p", "Pobieram listę…"));
          try {
            const items = await request("list", { id: account.id, service });
            results.replaceChildren();
            results.append(el("small", "Liczba usług: " + items.length));
            for (const i of items)
              results.append(
                el("p", i.id === i.name ? i.name : i.name + " · " + i.id),
              );
          } catch (e) {
            results.replaceChildren();
            throw e;
          }
        }),
      );
    row.append(
      button("Odnów", () => connect(account), "link"),
      button(
        "Odłącz",
        async () => {
          if (
            !confirm(
              "Odłączyć " +
                account.email +
                "? Powiązane projekty przestaną pobierać dane. Historia raportów pozostanie bez zmian. Uprawnieniami Google możesz też zarządzać na myaccount.google.com.",
            )
          )
            return;
          state.accounts = await request("remove", { id: account.id });
          connected();
          notice("Odłączono konto.");
        },
        "link danger",
      ),
    );
    if (!account.persistent)
      box.append(
        el(
          "small",
          account.expires < Date.now()
            ? "Połączenie wygasło. Wybierz Odnów."
            : "Dostęp tymczasowy. Google nie zwróciło tokenu odświeżania.",
        ),
      );
    box.append(results);
    root.append(box);
  }
}
function connect(account) {
  const services = account
    ? account.services
    : ["gsc", "ga"].filter((k) => $(k).checked);
  if (!services.length)
    return notice("Wybierz co najmniej jedną usługę.", true);
  if (!window.google?.accounts?.oauth2)
    return notice("Nie udało się wczytać Google. Odśwież stronę.", true);
  $("connect").disabled = true;
  const failed = (err) => {
    $("connect").disabled = false;
    const reason = err?.type || err?.error;
    if (reason === "popup_failed_to_open")
      return notice(
        "Chrome nie otworzył okna Google. Zezwól na wyskakujące okna dla tej strony.",
        true,
      );
    notice(
      reason === "access_denied"
        ? "Google odmówiło dostępu do raportów."
        : "Nie dokończono autoryzacji Google.",
      true,
    );
    $("notice").append(
      el(
        "p",
        "Jeśli Google pokazuje błąd 403 i komunikat o testerach, dodaj wybrane konto do użytkowników testowych projektu adamczyktop, a następnie ponów połączenie.",
      ),
    );
    const help = el("a", "Google Cloud → Odbiorcy ↗", "link");
    help.href =
      "https://console.cloud.google.com/auth/audience?project=adamczyktop";
    help.target = "_blank";
    help.rel = "noreferrer";
    $("notice").append(help);
  };
  try {
    window.google.accounts.oauth2
      .initCodeClient({
        client_id: state.clientId,
        ux_mode: "popup",
        scope: [
          "openid",
          "email",
          ...services.map((k) => state.scopes[k]),
        ].join(" "),
        include_granted_scopes: true,
        select_account: !account,
        ...(account ? { login_hint: account.email } : {}),
        error_callback: failed,
        callback: async (r) => {
          if (!r.code) return failed(r);
          try {
            state.accounts = await request("connect", {
              code: r.code,
              expectedEmail: account?.email,
              services,
            });
            connected();
            notice("Połączono konto Google.");
          } catch (e) {
            notice(e.message, true);
          } finally {
            $("connect").disabled = false;
          }
        },
      })
      .requestCode();
  } catch {
    failed();
  }
}
$("connect").onclick = () => connect();
request("data")
  .then((data) => {
    state = data;
    display();
    connected();
    view();
    const script = el("script");
    script.src = "https://accounts.google.com/gsi/client?hl=pl";
    script.onload = () => ($("connect").disabled = false);
    script.onerror = () =>
      notice("Nie udało się załadować okna Google. Odśwież stronę.", true);
    document.head.append(script);
  })
  .catch((e) => notice(e.message, true));
