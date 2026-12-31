import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { BodyHandle } from "./BodyEditor";
import { highlight } from "./codeHighlight";
import { SeoPanel, SeoScore } from "./SeoPanel";
import { articleFragment, useSeoReport } from "./seoReport";
import {
  ArrowLeft,
  WandSparkles,
  FileText,
  PanelRight,
  CalendarDays,
  X,
  ChevronDown,
  Layers,
  Check,
  Save,
  Archive,
  ImagePlus,
  Eye,
  PenLine,
  ExternalLink,
} from "lucide-react";
import {
  categories,
  langs,
  languages,
  groups,
  type Action,
  type Data,
  type Doc,
  type State,
  type Section,
  relative,
  slugify,
  picture,
  imageId,
  isDistrict,
  authorName,
  findAuthor,
  newPost,
  versionsOf,
  type Lang,
} from "./model";
import { DocumentFaq } from "./Faq";
import { resolveFaq } from "./faqSearch";
import { PageTestimonials } from "./Testimonials";
import { useProtection } from "./protection";
import { ImageStudio, PageImage } from "./ImageStudio";
import { LangTabs, Library, Modal, Filter } from "./parts";
import { template, Relations } from "./templates";
import { pageSeo, sectionSeo, SeoDetails } from "./seo";
import "./documentEditor.css";
const BodyEditor = lazy(() => import("./BodyEditor"));
function Preview({ doc, faq }: { doc: Doc; faq: { q: string; a: string }[] }) {
  const { data: d, body } = doc;
  const tree = articleFragment(body);
  if (!tree) return <p>Brak podglądu</p>;
  tree.querySelectorAll("img").forEach((img) => {
    const src = imageId(img.getAttribute("src") || "");
    if (src.startsWith("assets/images/")) img.src = picture(src, false);
    else img.remove();
  });
  tree.querySelectorAll("a").forEach((a) => {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    const href = a.getAttribute("href");
    if (href?.startsWith("/")) a.href = "https://adamczyk.top" + href;
  });
  tree.querySelectorAll("pre code[class*='language-']").forEach((code) => {
    const html = highlight(
      code.textContent || "",
      code.className.replace(/^.*?language-/, ""),
    );
    if (html !== null) code.innerHTML = html;
  });
  const block = document.createElement("div");
  block.append(tree);
  return (
    <article className="preview">
      <h1>{d.title || doc.title || "Bez tytułu"}</h1>
      <p>{d.lede || d.description}</p>
      {d.cover && <img src={picture(imageId(d.cover), false)} alt="" />}
      <div dangerouslySetInnerHTML={{ __html: block.innerHTML }} />
      {faq.map(({ q, a }, i) => (
        <details key={i}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </article>
  );
}
type Common = {
  act: Action;
  close: () => void;
  state: State;
  reload: () => Promise<void>;
};
export function Editor({
  initial,
  reload,
  state,
  act,
  close,
  menuControls,
  openVersion,
}: Common & {
  initial: Doc;
  menuControls: ReactNode;
  openVersion: (doc: Doc) => void;
}) {
  const [studio, generate] = useState<"cover" | "body" | "og">();
  const [doc, set] = useState(initial),
    [preview, show] = useState(false),
    [library, pick] = useState(""),
    [busy, saving] = useState(false),
    [error, err] = useState("");
  const defaults = template(doc, state);
  const author = findAuthor(state, doc.data.author);
  const [scope, selectScope] = useState<number>();
  const d = doc.data,
    type = doc.type,
    blog = type === "blog",
    district = isDistrict(doc),
    isNew = !initial.revision,
    slug = doc.slug || slugify(d.title || "");
  const id = blog
    ? "content/blog/" + doc.lang + "/" + slug + ".md"
    : district && isNew
      ? doc.parent!.slice(0, -3) + "/" + slug + ".md"
      : doc.id;
  const versions = versionsOf(state, initial);
  const saved = Object.values(versions);
  // Nowy, niepowiązany wpis nie ma jeszcze wersji, więc wybiera język z listy.
  const translated = blog ? saved.length > 0 : saved.length > 1;
  const bodyEditor = useRef<BodyHandle>(null);
  const [sidebar, setSidebar] = useState(
    () => !window.matchMedia("(max-width: 800px)").matches,
  );
  const [tab, setTab] = useState<"document" | "block" | "seo">("document");
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [inspector, setInspector] = useState<HTMLDivElement | null>(null);
  const [stats, setStats] = useState<HTMLDivElement | null>(null);
  const socialPanel = useRef<HTMLDetailsElement>(null);
  const seoPanel = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const title = d.title || (blog ? "Nowy wpis" : defaults.title);
  const kind = blog ? "Wpis" : "Strona";
  const seo = pageSeo(doc, state, defaults);
  const report = useSeoReport(doc, defaults, seo, slug);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 800px)");
    const resize = () => setSidebar(!mobile.matches);
    const escape = (event: KeyboardEvent) => {
      if (
        mobile.matches &&
        event.key === "Escape" &&
        !document.querySelector("dialog[open]")
      )
        setSidebar(false);
    };
    mobile.addEventListener("change", resize);
    window.addEventListener("keydown", escape);
    return () => {
      mobile.removeEventListener("change", resize);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  function openSeo() {
    setSidebar(true);
    setTab("seo");
    requestAnimationFrame(() => seoPanel.current?.scrollTo(0, 0));
  }
  function openSocial() {
    setTab("document");
    requestAnimationFrame(() => {
      if (!socialPanel.current) return;
      socialPanel.current.open = true;
      socialPanel.current.scrollIntoView({ block: "start" });
    });
  }
  const dirty = JSON.stringify(doc) !== JSON.stringify(initial);
  useProtection(dirty);
  if (scope !== undefined && defaults.blocks[scope])
    return (
      <SectionEditor
        section={defaults.blocks[scope]}
        state={state}
        reload={reload}
        act={act}
        close={() => {
          selectScope(undefined);
          window.scrollTo(0, 0);
        }}
      />
    );
  function patch(data: Partial<Data>) {
    set((current) => ({ ...current, data: { ...current.data, ...data } }));
  }
  async function save(archive = false) {
    if (
      archive &&
      !confirm("Przenieść dokument do historii i usunąć go z plików Astro?")
    )
      return;
    saving(true);
    err("");
    const data = { ...d };
    if (blog) data.translationKey = data.translationKey?.trim() || slug;
    for (const key of Object.keys(data) as (keyof Data)[]) {
      const v = data[key];
      if (v === "" || (Array.isArray(v) && !v.length)) delete data[key];
    }
    try {
      await act(
        archive ? "archive" : "document",
        {
          id,
          data,
          body: doc.body,
          revision: initial.revision,
          clearExample: !!initial.example && !doc.example,
        },
        archive ? "Zarchiwizowano dokument" : "Zapisano w projekcie Astro",
      );
      close();
    } catch (e) {
      err((e as Error).message);
    } finally {
      saving(false);
    }
  }
  return (
    <main className="editorPage documentEditor" data-sidebar={sidebar}>
      <header className="documentBar">
        <div className="docActions">
          {menuControls}
          <span className="divider" />
          <button
            className="docBack"
            title="Wróć"
            aria-label="Wróć"
            disabled={busy}
            onClick={() => {
              if (!dirty || confirm("Odrzucić niezapisane zmiany?")) close();
            }}
          >
            <ArrowLeft size={17} />
            <span>Wróć</span>
          </button>
        </div>
        <h1 className="documentName" title={title}>
          {preview
            ? "Podgląd"
            : blog
              ? isNew
                ? "Nowy wpis"
                : "Edycja wpisu"
              : "Edycja strony"}
        </h1>
        <div className="docActions">
          {doc.url && (
            <a
              className="icon livePage"
              href={"https://adamczyk.top" + doc.url}
              target="_blank"
              rel="noreferrer"
              title="Otwórz stronę"
            >
              <ExternalLink />
            </a>
          )}
          <button
            className="icon"
            title={preview ? "Edycja" : "Podgląd"}
            aria-label={preview ? "Edycja" : "Podgląd"}
            aria-pressed={preview}
            disabled={busy}
            onClick={() => {
              show(!preview);
              if (tab === "block") setTab("document");
              canvas.current?.scrollTo(0, 0);
            }}
          >
            {preview ? <PenLine /> : <Eye />}
          </button>
          <SeoScore
            score={report.score}
            open={sidebar && tab === "seo"}
            onClick={openSeo}
          />
          <button
            className="icon toggleInspector"
            title="Panel ustawień"
            aria-label="Panel ustawień"
            aria-controls="documentOptions"
            aria-expanded={sidebar}
            onClick={() => setSidebar(!sidebar)}
          >
            <PanelRight />
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => save()}
          >
            {busy
              ? "Zapisywanie…"
              : d.draft
                ? "Zapisz szkic"
                : "Zapisz w Astro"}
          </button>
        </div>
      </header>
      <div className="documentCanvas" ref={canvas}>
        {error && (
          <p role="alert" className="docError">
            {error}
          </p>
        )}
        {translated && (
          <LangTabs
            id="version"
            label="Wersja językowa"
            manual
            value={initial.lang}
            disabled={busy}
            change={(lang) =>
              openVersion(
                versions[lang] ??
                  newPost(lang, versions[initial.lang] ?? saved[0]),
              )
            }
            tab={(lang) => {
              const version = versions[lang];
              if (version) return version.data.draft ? { note: "szkic" } : {};
              return {
                missing: true,
                disabled: !blog,
                note: !blog
                  ? "brak strony w witrynie"
                  : lang === initial.lang
                    ? "nowe tłumaczenie"
                    : "dodaj tłumaczenie",
              };
            }}
          />
        )}
        <div
          className="paper"
          {...(translated && {
            role: "tabpanel",
            id: "version-panel",
            "aria-labelledby": "version-tab-" + initial.lang,
          })}
        >
          <div className="editActions" hidden={preview} ref={setToolbar} />
          {preview && (
            <Preview
              faq={
                d.faq?.length
                  ? resolveFaq(state, d.faq, doc.lang)
                  : defaults.faq
              }
              doc={{
                ...doc,
                title: defaults.title,
                body: doc.body.trim() ? doc.body : defaults.article,
                data: {
                  ...d,
                  lede: d.lede || defaults.lede,
                },
              }}
            />
          )}
          <div hidden={preview}>
            <section className="editMain writing">
              {blog || district ? (
                <textarea
                  rows={1}
                  autoFocus={isNew}
                  onFocus={() => {
                    if (tab === "block") setTab("document");
                  }}
                  className="titleInput"
                  aria-label={blog ? "Tytuł wpisu" : "Nazwa dzielnicy"}
                  placeholder={blog ? "Tytuł wpisu" : "Nazwa dzielnicy"}
                  value={d.title || ""}
                  onChange={(e) =>
                    patch({ title: e.target.value.replace(/\n/g, " ") })
                  }
                />
              ) : (
                <>
                  <small>
                    {doc.label} · {doc.lang.toUpperCase()}
                  </small>
                  <h2>{defaults.title}</h2>
                </>
              )}
              {!blog && (
                <label>
                  Wprowadzenie
                  <textarea
                    placeholder={defaults.lede || "Wprowadzenie pod nagłówkiem"}
                    rows={4}
                    value={d.lede || ""}
                    onChange={(e) => patch({ lede: e.target.value })}
                  />
                </label>
              )}
              {!blog && (
                <strong>
                  {type === "case-studies"
                    ? "Opis realizacji"
                    : doc.group === "locations"
                      ? "Artykuł o lokalizacji"
                      : doc.group === "services"
                        ? "Treść usługi"
                        : doc.group === "technologies"
                          ? "Artykuł o technologii"
                          : doc.group === "industries"
                            ? "Treść specjalizacji"
                            : "Treść strony"}
                </strong>
              )}
              {!doc.body.trim() && defaults.article && (
                <div className="inherited">
                  <details>
                    <summary>Artykuł generowany przez Astro</summary>
                    <p style={{ whiteSpace: "pre-line" }}>{defaults.article}</p>
                  </details>
                  <button
                    className="textlink"
                    onClick={() => set({ ...doc, body: defaults.article })}
                  >
                    Skopiuj artykuł do edycji
                  </button>
                </div>
              )}
              <Suspense fallback={<small>Wczytywanie edytora…</small>}>
                <BodyEditor
                  ref={bodyEditor}
                  state={state}
                  act={act}
                  relative={(image) => relative(id, image)}
                  slots={{ toolbar, footer, inspector, stats }}
                  selectBlock={() => {
                    if (tab !== "seo") setTab("block");
                  }}
                  openBlock={() => {
                    setSidebar(true);
                    setTab("block");
                  }}
                  value={doc.body}
                  change={(body) => set((current) => ({ ...current, body }))}
                  pick={() => pick("body")}
                  generate={() => generate("body")}
                />
              </Suspense>
            </section>
          </div>
        </div>
      </div>
      <div className="documentFoot">
        <div ref={setFooter} className="docModes" hidden={preview} />
        {preview && <small>Podgląd</small>}
        <small className={dirty ? "unsaved" : undefined}>
          {dirty ? "Niezapisane zmiany" : languages[doc.lang]}
        </small>
      </div>
      {sidebar && (
        <button
          className="docShade"
          aria-label="Zamknij panel boczny"
          onClick={() => setSidebar(false)}
        />
      )}
      <aside
        className="documentOptions"
        id="documentOptions"
        hidden={!sidebar}
        aria-label="Ustawienia edytora"
      >
        <div className="optionTabs">
          <button
            aria-pressed={tab === "document"}
            onClick={() => setTab("document")}
          >
            {kind}
          </button>
          <button
            aria-pressed={tab === "block"}
            disabled={preview}
            onClick={() => setTab("block")}
          >
            Blok
          </button>
          <button aria-pressed={tab === "seo"} onClick={openSeo}>
            SEO
          </button>
          <button
            className="icon"
            title="Zamknij ustawienia"
            onClick={() => setSidebar(false)}
          >
            <X />
          </button>
        </div>
        <div
          className="optionScroll"
          hidden={tab !== "block"}
          ref={setInspector}
        />
        <div className="optionScroll" hidden={tab !== "seo"} ref={seoPanel}>
          <SeoPanel
            {...{ doc, seo, report, patch, openSocial }}
            changeSlug={(slug) => set((current) => ({ ...current, slug }))}
            defaultDescription={defaults.description}
            socialImage={
              blog
                ? imageId(d.ogImage || d.cover || "")
                : state.social.images[doc.url.replace(/\/$/, "") || "/"]
            }
          />
        </div>
        <div className="optionScroll" hidden={tab !== "document"}>
          <section className="docSection introOptions">
            <div className="docCaption">
              {blog ? <ImagePlus size={17} /> : <FileText size={17} />}
              <b>{blog ? "Okładka wpisu" : title}</b>
            </div>
            {blog && d.cover && (
              <button
                className="coverEdit"
                title="Zmień okładkę"
                onClick={() => pick("cover")}
              >
                <img alt="Okładka" src={picture(imageId(d.cover), false)} />
              </button>
            )}
            {blog && (
              <div className="byline">
                <button className="textlink" onClick={() => generate("cover")}>
                  <WandSparkles />
                  Generuj grafikę
                </button>
                <button className="textlink" onClick={() => pick("cover")}>
                  <ImagePlus />
                  Wybierz zdjęcie
                </button>
                {d.cover && (
                  <button
                    className="textlink"
                    onClick={() => patch({ cover: undefined })}
                  >
                    Usuń okładkę
                  </button>
                )}
              </div>
            )}
            <div className="docStats" ref={setStats} />
            {doc.time > 0 && !isNew && (
              <small className="docTime">
                <CalendarDays size={13} />
                Ostatnia edycja {new Date(doc.time).toLocaleDateString("pl-PL")}
              </small>
            )}
          </section>
          <section className="docSection editMain docFields">
            {!translated && (
              <label>
                Język
                <select
                  value={doc.lang}
                  disabled={!isNew || !blog}
                  onChange={(e) =>
                    set({ ...doc, lang: e.target.value as Doc["lang"] })
                  }
                >
                  {langs.map((l) => (
                    <option key={l} value={l}>
                      {languages[l]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {blog ? (
              <>
                <label>
                  Status
                  <select
                    value={d.draft ? "draft" : "live"}
                    onChange={(e) =>
                      patch({
                        draft: e.target.value === "draft" ? true : undefined,
                      })
                    }
                  >
                    <option value="draft">Szkic</option>
                    <option value="live">Widoczny po wdrożeniu</option>
                  </select>
                </label>
                <label>
                  Data wpisu
                  <input
                    type="date"
                    value={d.date}
                    onChange={(e) => patch({ date: e.target.value })}
                  />
                </label>
                <label>
                  Adres wpisu
                  <input
                    placeholder={slug || "adres-wpisu"}
                    value={doc.slug}
                    disabled={!isNew}
                    onChange={(e) => set({ ...doc, slug: e.target.value })}
                  />
                </label>
                <label>
                  Autor
                  <select
                    aria-label="Autor"
                    value={author ? (author.owner ? "" : author.id) : d.author}
                    onChange={(e) => patch({ author: e.target.value })}
                  >
                    {state.authors.list.map((a) => (
                      <option key={a.id} value={a.owner ? "" : a.id}>
                        {authorName(a)}
                      </option>
                    ))}
                    {d.author && !author && (
                      <option value={d.author}>{d.author} (bez profilu)</option>
                    )}
                  </select>
                </label>
                <label>
                  Kategoria
                  <select
                    value={d.category}
                    onChange={(e) =>
                      patch({ category: e.target.value as Data["category"] })
                    }
                  >
                    {Object.entries(categories).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Aktualizacja
                  <input
                    type="date"
                    value={d.updated || ""}
                    onChange={(e) => patch({ updated: e.target.value })}
                  />
                </label>
                <label>
                  Klucz tłumaczenia
                  <input
                    value={d.translationKey || ""}
                    placeholder={slug}
                    onChange={(e) => patch({ translationKey: e.target.value })}
                  />
                </label>
              </>
            ) : (
              doc.label && (
                <p>
                  {doc.label}
                  {district &&
                    " · " +
                      state.targets.find((t) => t.id === doc.parent)?.title}
                </p>
              )
            )}
            {doc.url && !blog && (
              <a
                className="textlink docUrl"
                href={"https://adamczyk.top" + doc.url}
                target="_blank"
                rel="noreferrer"
              >
                {doc.url}
                <ExternalLink />
              </a>
            )}
            {district && isNew && (
              <>
                <label>
                  Adres dzielnicy
                  <input
                    placeholder={slug || "nazwa-dzielnicy"}
                    value={doc.slug}
                    onChange={(e) => set({ ...doc, slug: e.target.value })}
                  />
                </label>
                <small>
                  Zapis utworzy nową stronę pod adresem miasta. Potrzebna jest
                  nazwa i treść.
                </small>
              </>
            )}
            {isNew && !blog && !district && (
              <small>
                {doc.label === "Miasto"
                  ? "Ta strona korzysta z szablonu. Twoja treść zastąpi cały artykuł o mieście."
                  : "Ta strona korzysta z szablonu. Wypełnij tylko to, co chcesz dodać lub zmienić."}
              </small>
            )}
          </section>
          {type !== "case-studies" && (
            <section className="editMain docSection">
              <label>
                Opis strony
                <textarea
                  placeholder={defaults.description}
                  value={d.description || ""}
                  onChange={(e) => patch({ description: e.target.value })}
                />
                <small>
                  {(d.description || defaults.description).length} znaków{" "}
                  {!d.description && defaults.description ? "· z szablonu" : ""}
                </small>
              </label>
            </section>
          )}
          {type !== "case-studies" && (
            <DocumentFaq
              {...{ state, act, doc, title }}
              template={defaults.faq}
              change={(update) =>
                set((current) => ({
                  ...current,
                  data: {
                    ...current.data,
                    faq: update(current.data.faq || []),
                  },
                }))
              }
            />
          )}
          {state.targets.some((t) => t.id === doc.id && t.testimonials) && (
            <details className="docGroup">
              <summary>
                Opinie na stronie <ChevronDown size={16} />
              </summary>
              <div className="editMain">
                <PageTestimonials pageId={doc.id} {...{ state, act }} />
              </div>
            </details>
          )}
          <details className="docGroup" ref={socialPanel}>
            <summary>
              Open Graph <ChevronDown size={16} />
            </summary>
            <div className="editMain">
              {!blog && (
                <PageImage
                  {...{ state, act, reload }}
                  pageId={doc.id}
                  title={defaults.title}
                  tag={groups[doc.group]}
                />
              )}
              {blog && (
                <div className="postGraphics">
                  <button className="btn" onClick={() => generate("og")}>
                    <WandSparkles />
                    Generuj Open Graph
                  </button>
                  {d.ogImage && (
                    <img alt="Open Graph" src={picture(imageId(d.ogImage))} />
                  )}
                  <div className="between wrap">
                    <button className="textlink" onClick={() => pick("og")}>
                      {d.ogImage ? "Zmień" : "Wybierz z mediów"}
                    </button>
                    {d.ogImage && (
                      <button
                        className="textlink"
                        onClick={() => patch({ ogImage: undefined })}
                      >
                        Usuń Open Graph
                      </button>
                    )}
                  </div>
                  {!d.ogImage && d.cover && (
                    <small>Przy udostępnianiu zostanie użyta okładka.</small>
                  )}
                </div>
              )}
            </div>
          </details>
          {blog && (
            <details className="docGroup">
              <summary>
                Bio autora{d.authorBio?.trim() ? " · własne" : ""}{" "}
                <ChevronDown size={16} />
              </summary>
              <div className="editMain">
                <label>
                  Bio w tym wpisie
                  <textarea
                    rows={5}
                    maxLength={1500}
                    placeholder={defaults.authorBio || "Brak bio w tym języku"}
                    value={d.authorBio || ""}
                    onChange={(e) => patch({ authorBio: e.target.value })}
                  />
                </label>
                <small>
                  {d.authorBio?.trim()
                    ? "To bio zobaczysz tylko w tym wpisie."
                    : "Puste pole korzysta z bio ustawionego w System → Użytkownicy."}
                </small>
                <div className="bioActions">
                  {!d.authorBio?.trim() && defaults.authorBio && (
                    <button
                      className="textlink"
                      onClick={() => patch({ authorBio: defaults.authorBio })}
                    >
                      <PenLine />
                      Dostosuj globalne bio
                    </button>
                  )}
                  {d.authorBio && (
                    <button
                      className="textlink"
                      onClick={() => patch({ authorBio: "" })}
                    >
                      Przywróć globalne bio
                    </button>
                  )}
                </div>
              </div>
            </details>
          )}
          {blog && (
            <details className="docGroup">
              <summary>
                Tagi i powiązania <ChevronDown size={16} />
              </summary>
              <div className="editMain">
                <label>
                  Tagi
                  <input
                    placeholder="Oddzielaj przecinkami"
                    defaultValue={d.tags?.join(", ")}
                    onChange={(e) =>
                      patch({
                        tags: e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </label>
                <Relations {...{ state, doc, patch }} />
              </div>
            </details>
          )}
          {defaults.blocks.length > 0 && (
            <section className="docSection editMain">
              <h2>Teksty szablonu</h2>
              <small>
                Puste pola korzystają z ustawień Astro. Poniższe teksty mają
                osobny zapis i mogą pojawiać się na wielu stronach.
              </small>
              {defaults.blocks.map((s, i) => (
                <button
                  className="textlink"
                  key={i}
                  onClick={() => {
                    selectScope(i);
                    window.scrollTo(0, 0);
                  }}
                >
                  {s.title} ({s.fields.length})
                </button>
              ))}
            </section>
          )}
          {!isNew && (
            <button
              className="btn danger"
              disabled={busy}
              onClick={() => save(true)}
            >
              <Archive />
              Archiwizuj dokument
            </button>
          )}
          {initial.example && (
            <label className="row example">
              <input
                type="checkbox"
                checked={!doc.example}
                onChange={(e) => set({ ...doc, example: !e.target.checked })}
              />
              Tekst jest gotowy. Usuń oznaczenie materiału przykładowego z pliku
              przy zapisie.
            </label>
          )}
          <small className="docNote">
            Zapis aktualizuje plik w projekcie. Publikacja wymaga wdrożenia
            witryny.
          </small>
        </div>
      </aside>
      {studio && (
        <Modal large title="Generator grafik" close={() => generate(undefined)}>
          <ImageStudio
            {...{ state, act, reload, blog }}
            initial={studio}
            title={d.title || defaults.title}
            tag={d.category ? categories[d.category] : groups[doc.group]}
            apply={(images, alt) => {
              if (images.body)
                bodyEditor.current?.image(relative(id, images.body), alt);
              else
                patch({
                  ...(images.cover && { cover: relative(id, images.cover) }),
                  ...(images.og && { ogImage: relative(id, images.og) }),
                });
              generate(undefined);
            }}
          />
        </Modal>
      )}
      {library && (
        <Modal title="Wybierz obraz" close={() => pick("")} large>
          <Library
            state={state}
            act={act}
            pick={(image) => {
              if (library === "og") patch({ ogImage: relative(id, image) });
              else if (library === "cover")
                patch({ cover: relative(id, image) });
              else
                bodyEditor.current?.image(relative(id, image), "Opis zdjęcia");
              pick("");
            }}
          />
        </Modal>
      )}
    </main>
  );
}

const labels: Record<string, string> = {
  question: "Pytanie",
  seo: "Zagadnienia SEO",
  faq: "Pytania i odpowiedzi",
  q: "Pytanie",
  a: "Odpowiedź",
  article: "Artykuł",
  city: "Miasto",
  region: "Region",
  district: "Dzielnica",
  topics: "Specjalizacje",
  industry: "Branża",
  business: "Typ biznesu",
  platform: "Platforma",
  tech: "Technologia",
  country: "Państwo",
  service: "Kategoria usług",
  subservice: "Usługa",
  topicFaq: "FAQ specjalizacji",
  hero: "Sekcja główna",
  title: "Tytuł",
  meta: "Metadane",
  description: "Opis",
  eyebrow: "Nadtytuł",
  lede: "Wprowadzenie",
  primary: "Przycisk główny",
  secondary: "Drugi przycisk",
  label: "Etykieta",
  text: "Tekst",
  more: "Więcej",
  items: "Elementy",
  clients: "Klienci",
  services: "Usługi",
  approach: "Proces",
  steps: "Kroki",
  about: "O mnie",
  expertise: "Specjalizacje",
  cases: "Projekty",
  calculator: "Kalkulator",
  testimonials: "Opinie",
  final: "Zakończenie",
  portraitAlt: "Opis portretu",
  photoAlt: "Opis zdjęcia",
  points: "Punkty",
  markets: "Rynki",
  link: "Odnośnik",
  metaTitle: "Tytuł SEO",
  metaDescription: "Opis SEO",
  givenName: "Imię",
  familyName: "Nazwisko",
  CONTACT_PHONE: "Telefon",
  CONTACT_ADDRESS: "Adres",
  CONTACT_HOURS: "Godziny",
  CONTACT_EMAIL: "E-mail",
  start: "Od",
  end: "Do",
  hubs: "Grupy usług",
  subs: "Podusługi",
  columns: "Kolumny",
  links: "Linki",
  recommendations: "Opinie",
  profile: "Profil",
  paragraphs: "Akapity",
  related: "Powiązane",
  facts: "Fakty",
  value: "Wartość",
  role: "Stanowisko",
  intro: "Wstęp",
};
export function SectionEditor({
  section,
  state,
  reload,
  act,
  close,
  initialTab = "",
  openVersion,
}: Common & {
  section: Section;
  initialTab?: string;
  openVersion?: (section: Section, tab: string) => void;
}) {
  const [changes, modify] = useState<Record<string, string>>({}),
    [q, search] = useState(""),
    [error, err] = useState(""),
    [busy, saving] = useState(false);
  const [tab, choose] = useState(initialTab);
  const fields = section.fields
    .map((f) => ({
      ...f,
      label: f.key
        .replace(/^aboutPage\./, "")
        .replace(/^PLATFORM_INFO\.([^.]+)\.text\./, "$1.")
        .replace(/^walkthroughs\.(\d+)\./, "Projekt $1.")
        .replace(/^(pl|en|es)\.items\.\d+\.links\.\d+\./, "")
        .split(".")
        .filter((k) => k !== section.lang)
        .map(
          (k) =>
            labels[k] ||
            (/^\d+$/.test(k)
              ? String(Number(k) + 1)
              : k.replace(/([a-z])([A-Z])/g, "$1 $2")),
        )
        .join(" / "),
    }))
    .map((f) => ({
      ...f,
      group: f.label.includes(" / ") ? f.label.split(" / ")[0] : "Ogólne",
    }));
  const tabs = Array.from(new Set(fields.map((f) => f.group)));
  const active = tabs.includes(tab) ? tab : tabs[0];
  const filtered = fields.filter((f) =>
    q.trim()
      ? (f.label + " " + (changes[f.key] ?? f.value))
          .toLowerCase()
          .includes(q.trim().toLowerCase())
      : f.group === active,
  );
  const titleField = fields.find((f) => f.label === "Metadane / Tytuł");
  const descriptionField = fields.find((f) => f.label === "Metadane / Opis");
  const graphicTitle = titleField
    ? (changes[titleField.key] ?? titleField.value)
    : section.title;
  const version = (lang: Lang) =>
    state.sections.find(
      (s) => s.id === section.id.replace(/[^/]+$/, "") + lang,
    );
  const modifiedCount = Object.keys(changes).length;
  const dirty = modifiedCount > 0;
  useProtection(dirty);
  return (
    <main className="editorPage">
      <div className="sticky between wrap editBar">
        <div className="row">
          <button
            className="back"
            disabled={busy}
            onClick={() => {
              if (!dirty || confirm("Odrzucić zmiany?")) close();
            }}
          >
            <ArrowLeft />
            Wróć
          </button>
          <div className="editHeading">
            <h1>{section.title}</h1>
            <small>
              {section.lang !== "all" && languages[section.lang] + " · "}
              {dirty
                ? "Zmienione pola · " + modifiedCount
                : "Liczba pól · " + section.fields.length}
            </small>
          </div>
        </div>
        <button
          className="btn primary"
          disabled={!dirty || busy}
          onClick={async () => {
            saving(true);
            try {
              await act(
                "section",
                { id: section.id, revision: section.revision, changes },
                "Zapisano teksty strony",
              );
              close();
            } catch (e) {
              err((e as Error).message);
            } finally {
              saving(false);
            }
          }}
        >
          <Save />
          Zapisz w Astro
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {openVersion && section.lang !== "all" && (
        <LangTabs
          id="section"
          label="Wersja językowa"
          manual
          value={section.lang}
          disabled={busy}
          change={(lang) => openVersion(version(lang)!, active)}
          tab={(lang) =>
            version(lang)
              ? {}
              : { missing: true, disabled: true, note: "brak tekstów" }
          }
        />
      )}
      <div
        className="sectionGrid"
        {...(openVersion &&
          section.lang !== "all" && {
            role: "tabpanel",
            id: "section-panel",
            "aria-labelledby": "section-tab-" + section.lang,
          })}
      >
        <aside className="sectionMenu panel">
          <h2>
            <Layers size={18} />
            Sekcje
          </h2>
          <Filter
            value={q}
            change={search}
            placeholder="Znajdź pole lub tekst…"
          />
          <div className="tabList">
            {tabs.map((name, i) => (
              <button
                key={name}
                aria-pressed={name === active && !q.trim()}
                onClick={() => {
                  choose(name);
                  search("");
                  window.scrollTo(0, 0);
                }}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                {name}
                <small>
                  {fields.some((f) => f.group === name && f.key in changes) ? (
                    <Check size={15} />
                  ) : (
                    fields.filter((f) => f.group === name).length
                  )}
                </small>
              </button>
            ))}
          </div>
          <PageImage
            {...{ state, act, reload }}
            pageId={section.id}
            title={graphicTitle}
            tag={section.title}
          />
          {openVersion && (
            <PageTestimonials pageId={section.id} {...{ state, act }} />
          )}
        </aside>
        <section className="panel editMain sectionForm">
          {state.targets.some((t) => t.section === section.id) && (
            <SeoDetails result={sectionSeo(section, state, changes)} />
          )}
          <div className="between formTitle">
            <h2>{q.trim() ? "Wyniki wyszukiwania" : active}</h2>
            <small>Pola · {filtered.length}</small>
          </div>
          {!filtered.length && <p>Nie znaleziono pasujących pól.</p>}
          {filtered.map((f) => (
            <div className="fieldGroup" key={f.key}>
              <label title={f.key}>
                <span>
                  {q.trim()
                    ? f.label
                    : f.label.split(" / ").slice(1).join(" / ") || f.label}
                </span>
                {f.key === "CONTACT_EMAIL" ||
                f.key.startsWith("CONTACT_HOURS.") ||
                /^https?:/.test(f.value) ? (
                  <input
                    type={
                      f.key === "CONTACT_EMAIL"
                        ? "email"
                        : f.key.startsWith("CONTACT_HOURS.")
                          ? "time"
                          : "url"
                    }
                    aria-label={f.label}
                    value={changes[f.key] ?? f.value}
                    onChange={(e) => {
                      const next = { ...changes, [f.key]: e.target.value };
                      if (next[f.key] === f.value) delete next[f.key];
                      modify(next);
                    }}
                  />
                ) : (
                  <textarea
                    aria-label={f.label}
                    rows={Math.min(
                      10,
                      Math.max(1, Math.ceil(f.value.length / 85)),
                    )}
                    value={changes[f.key] ?? f.value}
                    onChange={(e) => {
                      const next = { ...changes, [f.key]: e.target.value };
                      if (next[f.key] === f.value) delete next[f.key];
                      modify(next);
                    }}
                  />
                )}
              </label>
              <small>{(changes[f.key] ?? f.value).length} znaków</small>
            </div>
          ))}
          {active === "Metadane" &&
            titleField &&
            descriptionField &&
            !q.trim() && (
              <div className="resultPreview">
                <small>Podgląd wyniku wyszukiwania</small>
                <div>
                  adamczyk.top
                  {state.targets.find((t) => t.id === section.id)?.url}
                </div>
                <strong>{graphicTitle}</strong>
                <p>{changes[descriptionField.key] ?? descriptionField.value}</p>
              </div>
            )}
          <div className="between wrap sectionFoot">
            <small>src/{section.file}</small>
            {!q.trim() && tabs.indexOf(active) < tabs.length - 1 && (
              <button
                className="textlink"
                onClick={() => {
                  choose(tabs[tabs.indexOf(active) + 1]);
                  window.scrollTo(0, 0);
                }}
              >
                Dalej · {tabs[tabs.indexOf(active) + 1]} →
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
