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
  faq?: FaqItem[];
};
/** Pytanie tylko w tej treści albo odwołanie do wspólnej bazy (`id`). */
export type FaqItem = { id?: undefined; q: string; a: string } | { id: string };
export type FaqEntry = {
  id: string;
  /** Nie pokazuje się na stronach ani wśród pytań do wyboru. */
  archived?: boolean;
  q: Record<Lang, string>;
  a: Record<Lang, string>;
};
/** Opinia z pliku data/testimonials.json witryny. */
export type Testimonial = {
  id: string;
  relationship: "client" | "colleague";
  anonymous?: boolean;
  name: string;
  company: string;
  date?: string;
  /** Ścieżka względem katalogu data. */
  photo?: string;
  text: Record<Lang, string>;
  excerpt: Record<Lang, string>;
};
export type Target = {
  /** Strona pokazuje sekcję z opiniami. */
  testimonials?: boolean;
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
  /** Pliki witryny, które korzystają z obrazu. */
  usedIn?: string[];
};
export type Change = {
  id: string;
  key: string;
  title: string;
  time: number;
  action: string;
  restorable: boolean;
};
export const authorLinks = {
  website: "Strona WWW",
  facebook: "Facebook",
  youtube: "YouTube",
  instagram: "Instagram",
  linkedin: "LinkedIn",
};
/** Autor treści z pliku data/authors.json witryny. */
export type Author = {
  id: string;
  owner?: boolean;
  firstName: string;
  lastName: string;
  /** Ścieżka względem katalogu data. */
  photo?: string;
  role: Record<Lang, string>;
  bio: Record<Lang, string>;
  links: Record<keyof typeof authorLinks, string>;
};
export type State = {
  faq: { list: FaqEntry[]; revision: string | null };
  testimonials: {
    list: Testimonial[];
    /** Adres strony → wybrane opinie w kolejności. */
    pages: Record<string, string[] | undefined>;
    revision: string | null;
  };
  authors: { list: Author[]; revision: string | null };
  social: { images: Record<string, string>; revision: string | null };
  docs: Doc[];
  sections: Section[];
  targets: Target[];
  media: Media[];
  /** Obrazy odłożone poza witrynę. */
  archivedMedia: Media[];
  log: Change[];
  token: string;
};
export type Action = (
  route: string,
  payload: unknown,
  msg: string,
) => Promise<any>;

export const authorName = (a: Author) =>
  (a.firstName + " " + a.lastName).trim();
/** Pusty autor wpisu oznacza właściciela strony. */
export const findAuthor = ({ authors }: State, value?: string) =>
  authors.list.find((a) =>
    value ? a.id === value || authorName(a) === value : a.owner,
  );

export const today = () => new Date().toLocaleDateString("sv-SE");
export const date = (v?: string | number) =>
  v
    ? new Date(v).toLocaleDateString("pl-PL", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export const picture = (id: string, thumb = true, archived = false) =>
  "/api/image?thumb=" +
  Number(thumb) +
  (archived ? "&archive=1" : "") +
  "&id=" +
  encodeURIComponent(id);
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
  const id = src.replace(/^(\.\.\/)+/, "");
  // Markdown stores spaces in file names as %20.
  try {
    return decodeURI(id);
  } catch {
    return id;
  }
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
      // Własne bio dotyczy jednego języka.
      authorBio: undefined,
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
export function versionsOf(state: State, doc: Doc) {
  const versions: Versions = {};
  // Nowa dzielnica dziedziczy dane miasta, ale nie jest jego wersją językową.
  if (!doc.id && doc.type !== "blog") return versions;
  const key = versionKey(doc);
  if (!key) return versions;
  for (const d of allPages(state))
    if (d.group === doc.group && versionKey(d) === key) versions[d.lang] = d;
  return versions;
}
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
