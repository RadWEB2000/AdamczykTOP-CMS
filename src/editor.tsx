import { useEffect, useRef, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import {
  ArrowLeft,
  Save,
  Archive,
  ImagePlus,
  Trash2,
  Plus,
  Bold,
  Italic,
  Heading2,
  Link2,
  Quote,
  List,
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
} from "./model";
import { ExternalLinks, Library, Modal, Filter } from "./parts";
import { template, Relations } from "./templates";
const snippets: Record<string, string> = {
  "Link PMA":
    '<aside class="pma">\n\nZobacz [powiązany artykuł](/blog).\n\n</aside>',
  "Komentarz eksperta":
    '<aside class="expert">\n\nKomentarz\n\n<footer>\n\n<span><strong>Imię i nazwisko</strong>Stanowisko</span>\n\n</footer>\n</aside>',
  "Wezwanie do działania":
    '<aside class="article-cta">\n\n**Nagłówek**\n\nOpis\n\n[Skontaktuj się](/kontakt)\n\n</aside>',
  Tabela: "| Nazwa | Opis |\n| --- | --- |\n| Przykład | Treść |",
  Źródła:
    '<section class="sources">\n\n## Źródła\n\n1. [*Wydawca* Tytuł](https://example.org)\n\n</section>',
};
function useProtection(dirty: boolean) {
  useEffect(() => {
    const fn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);
}
function Preview({ doc }: { doc: Doc }) {
  const { data: d, body } = doc;
  const tree = DOMPurify.sanitize(marked.parse(body, { async: false }), {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button"],
    FORBID_ATTR: ["style"],
  });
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
  const block = document.createElement("div");
  block.append(tree);
  return (
    <article className="preview">
      <h1>{d.title || doc.title || "Bez tytułu"}</h1>
      <p>{d.lede || d.description}</p>
      {d.cover && <img src={picture(imageId(d.cover), false)} alt="" />}
      <div dangerouslySetInnerHTML={{ __html: block.innerHTML }} />
      {d.faq?.map(({ q, a }, i) => (
        <details key={i}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </article>
  );
}
type Common = { act: Action; close: () => void };
export function Editor({
  initial,
  state,
  act,
  close,
}: Common & { initial: Doc; state: State }) {
  const [doc, set] = useState(initial),
    [preview, show] = useState(false),
    [library, pick] = useState(""),
    [busy, saving] = useState(false),
    [error, err] = useState("");
  const defaults = template(doc, state);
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
  const ref = useRef<HTMLTextAreaElement>(null);
  const dirty = JSON.stringify(doc) !== JSON.stringify(initial);
  useProtection(dirty);
  if (scope !== undefined && defaults.blocks[scope])
    return (
      <SectionEditor
        section={defaults.blocks[scope]}
        act={act}
        close={() => {
          selectScope(undefined);
          window.scrollTo(0, 0);
        }}
      />
    );
  function patch(data: Partial<Data>) {
    set({ ...doc, data: { ...d, ...data } });
  }
  function insert(before: string, after = "", text = "") {
    const input = ref.current;
    if (!input) return;
    const start = input.selectionStart,
      end = input.selectionEnd;
    const snippet = before + (doc.body.slice(start, end) || text) + after;
    set({
      ...doc,
      body: doc.body.slice(0, start) + snippet + doc.body.slice(end),
    });
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(
        start + before.length,
        start + snippet.length - after.length,
      );
    });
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
        archive
          ? "Zarchiwizowano dokument"
          : "Zapisano w lokalnym projekcie Astro",
      );
      close();
    } catch (e) {
      err((e as Error).message);
    } finally {
      saving(false);
    }
  }
  const actions = [
    {
      icon: Heading2,
      label: "Nagłówek",
      click: () => insert("## ", "", "Nagłówek"),
    },
    {
      icon: Bold,
      label: "Pogrubienie",
      click: () => insert("**", "**", "tekst"),
    },
    { icon: Italic, label: "Kursywa", click: () => insert("*", "*", "tekst") },
    {
      icon: Link2,
      label: "Dodaj link",
      click: () => insert("[", "](https://)", "tekst linku"),
    },
    { icon: Quote, label: "Cytat", click: () => insert("> ", "", "Cytat") },
    { icon: List, label: "Lista", click: () => insert("- ", "", "Element") },
    { icon: ImagePlus, label: "Wstaw zdjęcie", click: () => pick("body") },
  ];
  return (
    <main className="editorPage">
      <div className="between wrap sticky">
        <button
          className="back"
          onClick={() => {
            if (!dirty || confirm("Odrzucić niezapisane zmiany?")) close();
          }}
        >
          <ArrowLeft /> Wróć
        </button>
        <ExternalLinks />
        <div className="row wrap">
          <button className="btn" onClick={() => show(!preview)}>
            {preview ? <PenLine /> : <Eye />}
            {preview ? "Edycja" : "Podgląd"}
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => save()}
          >
            <Save />
            {busy
              ? "Zapisywanie…"
              : d.draft
                ? "Zapisz szkic"
                : "Zapisz w Astro"}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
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
      <div className="editLayout">
        <div>
          {preview ? (
            <Preview
              doc={{
                ...doc,
                title: defaults.title,
                body: doc.body.trim() ? doc.body : defaults.article,
                data: {
                  ...d,
                  lede: d.lede || defaults.lede,
                  faq: d.faq?.length ? d.faq : defaults.faq,
                },
              }}
            />
          ) : (
            <>
              <section className="panel editMain">
                {blog || district ? (
                  <input
                    autoFocus={isNew}
                    className="titleInput"
                    aria-label={blog ? "Tytuł wpisu" : "Nazwa dzielnicy"}
                    placeholder={blog ? "Tytuł wpisu" : "Nazwa dzielnicy"}
                    value={d.title || ""}
                    onChange={(e) => patch({ title: e.target.value })}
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
                      placeholder={
                        defaults.lede || "Wprowadzenie pod nagłówkiem"
                      }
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
                      <p style={{ whiteSpace: "pre-line" }}>
                        {defaults.article}
                      </p>
                    </details>
                    <button
                      className="textlink"
                      onClick={() => set({ ...doc, body: defaults.article })}
                    >
                      Skopiuj artykuł do edycji
                    </button>
                  </div>
                )}
                <div className="markdown">
                  <div className="tools format">
                    {actions.map((a) => (
                      <button
                        className="icon"
                        key={a.label}
                        title={a.label}
                        onClick={a.click}
                      >
                        <a.icon />
                      </button>
                    ))}
                    <select
                      aria-label="Dodaj blok"
                      value=""
                      onChange={(e) =>
                        insert("\n\n" + snippets[e.target.value] + "\n\n")
                      }
                    >
                      <option value="" disabled>
                        Dodaj blok
                      </option>
                      {Object.keys(snippets).map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    ref={ref}
                    aria-label="Treść Markdown"
                    value={doc.body}
                    placeholder="Zacznij pisać w Markdown…"
                    onChange={(e) => set({ ...doc, body: e.target.value })}
                  />
                  <div className="between">
                    <small>Markdown</small>
                    <small>
                      {doc.body.split(/\s+/).filter(Boolean).length} słów
                    </small>
                  </div>
                </div>
              </section>
              {type !== "case-studies" && (
                <section className="panel editMain">
                  <div className="between">
                    <h2>Pytania i odpowiedzi</h2>
                    <button
                      className="btn"
                      onClick={() =>
                        patch({ faq: [...(d.faq || []), { q: "", a: "" }] })
                      }
                    >
                      <Plus />
                      Dodaj FAQ
                    </button>
                  </div>
                  {!d.faq?.length && defaults.faq.length > 0 && (
                    <div className="inherited">
                      <small>
                        Strona korzysta z FAQ szablonu. Własna lista zastąpi je
                        na tej stronie.
                      </small>
                      {defaults.faq.map(({ q, a }, i) => (
                        <details key={i}>
                          <summary>{q}</summary>
                          <p>{a}</p>
                        </details>
                      ))}
                      <button
                        className="textlink"
                        onClick={() => patch({ faq: defaults.faq })}
                      >
                        Skopiuj FAQ do edycji
                      </button>
                    </div>
                  )}
                  {d.faq?.map((item, i) => (
                    <div className="faq" key={i}>
                      <div className="between">
                        <input
                          placeholder="Pytanie"
                          aria-label={"Pytanie " + (i + 1)}
                          value={item.q}
                          onChange={(e) =>
                            patch({
                              faq: d.faq!.map((x, k) =>
                                k === i ? { ...x, q: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <button
                          className="icon"
                          title="Usuń pytanie"
                          onClick={() =>
                            patch({ faq: d.faq!.filter((_, k) => k !== i) })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                      <textarea
                        aria-label={"Odpowiedź " + (i + 1)}
                        placeholder="Odpowiedź"
                        value={item.a}
                        onChange={(e) =>
                          patch({
                            faq: d.faq!.map((x, k) =>
                              k === i ? { ...x, a: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
        <div className="properties">
          <section className="panel editMain">
            <h2>{groups[doc.group]}</h2>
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
            {blog ? (
              <>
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
                  Data wpisu
                  <input
                    type="date"
                    value={d.date}
                    onChange={(e) => patch({ date: e.target.value })}
                  />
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
            {doc.url && (
              <a
                href={"https://adamczyk.top" + doc.url}
                target="_blank"
                rel="noreferrer"
                className="textlink"
              >
                {doc.url}
                <ExternalLink />
              </a>
            )}
            <small>
              Zapis zmienia plik w website. Publikacja online wymaga wdrożenia
              strony.
            </small>
          </section>
          {type !== "case-studies" && (
            <section className="panel editMain">
              <h2>SEO</h2>
              {defaults.metaTitle && <small>{defaults.metaTitle}</small>}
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
          {blog && (
            <section className="panel editMain">
              <h2>Okładka i metadane</h2>
              {d.cover && (
                <>
                  <img
                    className="previewImage"
                    src={picture(imageId(d.cover))}
                    alt="Okładka"
                  />
                  <button onClick={() => patch({ cover: undefined })}>
                    Usuń okładkę
                  </button>
                </>
              )}
              <button className="btn" onClick={() => pick("cover")}>
                <ImagePlus />
                Wybierz zdjęcie
              </button>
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
              <label>
                Autor
                <input
                  value={d.author || ""}
                  placeholder={defaults.owner}
                  onChange={(e) => patch({ author: e.target.value })}
                />
              </label>
              <label>
                Bio autora
                <textarea
                  placeholder={defaults.authorBio}
                  value={d.authorBio || ""}
                  onChange={(e) => patch({ authorBio: e.target.value })}
                />
              </label>
            </section>
          )}
          {defaults.blocks.length > 0 && (
            <section className="panel editMain">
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
        </div>
      </div>
      {library && (
        <Modal title="Wybierz obraz" close={() => pick("")} large>
          <Library
            state={state}
            act={act}
            pick={(image) => {
              if (library === "cover") patch({ cover: relative(id, image) });
              else
                insert(
                  "![",
                  "](<" + relative(id, image) + ">)",
                  "Opis zdjęcia",
                );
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
  act,
  close,
}: Common & { section: Section }) {
  const [changes, modify] = useState<Record<string, string>>({}),
    [q, search] = useState(""),
    [error, err] = useState(""),
    [busy, saving] = useState(false);
  const filtered = section.fields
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
    .filter((f) => (f.label + f.value).toLowerCase().includes(q.toLowerCase()));
  const dirty = Object.keys(changes).length > 0;
  useProtection(dirty);
  return (
    <main className="editorPage">
      <div className="sticky between wrap">
        <button
          className="back"
          onClick={() => {
            if (!dirty || confirm("Odrzucić zmiany?")) close();
          }}
        >
          <ArrowLeft />
          Wróć
        </button>
        <ExternalLinks />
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
      <section className="panel editMain">
        <div className="between wrap">
          <h1>
            {section.title}{" "}
            {section.lang === "all" ? "" : section.lang.toUpperCase()}
          </h1>
          <Filter
            value={q}
            change={search}
            placeholder="Znajdź pole lub tekst…"
          />
        </div>
        <small>
          src/{section.file} · {section.fields.length} pól
        </small>
        {filtered.map((f, i) => (
          <div className="fieldGroup" key={f.key}>
            {(i === 0 ||
              filtered[i - 1].label.split(" / ")[0] !==
                f.label.split(" / ")[0]) &&
              f.label.includes(" / ") && <h2>{f.label.split(" / ")[0]}</h2>}
            <label key={f.key} title={f.key}>
              {f.label}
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
                  value={changes[f.key] ?? f.value}
                  onChange={(e) =>
                    modify({ ...changes, [f.key]: e.target.value })
                  }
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
          </div>
        ))}
      </section>
    </main>
  );
}
