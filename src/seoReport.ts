import { useDeferredValue, useMemo } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { type Doc, isDistrict } from "./model";
import type { template } from "./templates";
import type { pageSeo } from "./seo";

export function articleFragment(markdown: string) {
  return DOMPurify.sanitize(marked.parse(markdown, { async: false }), {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button"],
    FORBID_ATTR: ["style"],
  });
}

// Match whole words, including Polish and Spanish phrases in ASCII URLs.
function normalize(s: string) {
  return s
    .toLowerCase()
    .replaceAll("ł", "l")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function readArticle(body: string) {
  const tree = articleFragment(body) ?? document.createDocumentFragment();
  tree.querySelectorAll("pre,code").forEach((n) => n.remove());
  tree
    .querySelectorAll("br,p,li,h1,h2,h3,h4,h5,h6,td,th")
    .forEach((n) => n.after(" "));
  const words = normalize(tree.textContent || "")
    .split(" ")
    .filter(Boolean);
  const links = Array.from(tree.querySelectorAll("a[href]"), (a) => {
    const href = a.getAttribute("href")!;
    let internal = false;
    try {
      const url = new URL(href, "https://adamczyk.top");
      if (!["http:", "https:"].includes(url.protocol) || href.startsWith("#"))
        return;
      internal = ["adamczyk.top", "www.adamczyk.top"].includes(url.hostname);
    } catch {
      return;
    }
    return { href, internal, text: a.textContent.trim() };
  }).filter((l) => l !== undefined);
  const images = Array.from(tree.querySelectorAll("img"), (img) =>
    img.alt.trim(),
  );
  return {
    text: words.join(" "),
    count: words.length,
    words,
    headings: Array.from(tree.querySelectorAll("h2,h3"), (h) =>
      normalize(h.textContent),
    ),
    h2: !!tree.querySelector("h2"),
    long: Array.from(tree.querySelectorAll("p")).filter(
      (p) => p.textContent.trim().split(/\s+/).length > 120,
    ).length,
    links,
    images,
  };
}

export function useSeoReport(
  doc: Doc,
  defaults: ReturnType<typeof template>,
  seo: ReturnType<typeof pageSeo>,
  slug: string,
) {
  const markdown = useDeferredValue(doc.body.trim() || defaults.article);
  const article = useMemo(() => readArticle(markdown), [markdown]);
  const blog = doc.type === "blog";
  const path = blog
    ? (doc.lang === "pl" ? "" : "/" + doc.lang) + "/blog/" + slug
    : isDistrict(doc) && !doc.revision
      ? doc.url.replace(/\/$/, "") + "/" + slug
      : doc.url;
  const title = seo.title || "";
  const description = (
    doc.data.description || (blog ? "" : defaults.description)
  ).trim();
  const phrase = normalize(doc.data.seoKeywords?.[0] || "");
  const intro = article.words
    .slice(0, Math.ceil(article.count / 10) + phrase.split(" ").length - 1)
    .join(" ");
  const contains = (s: string) =>
    !!phrase && (" " + s + " ").includes(" " + phrase + " ");
  const { count, links, images } = article;
  const checks = (entries: [boolean, string, string][]) =>
    entries.map(([ok, yes, no]) => ({ ok, text: ok ? yes : no }));
  const groups = [
    {
      name: "Podstawowe SEO",
      items: checks([
        [!!title, "Tytuł SEO jest uzupełniony.", "Uzupełnij tytuł."],
        [!!description, "Opis meta jest uzupełniony.", "Uzupełnij opis meta."],
        [
          !!phrase,
          "Wybrano główną frazę.",
          "Wpisz główną frazę, aby sprawdzić jej użycie.",
        ],
        ...(phrase ? checksForPhrase() : []),
        [
          count >= 600,
          "Długość tekstu to " + count + " słów.",
          "Liczba słów to " +
            count +
            ". Rozważ rozwinięcie tekstu do 600 słów.",
        ],
      ]),
    },
    {
      name: "Dodatkowo",
      items: checks([
        [
          links.some((l) => l.internal),
          "Tekst zawiera link wewnętrzny.",
          "Dodaj link do powiązanej podstrony.",
        ],
        [
          links.some((l) => !l.internal),
          "Tekst zawiera link zewnętrzny.",
          "Rozważ podanie źródła zewnętrznego.",
        ],
        [
          !!images.length,
          "W treści jest ilustracja.",
          "Rozważ dodanie ilustracji.",
        ],
        ...(images.length
          ? ([
              [
                images.every(Boolean),
                "Każdy obraz ma opis alternatywny.",
                "Sprawdź brakujące opisy obrazów.",
              ],
            ] as [boolean, string, string][])
          : []),
      ]),
    },
    {
      name: "Czytelność tytułu",
      items: checks([
        [
          !!title && title.length <= 65,
          "Tytuł mieści się w 65 znakach.",
          "Zaproponuj tytuł do 65 znaków razem z nazwą witryny.",
        ],
        ...(phrase
          ? ([
              [
                (" " + normalize(title) + " ").startsWith(" " + phrase + " "),
                "Tytuł zaczyna się od frazy.",
                "Rozważ umieszczenie frazy na początku tytułu.",
              ],
            ] as [boolean, string, string][])
          : []),
      ]),
    },
    {
      name: "Czytelność treści",
      items: checks([
        [
          article.h2,
          "Tekst zawiera nagłówki H2.",
          "Podziel tekst nagłówkami H2.",
        ],
        [
          count > 0 && !article.long,
          "Akapity mają do 120 słów.",
          count
            ? "Podziel długie akapity (powyżej 120 słów)."
            : "Dodaj treść artykułu.",
        ],
        [
          !!description && description.length <= 160,
          "Opis mieści się w 160 znakach.",
          "Przygotuj opis do 160 znaków.",
        ],
      ]),
    },
  ];
  function checksForPhrase(): [boolean, string, string][] {
    return [
      [
        contains(normalize(title)),
        "Fraza występuje w tytule SEO.",
        "Dodaj frazę do tytułu SEO.",
      ],
      [
        contains(normalize(description)),
        "Fraza występuje w opisie meta.",
        "Dodaj frazę do opisu meta.",
      ],
      [
        contains(normalize(path)),
        "Adres URL zawiera frazę.",
        "W adresie URL brakuje frazy.",
      ],
      [
        contains(intro),
        "Fraza pojawia się w pierwszych 10% tekstu.",
        "Użyj frazy w pierwszych 10% tekstu.",
      ],
      [
        contains(article.text),
        "Fraza występuje w treści.",
        "Użyj frazy w treści.",
      ],
      [
        article.headings.some(contains),
        "Fraza występuje w nagłówku H2 lub H3.",
        "Rozważ użycie frazy w nagłówku H2 lub H3.",
      ],
    ];
  }
  const all = groups.flatMap((g) => g.items);
  const score =
    seo.color === "black"
      ? null
      : Math.round((100 * all.filter((i) => i.ok).length) / all.length);
  return {
    groups,
    score,
    title,
    description,
    url: "https://adamczyk.top" + path,
    links,
    images,
  };
}
