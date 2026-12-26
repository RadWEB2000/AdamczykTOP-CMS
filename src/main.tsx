import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Columns3,
  GalleryHorizontalEnd,
  ChartNoAxesCombined,
  LayoutDashboard,
  Newspaper,
  Files,
  BriefcaseBusiness,
  Images,
  PanelsTopLeft,
  Languages,
  SearchCheck,
  History,
  Settings2,
  PanelLeft,
  Menu,
  Search,
  Moon,
  Sun,
  ArrowUpRight,
  ArrowRight,
  Plus,
  ChevronRight,
  Check,
  CalendarDays,
  Globe2,
  PenLine,
  Upload,
  RefreshCw,
  RotateCcw,
  FileText,
  CodeXml,
  Bot,
  Monitor,
  Link2,
  ClipboardCheck,
  Pencil,
  Sparkle,
  Image as ImageIcon,
  MousePointer2,
  SlidersHorizontal,
  SquarePen,
  Wrench,
  Layers,
  Building2,
  Cpu,
  MapPin,
  Tags,
} from "lucide-react";
import { Editor, SectionEditor } from "./editor";
import { Locations } from "./locations";
import {
  ExternalLinks,
  Flag,
  Language,
  Filter,
  Paginate,
  Modal,
  Library,
} from "./parts";
import {
  type Doc,
  type Section,
  type State,
  type Lang,
  type Action,
  type Group,
  langs,
  categories,
  groups,
  newPost,
  allPages,
  request,
  date,
  picture,
  imageId,
  seo,
} from "./model";
import { Tasks } from "./tasks";
import { Reports } from "./reports";
import { Carousel } from "./carousel";
import "./style.css";
import "./tools.css";

const nav = [
  ["home", "Pulpit", LayoutDashboard],
  ["tasks", "Zadania", Columns3],
  ["services", groups.services, Wrench],
  ["expertise", "Specjalizacje", Layers],
  ["industries", groups.industries, Building2],
  ["technologies", groups.technologies, Cpu],
  ["locations", groups.locations, MapPin],
  ["pages", groups.pages, Files],
  ["blog", groups.blog, Newspaper],
  ["taxonomies", groups.taxonomies, Tags],
  ["case-studies", groups["case-studies"], BriefcaseBusiness],
  ["media", "Media", Images],
  ["reports", "Analityka", ChartNoAxesCombined],
  ["carousel", "Generator karuzel", GalleryHorizontalEnd],
  ["sections", "Teksty strony", PanelsTopLeft],
  ["translations", "Tłumaczenia", Languages],
  ["seo", "Przegląd SEO", SearchCheck],
  ["history", "Historia zmian", History],
  ["settings", "Ustawienia", Settings2],
] as const;
type View = (typeof nav)[number][0];
const headings: Partial<Record<View, string>> = {
  services: "Treści",
  reports: "Marketing",
  sections: "Witryna",
  history: "System",
};
const nested: View[] = ["industries", "technologies"];
/** Typy treści pokazywane w widoku; widok nadrzędny zbiera podtypy. */
const groupsOf = (view: View): Group[] =>
  view === "expertise"
    ? ["industries", "technologies"]
    : view in groups
      ? [view as Group]
      : [];
type Open = (x: Doc | Section) => void;
const viewName = (v: string) => nav.find((n) => n[0] === v)?.[1] || "Pulpit";

