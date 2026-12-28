import { useState } from "react";
import {
  Settings,
  Check,
  ChevronDown,
  Image,
  Link2,
  Pencil,
  Share2,
  Star,
  X,
  ChartNoAxesCombined,
} from "lucide-react";
import { type Data, type Doc, picture } from "./model";
import { type pageSeo, SeoDetails, SeoIcon, seoLabel } from "./seo";
import type { useSeoReport } from "./seoReport";
import "./seoPanel.css";

type Report = ReturnType<typeof useSeoReport>;
type Status = ReturnType<typeof pageSeo>;
export function SeoScore({
  score,
  open,
  onClick,
}: {
  score: number | null;
  open: boolean;
  onClick: () => void;
}) {
  const color =
    score === null
      ? "black"
      : score >= 80
        ? "green"
        : score >= 50
          ? "yellow"
          : "red";
  const label = score === null ? "Brak oceny" : score + " / 100";
  return (
    <button
      className={"docSeo " + color}
      title={"SEO · " + label}
      aria-label={"SEO · " + label}
      aria-pressed={open}
      onClick={onClick}
    >
      <ChartNoAxesCombined size={16} />
      {score === null ? "SEO" : label}
    </button>
  );
}

type Props = {
  doc: Doc;
  seo: Status;
  report: Report;
  patch: (data: Partial<Data>) => void;
  defaultDescription: string;
  changeSlug: (value: string) => void;
  socialImage?: string;
  openSocial: () => void;
};
const tabs = [
  ["Ogólne", Settings],
  ["Linki", Link2],
  ["Obrazy", Image],
  ["Udostępnianie", Share2],
] as const;

