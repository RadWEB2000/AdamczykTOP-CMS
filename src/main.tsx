import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Columns3,
  GalleryHorizontalEnd,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  UserRound,
  UsersRound,
  Newspaper,
  Files,
  BriefcaseBusiness,
  Images,
  PanelsTopLeft,
  Languages,
  FilePenLine,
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
  Zap,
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
  CircleQuestionMark,
  MessageSquareQuote,
} from "lucide-react";
import { ImageStudio } from "./ImageStudio";
import { BlogList, type RowControls } from "./BlogList";
import { Editor, SectionEditor } from "./editor";
import { FaqBase } from "./Faq";
import { Testimonials } from "./Testimonials";
import { canLeaveEditor } from "./protection";
import { MediaManager } from "./MediaManager";
import { Locations } from "./locations";
import { Users } from "./Users";
import {
  ExternalLinks,
  Flag,
  Language,
  LangTabs,
  Filter,
  Modal,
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
  type Versions,
  languages,
  groupPages,
  findAuthor,
} from "./model";
import { pageSeo, sectionSeo, SeoIcon, seoLabel } from "./seo";
import { Tasks } from "./tasks";
import { Reports } from "./reports";
import { Carousel } from "./carousel";
import "./style.css";
import "./tools.css";
import "./editing.css";

const quickLinks = [
  ["home", "Pulpit", LayoutDashboard],
  ["tasks", "Zadania", Columns3],
] as const;
const navGroups = {
  Treści: [
    ["pages", groups.pages, Files],
    ["blog", groups.blog, Newspaper],
    ["case-studies", groups["case-studies"], BriefcaseBusiness],
    ["taxonomies", groups.taxonomies, Tags],
    ["testimonials", "Opinie", MessageSquareQuote],
    ["faq", "Pytania FAQ", CircleQuestionMark],
    ["media", "Media", Images],
    ["sections", "Teksty strony", PanelsTopLeft],
  ],
  Oferta: [
    ["services", groups.services, Wrench],
    ["expertise", "Specjalizacje", Layers],
    ["industries", groups.industries, Building2],
    ["technologies", groups.technologies, Cpu],
    ["locations", groups.locations, MapPin],
  ],
  Marketing: [
    ["reports", "Analityka", ChartNoAxesCombined],
    ["studio", "Generator grafik", ImageIcon],
    ["carousel", "Generator karuzel", GalleryHorizontalEnd],
  ],
  System: [
    ["users", "Użytkownicy", UsersRound],
    ["history", "Historia zmian", History],
    ["settings", "Ustawienia", Settings2],
  ],
} as const;
const nav = [...quickLinks, ...Object.values(navGroups).flat()];
type NavItem = (typeof nav)[number];
type View = NavItem[0];
const nested: View[] = ["industries", "technologies"];
/** Typy treści pokazywane w widoku; widok nadrzędny zbiera podtypy. */
const groupsOf = (view: View): Group[] =>
  view === "expertise"
    ? ["industries", "technologies"]
    : view in groups
      ? [view as Group]
      : [];
type Open = (x: Doc | Section, tab?: string) => void;
const viewName = (v: string) => nav.find((n) => n[0] === v)?.[1] || "Pulpit";