const portrait = "assets/images/me/suit-05.webp";
function Brand() {
  return (
    <div className="brand">
      <img src="/favicon.svg" width="34" alt="" />
      <span>
        Adamczyk<span>.TOP</span>
      </span>
    </div>
  );
}
function App() {
  const [state, update] = useState<State>(),
    [error, setError] = useState(""),
    [editor, edit] = useState<Doc | Section>(),
    [toast, notify] = useState(""),
    [query, search] = useState<string | null>(null);
  const [dark, theme] = useState(localStorage.theme === "dark"),
    [mini, collapse] = useState(false),
    [mobile, toggle] = useState(false);
  const [view, setView] = useState<View>(
    () => nav.find((n) => n[0] === location.hash.slice(1))?.[0] || "home",
  );
  async function reload() {
    const next = await request("state");
    update(next);
    setError("");
  }
  useEffect(() => {
    reload().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => notify(""), 3400);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !editor) {
        e.preventDefault();
        search("");
      }
      if (e.key === "Escape") toggle(false);
    };
    const hash = () => {
      if (!editor) {
        setView(
          nav.find((n) => n[0] === location.hash.slice(1))?.[0] || "home",
        );
        window.scrollTo(0, 0);
      }
    };
    window.addEventListener("keydown", handle);
    window.addEventListener("hashchange", hash);
    return () => {
      window.removeEventListener("keydown", handle);
      window.removeEventListener("hashchange", hash);
    };
  }, [editor]);
  function go(v: View) {
    setView(v);
    location.hash = v;
    search(null);
    toggle(false);
    window.scrollTo(0, 0);
  }
  const open: Open = (x) => {
    search(null);
    const section = "section" in x ? x.section : undefined;
    edit(section ? state?.sections.find((s) => s.id === section) : x);
    window.scrollTo(0, 0);
  };
  if (!state)
    return (
      <div className="loading">
        <Brand />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="btn" onClick={() => location.reload()}>
              Odśwież
            </button>
          </>
        ) : (
          <p>Wczytywanie treści…</p>
        )}
      </div>
    );
  const act: Action = async (route, payload, msg) => {
    await request(route, state.token, payload);
    await reload();
    notify(msg);
  };
  const close = () => {
    edit(undefined);
    window.scrollTo(0, 0);
  };
  const name =
    state.sections
      .find((x) => x.id === "profile/all")
      ?.fields.find((x) => x.key === "profile.givenName")?.value || "Radosław";
  const surname =
    state.sections
      .find((x) => x.id === "profile/all")
      ?.fields.find((x) => x.key === "profile.familyName")?.value || "Adamczyk";
  const pages = allPages(state);
  const counts: Record<string, number> = {
    media: state.media.length,
    ...Object.fromEntries(
      nav
        .filter(([v]) => groupsOf(v).length)
        .map(([v]) => [
          v,
          pages.filter((d) => groupsOf(v).includes(d.group)).length,
        ]),
    ),
  };
  const matches = (s: string) =>
    s.toLowerCase().includes((query || "").toLowerCase());
  const results = [...pages.filter((d) => !d.section), ...state.sections]
    .filter((d) => matches(d.title + ("url" in d ? d.url + " " + d.body : "")))
    .slice(0, 18);
  const notice = toast && (
    <div className="toast" role="status">
      <Check />
      {toast}
    </div>
  );
  if (editor)
    return (
      <>
        {"body" in editor ? (
          <Editor initial={editor} {...{ state, act, close }} />
        ) : (
          <SectionEditor section={editor} {...{ act, close }} />
        )}
        {notice}
      </>
    );
  return (
    <div
      className={"layout" + (mini ? " mini" : "") + (mobile ? " mobile" : "")}
    >
      {mobile && (
        <button
          aria-label="Zamknij menu"
          className="shade"
          onClick={() => toggle(false)}
        />
      )}
      <aside className="rail">
        <button
          className="brandBtn"
          aria-label="Adamczyk.TOP"
          onClick={() => go("home")}
        >
          <Brand />
        </button>
        <nav>
          {nav.map(([key, label, Icon]) => (
            <div key={key}>
              {headings[key] && <h3>{headings[key]}</h3>}
              <button
                className={nested.includes(key) ? "nested" : undefined}
                aria-current={key === view ? "page" : undefined}
                title={label}
                onClick={() => go(key)}
              >
                <Icon />
                <span>{label}</span>
                {counts[key] != null && <small>{counts[key]}</small>}
              </button>
            </div>
          ))}
        </nav>
        <button className="user" title="Profil" onClick={() => go("settings")}>
          <img src={picture(portrait)} alt="" />
          <span>
            {name} {surname}
            <small>Administrator</small>
          </span>
          <ChevronRight size={16} />
        </button>
      </aside>
      <div className="workspace">
        <header className="bar">
          <button
            className="icon desktop"
            title={mini ? "Rozwiń menu" : "Zwiń menu"}
            onClick={() => collapse(!mini)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon mobileBtn"
            title="Menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <span className="divider" />
          <span className="crumb">
            CMS <ChevronRight size={14} />
          </span>
          <strong>{viewName(view)}</strong>
          <button
            className="search"
            title="Wyszukaj"
            onClick={() => search("")}
          >
            <Search size={17} />
            <span>Szukaj w CMS…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            className="icon"
            title={dark ? "Tryb jasny" : "Tryb ciemny"}
            onClick={() => theme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <span className="divider" />
          <ExternalLinks />
        </header>
        <main>
          {view === "tasks" ? (
            <Tasks token={state.token} />
          ) : view === "reports" ? (
            <Reports token={state.token} />
          ) : view === "carousel" ? (
            <Carousel {...{ state, act }} />
          ) : view === "home" ? (
            <Home {...{ state, go, open, name, counts }} />
          ) : (
            <Page key={view} {...{ view, state, open, go, act, reload }} />
          )}
        </main>
      </div>
      {query !== null && (
        <Modal title="Wyszukaj w CMS" close={() => search(null)}>
          <div className="palette">
            <input
              autoFocus
              aria-label="Wyszukaj w CMS"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Wpis, tekst, podstrona lub widok…"
            />
            {nav
              .filter((n) => matches(n[1]))
              .slice(0, 4)
              .map(([v, label, I]) => (
                <button key={v} onClick={() => go(v)}>
                  <I />
                  {label}
                </button>
              ))}
            {results.map((x) => (
              <button key={x.id} onClick={() => open(x)}>
                <FileText />
                {x.title}
                <small>{x.lang.toUpperCase()}</small>
              </button>
            ))}
            {!results.length && !nav.some((n) => matches(n[1])) && (
              <p>Brak wyników.</p>
            )}
          </div>
        </Modal>
      )}
      {notice}
    </div>
  );
}
type Props = { state: State; open: Open; go: (v: View) => void };
function BannerArt() {
  return (
    <div className="art" aria-hidden="true">
      <svg className="waves" viewBox="0 0 640 220" preserveAspectRatio="none">
        {Array.from({ length: 23 }, (_, i) => (
          <path
            key={i}
            d={
              "M 0 " +
              (250 - i * 4) +
              " Q 170 " +
              (235 - i * 12) +
              " 280 " +
              (120 - i * 4) +
              " T 650 " +
              (150 - i * 7)
            }
            fill="none"
            stroke="currentColor"
            strokeWidth=".9"
          />
        ))}
      </svg>
      <div className="browser">
        <div className="chrome">
          <i />
          <i />
          <i />
          <span />
        </div>
        <div className="mock">
          <div className="mockNav">
            <img width="13" src="/favicon.svg" />
            <i />
            <i />
            <i />
            <b />
          </div>
          <div className="mockHero">
            <div>
              SEO, które
              <br />
              <em>robi wynik,</em>
              <br />
              nie raporty.
              <i />
            </div>
            <img src={picture(portrait)} />
          </div>
          <div className="mockFoot">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
      <div className="float editTile">
        <Pencil size={32} strokeWidth={2.2} />
      </div>
      <div className="float imageTile">
        <ImageIcon size={34} strokeWidth={2.1} />
      </div>
      <MousePointer2 className="pointer" size={40} fill="#394df4" />
      <Sparkle className="spark a" fill="currentColor" />
      <Sparkle className="spark b" size={14} fill="currentColor" />
    </div>
  );
}
function Home({
  state,
  go,
  open,
  name,
  counts,
}: Props & { name: string; counts: Record<string, number> }) {
  const posts = state.docs.filter((x) => x.type === "blog");
  const recent = posts
    .filter(
      (x, i) =>
        posts.findIndex(
          (y) => y.data.translationKey === x.data.translationKey,
        ) === i,
    )
    .slice(0, 5);
  const stats = [
    ["blog", "Wpisy na blogu", Newspaper],
    ["pages", "Podstrony", Files],
    ["case-studies", "Case studies", BriefcaseBusiness],
    ["media", "Pliki w mediach", Images],
  ] as const;
  return (
    <>
      <section className="hero">
        <BannerArt />
        <div className="welcome">
          <span>
            <CalendarDays size={16} />
            {new Date().toLocaleDateString("pl-PL", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
          <h1>Cześć, {name}!</h1>
          <div className="row">
            <button className="btn primary" onClick={() => open(newPost())}>
              <Plus />
              Nowy wpis
            </button>
            <button
              className="btn"
              onClick={() =>
                open(state.sections.find((x) => x.id === "home/pl")!)
              }
            >
              <PenLine />
              Edytuj stronę główną
            </button>
          </div>
        </div>
      </section>
      <div className="stats">
        {stats.map(([v, title, I], i) => (
          <button key={v} className="panel stat" onClick={() => go(v)}>
            <span className={"tile t" + i}>
              <I />
            </span>
            <div>
              <span>{title}</span>
              <b>{counts[v]}</b>
            </div>
            <ArrowUpRight size={17} />
          </button>
        ))}
      </div>
      <div className="columns">
        <section className="panel recent">
          <div className="between pad">
            <h2>Najnowsze wpisy</h2>
            <button className="textlink" onClick={() => go("blog")}>
              Wszystkie wpisy <ArrowRight />
            </button>
          </div>
          {recent.map((d) => (
            <button key={d.id} className="recentRow" onClick={() => open(d)}>
              <Thumb doc={d} />
              <span className="details">
                <b>{d.title}</b>
                <small>
                  {date(d.data.updated || d.data.date)}
                  <i /> {d.data.draft ? "Szkic" : categories[d.data.category!]}
                </small>
              </span>
              <span className="badges">
                {langs
                  .filter((l) =>
                    posts.some(
                      (x) =>
                        x.lang === l &&
                        x.data.translationKey === d.data.translationKey,
                    ),
                  )
                  .map((l) => (
                    <span key={l}>{l.toUpperCase()}</span>
                  ))}
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!recent.length && <p className="empty">Dodaj pierwszy wpis.</p>}
        </section>
        <div className="stack">
          <section className="panel pad langCard">
            <div className="between">
              <h2>Wpisy według języka</h2>
              <Languages size={19} />
            </div>
            {langs.map((lang) => {
              const cnt = posts.filter((p) => p.lang === lang).length;
              return (
                <div className="progress" key={lang}>
                  <div className="between">
                    <Flag lang={lang} label />
                    <b>{cnt}</b>
                  </div>
                  <div>
                    <i
                      style={{ width: (100 * cnt) / (posts.length || 1) + "%" }}
                    />
                  </div>
                </div>
              );
            })}
            <button className="textlink" onClick={() => go("translations")}>
              Zarządzaj tłumaczeniami <ArrowRight />
            </button>
          </section>
          <section className="panel pad shortcuts">
            <h2>Szybkie akcje</h2>
            <button onClick={() => go("services")}>
              <Wrench />
              Edytuj usługi
              <ChevronRight />
            </button>
            <button onClick={() => go("media")}>
              <Upload />
              Prześlij obraz
              <ChevronRight />
            </button>
            <button onClick={() => go("seo")}>
              <SearchCheck />
              Sprawdź SEO
              <ChevronRight />
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
const tones: Record<Group, number> = {
  services: 0,
  industries: 3,
  technologies: 1,
  locations: 4,
  pages: 6,
  blog: 5,
  taxonomies: 2,
  "case-studies": 7,
};
function Thumb({ doc: d }: { doc: Doc }) {
  if (d.data.cover)
    return (
      <img className="thumb" src={picture(imageId(d.data.cover))} alt="" />
    );
  const key = d.data.translationKey || "";
  const [tone, Icon] =
    d.group !== "blog"
      ? ([tones[d.group], nav.find((n) => n[0] === d.group)![2]] as const)
      : key === "new-website"
        ? ([0, Monitor] as const)
        : key.includes("schema")
          ? ([1, CodeXml] as const)
          : key.includes("ai")
            ? ([2, Bot] as const)
            : key.includes("audit")
              ? ([3, ClipboardCheck] as const)
              : key.includes("href")
                ? ([4, Globe2] as const)
                : ([5, Link2] as const);
  return (
    <span className={"thumb illu i" + tone}>
      <Icon size={25} strokeWidth={1.8} />
    </span>
  );
}
function Page({
  state,
  open,
  go,
  view,
  act,
  reload,
}: Props & { view: View; act: Action; reload: () => Promise<void> }) {
  const [lang, setLang] = useState<Lang | "">(view === "sections" ? "pl" : ""),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [label, setLabel] = useState(""),
    [sort, order] = useState("date"),
    [message, msg] = useState("");
  const kinds = groupsOf(view),
    blog = view === "blog" || view === "seo";
  const match = (...v: string[]) =>
    v.join(" ").toLowerCase().includes(q.toLowerCase());
  const posts = state.docs.filter((d) => d.type === "blog");
  const list = blog
    ? posts
    : allPages(state).filter((d) => kinds.includes(d.group));
  const labels = [...new Set(list.map((d) => d.label || ""))].filter(Boolean);
  const rows = list
    .filter(
      (d) =>
        (!lang || d.lang === lang) &&
        (!label || d.label === label) &&
        match(d.title, d.url, d.body, d.data.tags?.join(" ") || ""),
    )
    .filter(
      (d) =>
        !status ||
        (status === "issues"
          ? !!seo(d).length
          : status === "example"
            ? d.example
            : status === "own"
              ? !!d.revision
              : status === "template"
                ? !d.revision && !d.section
                : status === "draft"
                  ? d.data.draft
                  : status === "live"
                    ? !d.data.draft
                    : d.data.category === status),
    );
  if (sort === "title")
    rows.sort((a, b) => a.title.localeCompare(b.title, "pl"));
  if (sort === "recent") rows.sort((a, b) => b.time - a.time);
  const tools = (
    <div className="tools">
      <Filter value={q} change={search} placeholder="Szukaj treści…" />
      {view !== "translations" && (
        <Language value={lang} change={setLang} all={view !== "sections"} />
      )}
      {labels.length > 1 && (
        <select
          aria-label="Rodzaj strony"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        >
          <option value="">Wszystkie rodzaje</option>
          {labels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      )}
      {!blog && kinds.length > 0 && view !== "pages" && (
        <select
          aria-label="Filtr"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Każda treść</option>
          <option value="own">Własna treść</option>
          <option value="template">Sam szablon</option>
        </select>
      )}
      {blog && (
        <select
          value={status}
          aria-label="Filtr"
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Wszystkie wpisy</option>
          <option value="draft">Szkice</option>
          <option value="example">Materiały przykładowe</option>
          <option value="live">Widoczne w Astro</option>
          <option value="issues">Uwagi SEO</option>
          {Object.entries(categories).map(([v, n]) => (
            <option value={v} key={v}>
              {n}
            </option>
          ))}
        </select>
      )}
      {(blog || kinds.length > 0) && (
        <select
          aria-label="Sortowanie"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="date">
            {blog ? "Data wpisu" : "Kolejność w witrynie"}
          </option>
          <option value="recent">Ostatnio zmienione</option>
          <option value="title">Alfabetycznie</option>
        </select>
      )}
    </div>
  );
  return (
    <>
      <div className="between wrap heading">
        <h1>{viewName(view)}</h1>
        {view === "blog" && (
          <button
            className="btn primary"
            onClick={() => open(newPost(lang || "pl"))}
          >
            <Plus />
            Nowy wpis
          </button>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
      {view === "media" ? (
        <Library {...{ state, act }} />
      ) : view === "locations" ? (
        <Locations {...{ state, open }} />
      ) : view === "history" ? (
        <section className="panel pad">
          {!state.log.length ? (
            <div className="empty">
              <History />
              <h2>Nie ma jeszcze zmian</h2>
              <p>
                Po zapisaniu treści w CMS znajdziesz tu poprzednie wersje
                plików.
              </p>
            </div>
          ) : (
            state.log.map((r) => (
              <div key={r.key} className="historyRow between wrap">
                <div>
                  <b>
                    {r.action} · {r.title}
                  </b>
                  <small>
                    {new Date(r.time).toLocaleString("pl-PL")} · {r.id}
                  </small>
                </div>
                <button
                  className="btn"
                  disabled={!r.restorable}
                  onClick={async () => {
                    if (
                      confirm(
                        "Cofnąć zmianę tego pliku? Cofnięcie także trafi do historii.",
                      )
                    )
                      try {
                        await act("restore", { key: r.key }, "Cofnięto zmianę");
                      } catch (e) {
                        msg((e as Error).message);
                      }
                  }}
                >
                  <RotateCcw />
                  Cofnij
                </button>
              </div>
            ))
          )}
        </section>
      ) : view === "settings" ? (
        <section className="panel editMain">
          <h2>Adamczyk.TOP</h2>
          <p>Lokalny projekt Astro · website/src</p>
          {state.sections
            .filter((x) => x.lang === "all")
            .map((x) => (
              <button className="sectionRow" key={x.id} onClick={() => open(x)}>
                <SlidersHorizontal />
                {x.title}
                <ChevronRight />
              </button>
            ))}
          <button
            className="btn"
            onClick={async () => {
              try {
                await reload();
                msg("Wczytano aktualne pliki.");
              } catch (e) {
                msg((e as Error).message);
              }
            }}
          >
            <RefreshCw />
            Wczytaj pliki ponownie
          </button>
          <small>
            Panel zapisuje do lokalnych plików strony. Wdrożenie na adamczyk.top
            odbywa się osobno.
          </small>
        </section>
      ) : view === "sections" ? (
        <section className="panel pad">
          {tools}
          {state.sections
            .filter(
              (x) =>
                x.lang === lang &&
                match(x.title, ...x.fields.map((f) => f.value)),
            )
            .map((x) => (
              <button key={x.id} className="sectionRow" onClick={() => open(x)}>
                <SquarePen />
                {x.title}
                <small>{x.fields.length} pól</small>
                <ChevronRight />
              </button>
            ))}
        </section>
      ) : view === "translations" ? (
        <section className="panel pad">
          {tools}
          <p>
            Wybierz język, żeby edytować wersję wpisu. Plus tworzy szkic z kopią
            tekstu do przetłumaczenia.
          </p>
          <Paginate
            key={q}
            items={posts.filter(
              (d, i) =>
                posts.findIndex(
                  (a) => a.data.translationKey === d.data.translationKey,
                ) === i && match(d.title, d.data.translationKey || ""),
            )}
          >
            {(slice) =>
              slice.map((x) => (
                <div key={x.id} className="between wrap translation">
                  <b>{x.title}</b>
                  <div className="row">
                    {langs.map((l) => {
                      const doc = posts.find(
                        (p) =>
                          p.lang === l &&
                          p.data.translationKey === x.data.translationKey,
                      );
                      return (
                        <button
                          key={l}
                          className={"btn " + (!doc ? "dashed" : "")}
                          onClick={() => open(doc || newPost(l, x))}
                        >
                          <Flag lang={l} />
                          {doc ? <PenLine /> : <Plus />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            }
          </Paginate>
        </section>
      ) : (
        <section className="panel pad listing">
          {tools}
          {view === "seo" && (
            <p>
              Wskazówki redakcyjne na podstawie tytułu, opisu i nagłówków wpisu.
            </p>
          )}
          <Paginate items={rows} key={q + lang + sort + status + label}>
            {(slice) =>
              slice.map((x) => (
                <button
                  className="recentRow"
                  key={x.id}
                  onClick={() => open(x)}
                >
                  <Thumb doc={x} />
                  <span className="details">
                    <b>{x.title}</b>
                    <small>
                      {x.label && x.label + " · "}
                      {x.url}
                    </small>
                  </span>
                  {view === "seo" ? (
                    <span className="seoNotes">
                      {seo(x).join(" · ") || "Bez uwag"}
                    </span>
                  ) : (
                    <small>
                      {x.type === "blog"
                        ? x.data.draft
                          ? "Szkic"
                          : date(x.data.date)
                        : x.revision
                          ? "Własna treść"
                          : x.section
                            ? "Teksty strony"
                            : "Szablon"}
                    </small>
                  )}
                  <Flag lang={x.lang} />
                  <PenLine size={16} />
                </button>
              ))
            }
          </Paginate>
        </section>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
