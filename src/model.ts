export const langs = ["pl", "en", "es"] as const;
export type Lang = (typeof langs)[number];
export const languages = { pl: "Polski", en: "Angielski", es: "Hiszpański" };
export const categories = {
  knowledge: "Wiedza",
  news: "Newsy",
  updates: "Aktualności",
};
export type Kind = "blog" | "pages" | "case-studies";
export const groups = {
  services: "Usługi",
  industries: "Branże",
  technologies: "Technologie",
  locations: "Lokalizacje",
  pages: "Podstrony",
  blog: "Wpisy blogowe",
  taxonomies: "Strony taksonomii",
  "case-studies": "Case studies",
};
export type Group = keyof typeof groups;
export type Data = {
  metaTitle?: string;
  seoKeywords?: string[];
  pillarContent?: boolean;
  title?: string;
  description?: string;
  date?: string;
  updated?: string;
  category?: keyof typeof categories;
  translationKey?: string;
  author?: string;
  authorBio?: string;
  tags?: string[];
  services?: string[];
  topics?: string[];
  draft?: boolean;
  cover?: string;
  ogImage?: string;
  lede?: string;
  faq?: { q: string; a: string }[];
};
export type Target = {
  id: string;
  type: Kind;
  group: Group;
  /** Rodzaj strony w grupie, np. Miasto albo Państwo. */
  label?: string;
  /** Lokalizacje: kraj miasta albo miasto dzielnicy (id strony). */
  parent?: string;
  /** Klucz regionu, wspólny dla strony regionu i jego miast. */
  region?: string;
  /** Strona bez własnego pliku Markdown: identyfikator sekcji tekstów. */
  section?: string;
  menuKey?: string;
  topic?: string;
  vars?: Record<string, string>;
  lang: Lang;
  url: string;
  title: string;
};
export type Doc = Target & {
  slug: string;
  body: string;
  data: Data;
  revision: string | null;
  time: number;
  example?: boolean;
};
export type Section = {
  id: string;
  title: string;
  lang: Lang | "all";
  file: string;
  fields: { key: string; value: string }[];
  revision: string;
};
export type Media = {
  id: string;
  folder: string;
  name: string;
  size: number;
  time: number;
};
export type Change = {
  id: string;
  key: string;
  title: string;
  time: number;
  action: string;
  restorable: boolean;
};
export type State = {
  social: { images: Record<string, string>; revision: string | null };
  docs: Doc[];
  sections: Section[];
  targets: Target[];
  media: Media[];
  log: Change[];
  token: string;
};
export type Action = (
  route: string,
  payload: unknown,
  msg: string,
) => Promise<void>;

export const today = () => new Date().toLocaleDateString("sv-SE");
export const date = (v?: string | number) =>
  v
    ? new Date(v).toLocaleDateString("pl-PL", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export const picture = (id: string, thumb = true) =>
  "/api/image?thumb=" + Number(thumb) + "&id=" + encodeURIComponent(id);
export function slugify(v: string) {
  return v
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 120)
    .replace(/^-|-$/g, "");
}
export const relative = (id: string, image: string) =>
  "../".repeat(id.split("/").length - 1) + image;
export function imageId(src: string) {
  return src.replace(/^(\.\.\/)+/, "");
}
export function newPost(lang: Lang = "pl", source?: Doc): Doc {
  return {
    id: "",
    title: "",
    type: "blog",
    group: "blog",
    lang,
    data: {
      ...source?.data,
      metaTitle: undefined,
      seoKeywords: undefined,
      pillarContent: undefined,
      title: source?.title || "",
      translationKey: source?.data.translationKey || "",
      date: today(),
      updated: undefined,
      category: source?.data.category || "knowledge",
      draft: true,
    },
    body: source?.body || "",
    slug: "",
    url: "",
    time: Date.now(),
    revision: null,
  };
}
export const isDistrict = (d: Doc) => d.label === "Dzielnica";
export function newDistrict(city: Doc): Doc {
  return {
    ...city,
    id: "",
    title: "",
    label: "Dzielnica",
    parent: city.id,
    region: undefined,
    topic: undefined,
    vars: undefined,
    slug: "",
    url: "",
    data: {},
    body: "",
    time: Date.now(),
    revision: null,
  };
}
/** Wszystkie strony witryny: z własnym plikiem Markdown albo z samym szablonem. */
export function allPages({ docs, targets }: State): Doc[] {
  const saved = new Map(docs.map((d) => [d.id, d])),
    known = new Set(targets.map((t) => t.id));
  return [
    ...targets.map((t) =>
      saved.has(t.id)
        ? { ...t, ...saved.get(t.id)! }
        : {
            ...t,
            slug: t.url.split("/").at(-1) || "",
            data: {},
            body: "",
            time: 0,
            revision: null,
          },
    ),
    ...docs.filter((d) => !known.has(d.id)),
  ];
}
// Wpisy mają wspólny klucz, strony szablonowe korzystają z identyfikatorów witryny.
function versionKey(d: Doc) {
  if (d.type === "blog") return d.data.translationKey || d.id;
  if (d.type === "case-studies") return d.slug;
  if (d.section) return d.section.split("/")[0];
  return d.topic || d.menuKey?.replace(/^(pl|es|en)\./, "") || d.id;
}

export type Versions = Partial<Record<Lang, Doc>>;
export function groupPages(
  list: Doc[],
  matches: (doc: Doc) => boolean = () => true,
) {
  const versions = new Map<string, Versions>();
  const visible = new Map<string, Doc>();
  for (const doc of list) {
    const key = doc.group + "/" + versionKey(doc);
    const group = versions.get(key) ?? {};
    group[doc.lang] = doc;
    versions.set(key, group);
    if (matches(doc) && !visible.has(key)) visible.set(key, doc);
  }
  return Array.from(visible, ([key, doc]) => ({
    doc,
    versions: versions.get(key)!,
  }));
}
export async function request(url: string, token?: string, body?: unknown) {
  const file = body instanceof File;
  const res = await fetch("/api/" + url, {
    method: token ? "POST" : "GET",
    headers: token
      ? {
          "x-cms-token": token,
          "Content-Type": file ? body.type : "application/json",
        }
      : {},
    body: file ? body : JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Błąd połączenia");
  return result;
}