export function SeoPanel({
  doc,
  seo,
  report,
  patch,
  defaultDescription,
  changeSlug,
  socialImage,
  openSocial,
}: Props) {
  const [tab, select] = useState("Ogólne");
  const { data, type } = doc;
  const { url, title, description, groups, links, images } = report;
  const keywords = data.seoKeywords || [];
  function addKeyword(input: HTMLInputElement) {
    const value = input.value.trim().replace(/\s+/g, " ");
    if (
      value &&
      !keywords.some((k) => k.toLowerCase() === value.toLowerCase()) &&
      keywords.length < 5
    ) {
      patch({ seoKeywords: [...keywords, value] });
    }
    input.value = "";
  }
  if (type === "case-studies")
    return (
      <section className="docSection">
        <SeoDetails result={seo} />
      </section>
    );
  return (
    <div className="seoPanel">
      <div className="seoViews">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            aria-label={name}
            aria-pressed={tab === name}
            onClick={() => select(name)}
          >
            <Icon size={16} />
            {tab === name && name}
          </button>
        ))}
      </div>
      <div hidden={tab !== "Ogólne"}>
        <section className="docSection seoSnippet">
          <div className="between">
            <strong>Podgląd</strong>
            <span
              className="seoDetails"
              title={seo.notes.join(" ") || seoLabel(seo)}
            >
              <SeoIcon result={seo} />
              Podstawy
            </span>
          </div>
          <div className="snippetUrl" title={url}>
            {url}
          </div>
          <div className="snippetTitle" title={title}>
            {title ||
              (type === "blog" ? "Dodaj tytuł wpisu" : "Tytuł z szablonu")}
          </div>
          <p>{description || "Dodaj opis strony"}</p>
          <details className="snippetEdit">
            <summary>
              <Pencil size={14} />
              Edytuj fragment
            </summary>
            <div className="editMain">
              {type === "blog" ? (
                <>
                  <label>
                    Tytuł SEO
                    <input
                      value={data.metaTitle || ""}
                      placeholder={
                        data.title
                          ? data.title + " | Adamczyk.TOP"
                          : "Tytuł wpisu"
                      }
                      onChange={(e) =>
                        patch({ metaTitle: e.target.value || undefined })
                      }
                    />
                    <small>
                      {title.length} / 65 znaków · Puste pole używa tytułu wpisu
                      z nazwą witryny
                    </small>
                  </label>
                  <label>
                    Adres URL
                    <input
                      value={doc.slug}
                      disabled={!!doc.revision}
                      placeholder={url.split("/").at(-1)}
                      onChange={(e) => changeSlug(e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <small>Tytuł SEO pochodzi z szablonu strony.</small>
              )}
              <label>
                Opis meta
                <textarea
                  value={data.description || ""}
                  placeholder={defaultDescription}
                  onChange={(e) => patch({ description: e.target.value })}
                />
                <small>{description.length} / 160 znaków</small>
              </label>
            </div>
          </details>
        </section>
        <section className="docSection keywordBox">
          <div className="between">
            <strong>Frazy kluczowe</strong>
            <small>{keywords.length} / 5</small>
          </div>
          <div className="keywordInput">
            {keywords.map((word, i) => (
              <span
                key={word}
                className={i === 0 ? "primaryKeyword" : undefined}
              >
                <button
                  type="button"
                  aria-pressed={i === 0}
                  title={i === 0 ? "Główna fraza" : "Ustaw jako główną frazę"}
                  onClick={() =>
                    patch({
                      seoKeywords: [
                        word,
                        ...keywords.filter((k) => k !== word),
                      ],
                    })
                  }
                >
                  <Star size={13} fill={i === 0 ? "currentColor" : "none"} />
                  {word}
                </button>
                <button
                  aria-label={"Usuń frazę " + word}
                  onClick={() =>
                    patch({ seoKeywords: keywords.filter((k) => k !== word) })
                  }
                >
                  <X size={13} />
                </button>
              </span>
            ))}
            {keywords.length < 5 && (
              <input
                aria-label="Fraza kluczowa"
                maxLength={100}
                placeholder="Wpisz frazę i naciśnij Enter"
                onBlur={(e) => addKeyword(e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addKeyword(e.currentTarget);
                  }
                }}
              />
            )}
          </div>
          {keywords.length > 1 && (
            <small>Gwiazdka wskazuje frazę używaną w analizie.</small>
          )}
          <label>
            <input
              type="checkbox"
              checked={!!data.pillarContent}
              onChange={(e) =>
                patch({ pillarContent: e.target.checked || undefined })
              }
            />
            To jest kluczowa treść
          </label>
        </section>
        {groups.map(({ name, items }, index) => {
          const missing = items.filter((i) => !i.ok).length;
          return (
            <details className="seoChecks" key={name} open={index === 0}>
              <summary>
                {name}
                <span className={missing ? "needsWork" : "passed"}>
                  {missing ? (
                    <>
                      <X size={12} />
                      {missing}
                    </>
                  ) : (
                    <>
                      <Check size={12} />
                      OK
                    </>
                  )}
                </span>
                <ChevronDown size={16} />
              </summary>
              <ul>
                {items.map(({ ok, text }, i) => (
                  <li key={i}>
                    <span
                      className={ok ? "passed" : "needsWork"}
                      aria-label={ok ? "Spełnione" : "Do poprawy"}
                      role="img"
                    >
                      {ok ? <Check /> : <X />}
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
        <small className="seoNote">
          Wynik Nexusa to procent spełnionych wskazówek redakcyjnych dla tego
          tekstu.
        </small>
      </div>
      {tab === "Linki" && (
        <section className="docSection seoList">
          <strong>Linki w treści ({links.length})</strong>
          {!links.length && <small>Tekst nie zawiera linków.</small>}
          {links.map(({ href, internal, text }, i) => (
            <div key={i}>
              <b>{text || "Bez tekstu linku"}</b>
              <small>
                {internal ? "Wewnętrzny" : "Zewnętrzny"} · {href}
              </small>
            </div>
          ))}
        </section>
      )}
      {tab === "Obrazy" && (
        <section className="docSection seoList">
          <strong>Obrazy w treści ({images.length})</strong>
          {!images.length && <small>Tekst nie zawiera obrazów.</small>}
          {images.map((alt, i) => (
            <div key={i}>
              <b>Obraz {i + 1}</b>
              <small>{alt || "Brak opisu alternatywnego"}</small>
            </div>
          ))}
        </section>
      )}
      {tab === "Udostępnianie" && (
        <section className="docSection seoList">
          <strong>Podgląd Open Graph</strong>
          {socialImage ? (
            <img src={picture(socialImage)} alt="Grafika do udostępnienia" />
          ) : (
            <small>Brak przypisanej grafiki</small>
          )}
          <div>
            <b>{title}</b>
            <small>{description}</small>
          </div>
          <button className="textlink" onClick={openSocial}>
            Edytuj Open Graph
          </button>
        </section>
      )}
    </div>
  );
}