function SidebarNav({ active, go }: { active: View; go: (v: View) => void }) {
  const current = Object.entries(navGroups).find(([, items]) =>
    items.some(([key]) => key === active),
  )?.[0];
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    [current ?? "Treści"]: true,
  });
  useEffect(() => {
    if (current) setExpanded((prev) => ({ ...prev, [current]: true }));
  }, [active, current]);

  const link = ([key, label, Icon]: NavItem) => (
    <button
      key={key}
      className={nested.includes(key) ? "nested" : undefined}
      aria-current={key === active ? "page" : undefined}
      title={label}
      onClick={() => go(key)}
    >
      <Icon />
      <span>{label}</span>
    </button>
  );
  return (
    <nav aria-label="Menu główne">
      {quickLinks.map(link)}
      {Object.entries(navGroups).map(([name, items]) => {
        const id = "nav-" + items[0][0];
        const open = !!expanded[name];
        return (
          <div className="navGroup" key={name}>
            <button
              className="navToggle"
              aria-expanded={open}
              aria-controls={id}
              onClick={() =>
                setExpanded((prev) => ({ ...prev, [name]: !prev[name] }))
              }
            >
              {name}
              <ChevronRight />
            </button>
            <div id={id} className="navItems">
              {items.map(link)}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

const portrait = "assets/images/me/suit-05.webp";
function Brand() {
  return (
    <div className="brand">
      <img src="/favicon.svg" width="42" height="42" alt="" />
      <span>
        Nexus<span>Adamczyk.TOP</span>
      </span>
    </div>
  );
}
function App() {
  const [account, setAccount] = useState<{ name: string; photo: string }>();
  useEffect(() => {
    if (location.hostname !== "nexus.adamczyk.top") return;
    function load() {
      fetch("/auth/account/summary")
        .then((r) => (r.ok ? r.json() : undefined))
        .then(setAccount)
        .catch(() => setAccount(undefined));
    }
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);
  const [state, update] = useState<State>(),
    [error, setError] = useState(""),
    [editor, edit] = useState<Doc | Section>(),
    [saving, setSaving] = useState(false),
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
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search("");
      }
      if (e.key === "Escape") toggle(false);
    };
    const hash = () => {
      const next =
        nav.find((n) => n[0] === location.hash.slice(1))?.[0] || "home";
      if (next === view) return;
      if (saving || !canLeaveEditor()) {
        history.replaceState(null, "", "#" + view);
        return;
      }
      edit(undefined);
      setView(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener("keydown", handle);
    window.addEventListener("hashchange", hash);
    return () => {
      window.removeEventListener("keydown", handle);
      window.removeEventListener("hashchange", hash);
    };
  }, [editor, view, saving]);
  const [visit, setVisit] = useState(0);
  function go(v: View) {
    if (saving || !canLeaveEditor()) return;
    edit(undefined);
    setView(v);
    // Choosing the current view again returns from a form to its list.
    setVisit(visit + 1);
    location.hash = v;
    search(null);
    toggle(false);
    window.scrollTo(0, 0);
  }
  const [sectionTab, keepTab] = useState("");
  const open: Open = (x, tab = "") => {
    if (saving || !canLeaveEditor()) return;
    toggle(false);
    search(null);
    const section = "section" in x ? x.section : undefined;
    edit(section ? state?.sections.find((s) => s.id === section) : x);
    keepTab(tab);
    window.scrollTo(0, 0);
  };
  const openVersion: Open = (x, tab) => {
    open(x, tab);
    // Edytor montuje się od nowa, więc fokus wraca na wybraną zakładkę.
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('.langTabs [aria-selected="true"]')
        ?.focus({ preventScroll: true }),
    );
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
    setSaving(true);
    try {
      const result = await request(route, state.token, payload);
      await reload();
      notify(msg);
      return result;
    } finally {
      setSaving(false);
    }
  };
  const close = () => {
    edit(undefined);
    window.scrollTo(0, 0);
  };
  const owner = findAuthor(state);
  const name = owner?.firstName || "Radosław";
  const surname = owner?.lastName || "Adamczyk";
  const pages = allPages(state);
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
  const menuControls = (
    <>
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
    </>
  );
  const active =
    editor && "group" in editor
      ? editor.group
      : editor
        ? (state.targets.find((t) => t.section === editor.id)?.group ?? view)
        : view;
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
      <aside className="rail" inert={saving}>
        <button
          className="brandBtn"
          aria-label="Nexus — pulpit Adamczyk.TOP"
          onClick={() => go("home")}
        >
          <Brand />
        </button>
        <SidebarNav active={active} go={go} />
        <button className="user" title="Profil" onClick={() => go("users")}>
          <img
            src={
              account?.photo ||
              picture(owner?.photo ? imageId(owner.photo) : portrait)
            }
            alt=""
          />
          <span>
            {account?.name || [name, surname].join(" ")}
            <small>Administrator</small>
          </span>
          <ChevronRight size={16} />
        </button>
      </aside>
      <div className="workspace">
        <header className="bar">
          {menuControls}
          <span className="divider" />
          <span className="crumb">
            Nexus <ChevronRight size={14} />
          </span>
          <strong>{viewName(active)}</strong>
          <button
            className="search"
            title="Wyszukaj"
            onClick={() => search("")}
          >
            <Search size={17} />
            <span>Szukaj w panelu…</span>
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
          {location.hostname === "nexus.adamczyk.top" && (
            <a
              className="icon"
              title="Moje konto"
              aria-label="Moje konto"
              href="https://vault.adamczyk.top/auth/account"
              target="_blank"
              rel="noreferrer"
            >
              <UserRound />
            </a>
          )}
          {location.hostname === "nexus.adamczyk.top" && (
            <form method="post" action="/auth/logout">
              <button
                className="icon"
                type="submit"
                title="Wyloguj ze wszystkich aplikacji"
                aria-label="Wyloguj"
              >
                <LogOut />
              </button>
            </form>
          )}
        </header>
        {editor ? (
          "body" in editor ? (
            <Editor
              key={editor.id || "new-" + editor.lang}
              initial={editor}
              menuControls={menuControls}
              {...{ state, act, close, reload, openVersion }}
            />
          ) : (
            <SectionEditor
              key={editor.id}
              section={editor}
              initialTab={sectionTab}
              {...{ state, act, close, reload, openVersion }}
            />
          )
        ) : (
          <main>
            {view === "studio" ? (
              <>
                <div>
                  <h1>Generator grafik</h1>
                  <p>Okładki wpisów, ilustracje i Open Graph</p>
                </div>
                <div className="panel pad">
                  <ImageStudio {...{ state, act, reload }} />
                </div>
              </>
            ) : view === "tasks" ? (
              <Tasks token={state.token} />
            ) : view === "reports" ? (
              <Reports token={state.token} />
            ) : view === "users" ? (
              <Users key={visit} {...{ state, act, open }} />
            ) : view === "testimonials" ? (
              <Testimonials key={visit} {...{ state, act }} />
            ) : view === "faq" ? (
              <FaqBase {...{ state, act, open }} />
            ) : view === "carousel" ? (
              <Carousel {...{ state, act }} />
            ) : view === "home" ? (
              <Home {...{ state, go, open, name, pages }} />
            ) : (
              <Page key={view} {...{ view, state, open, go, act, reload }} />
            )}
          </main>
        )}
      </div>
      {query !== null && (
        <Modal title="Wyszukaj w panelu" close={() => search(null)}>
          <div className="palette">
            <input
              autoFocus
              aria-label="Wyszukaj w panelu"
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
  pages,
}: Props & { name: string; pages: Doc[] }) {
  const posts = state.docs.filter((x) => x.type === "blog");
  const recent = groupPages(posts).slice(0, 5);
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
              <b>
                {v === "media"
                  ? state.media.length
                  : pages.filter((d) => d.group === v).length}
              </b>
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
          {recent.map(({ doc, versions }) => (
            <ContentRow
              key={doc.id}
              {...{ doc, versions, state, open }}
              recent
            />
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
            <button className="textlink" onClick={() => go("blog")}>
              Wersje językowe wpisów <ArrowRight />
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
            <button onClick={() => go("pages")}>
              <Files />
              Edytuj podstrony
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
function ContentRow({
  doc,
  versions,
  state,
  open,
  recent,
  controls,
}: {
  doc: Doc;
  versions: Versions;
  state: State;
  open: Open;
  recent?: boolean;
  controls?: RowControls;
}) {
  const blog = doc.type === "blog";
  const status = blog
    ? doc.data.draft
      ? "Szkic"
      : date(doc.data.date)
    : doc.revision
      ? "Własna treść"
      : doc.section
        ? "Teksty strony"
        : "Szablon";
  return (
    <div
      className={
        "contentRow" +
        (controls ? " blogRow" : "") +
        (controls?.checked ? " selectedPost" : "")
      }
    >
      {controls && (
        <input
          type="checkbox"
          className="postCheck"
          disabled={!!controls.locked}
          title={controls.locked}
          checked={controls.checked}
          onChange={controls.toggle}
          aria-label={"Zaznacz " + doc.lang.toUpperCase() + " · " + doc.title}
        />
      )}
      <button className="recentRow" onClick={() => open(doc)}>
        <Thumb doc={doc} />
        <span className="details">
          <b>{doc.title}</b>
          <small>
            {doc.lang.toUpperCase()} <i /> {status} <i />{" "}
            {recent ? categories[doc.data.category!] : doc.url}
          </small>
        </span>
      </button>
      {controls?.edit && (
        <button
          className="quickButton"
          title={"Szybka edycja · " + doc.lang.toUpperCase()}
          aria-label={
            "Szybka edycja · " + doc.lang.toUpperCase() + " · " + doc.title
          }
          onClick={controls.edit}
        >
          <Zap size={15} />
          <span>Szybka edycja</span>
        </button>
      )}
      <div
        className="versions"
        role="group"
        aria-label={"Wersje językowe · " + doc.title}
      >
        {(["pl", "es", "en"] as const).map((lang) => {
          const version = versions[lang];
          const draft = version?.data.draft;
          const template =
            version && !blog && !version.section && !version.revision;
          const result = version && pageSeo(version, state);
          const ActionIcon = !version
            ? Plus
            : draft
              ? FilePenLine
              : template
                ? PanelsTopLeft
                : PenLine;
          const action = version
            ? (draft ? "Edytuj szkic" : template ? "Szablon" : "Edytuj") +
              " · " +
              version.title
            : blog
              ? "Dodaj tłumaczenie jako szkic"
              : "Brak strony w witrynie";
          const label =
            languages[lang] +
            " · " +
            action +
            (result ? " · " + seoLabel(result) : "");
          return (
            <button
              key={lang}
              className={version ? (draft ? "draft" : "") : "absent"}
              title={label}
              aria-label={label}
              disabled={!version && !blog}
              onClick={() => open(version ?? newPost(lang, doc))}
            >
              {result && <SeoIcon result={result} />}
              {lang.toUpperCase()}
              {version || blog ? <ActionIcon size={14} /> : "—"}
            </button>
          );
        })}
      </div>
    </div>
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
    blog = view === "blog";
  const match = (...v: string[]) =>
    v.join(" ").toLowerCase().includes(q.toLowerCase());
  const list =
    view === "locations" || !kinds.length
      ? []
      : allPages(state).filter((d) => kinds.includes(d.group));
  const labels = [...new Set(list.map((d) => d.label || ""))].filter(Boolean);
  if (sort === "title")
    list.sort((a, b) => a.title.localeCompare(b.title, "pl"));
  if (sort === "recent") list.sort((a, b) => b.time - a.time);
  const rows = groupPages(list, (d) => {
    if ((lang && d.lang !== lang) || (label && d.label !== label)) return false;
    if (
      !match(
        d.title,
        d.url,
        d.body,
        d.data.tags?.join(" ") || "",
        d.data.translationKey || "",
      )
    )
      return false;
    switch (status) {
      case "":
        return true;
      case "issues":
        return ["yellow", "red"].includes(pageSeo(d, state).color);
      case "example":
        return !!d.example;
      case "own":
        return !!d.revision;
      case "template":
        return !d.revision && !d.section;
      case "draft":
        return !!d.data.draft;
      case "live":
        return !d.data.draft;
      default:
        return d.data.category === status;
    }
  });
  const tools = (
    <div className="tools">
      <Filter value={q} change={search} placeholder="Szukaj treści…" />
      {view !== "sections" && <Language value={lang} change={setLang} />}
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
          <option value="live">Opublikowane</option>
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
        <MediaManager {...{ state, act }} />
      ) : view === "locations" ? (
        <Locations {...{ state, act, open }} />
      ) : view === "history" ? (
        <section className="panel pad">
          {!state.log.length ? (
            <div className="empty">
              <History />
              <h2>Nie ma jeszcze zmian</h2>
              <p>
                Po zapisaniu treści w panelu znajdziesz tu poprzednie wersje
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
          <p>Nexus · projekt Astro</p>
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
            Nexus zapisuje zmiany w plikach projektu. Publikacja na adamczyk.top
            odbywa się osobno.
          </small>
        </section>
      ) : view === "sections" ? (
        <section className="panel pad">
          <LangTabs
            id="sections"
            label="Język tekstów"
            value={lang || "pl"}
            change={setLang}
          />
          <div
            role="tabpanel"
            id="sections-panel"
            aria-labelledby={"sections-tab-" + lang}
          >
            {tools}
            {state.sections
              .filter(
                (x) =>
                  x.lang === lang &&
                  match(x.title, ...x.fields.map((f) => f.value)),
              )
              .map((x) => (
                <button
                  key={x.id}
                  className="sectionRow"
                  onClick={() => open(x)}
                >
                  <SquarePen />
                  {x.title}
                  <small>{x.fields.length} pól</small>
                  {state.targets.some((t) => t.section === x.id) && (
                    <SeoIcon result={sectionSeo(x, state)} />
                  )}
                  <ChevronRight />
                </button>
              ))}
          </div>
        </section>
      ) : (
        <section className="panel pad listing">
          {tools}
          <div className="versionKey">
            <span>
              <PenLine size={14} /> Edytuj
            </span>
            {!blog && view !== "pages" && (
              <span>
                <PanelsTopLeft size={14} /> Szablon
              </span>
            )}
            {blog && (
              <>
                <span>
                  <FilePenLine size={14} /> Szkic
                </span>
                <span>
                  <Plus size={15} /> Dodaj tłumaczenie
                </span>
              </>
            )}
            <span className="seoKey">
              SEO
              <i className="seoIcon green" /> Bez uwag
              <i className="seoIcon yellow" /> Do poprawy
              <i className="seoIcon red" /> Braki
              <i className="seoIcon black" /> Brak danych
            </span>
          </div>
          <BlogList
            rows={rows}
            posts={blog}
            act={act}
            key={JSON.stringify([q, lang, sort, status, label])}
            render={({ doc, versions }, controls) => (
              <ContentRow
                key={doc.id}
                {...{ doc, versions, state, open, controls }}
              />
            )}
          />
        </section>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
