import { type Doc, type State, type Section } from "./model";
import { template } from "./templates";

const labels = {
  red: "Braki",
  yellow: "Do poprawy",
  green: "Bez uwag",
  black: "Brak danych",
};

type Result = { color: keyof typeof labels; notes: string[]; title?: string };

function unknown(reason: string): Result {
  return { color: "black", notes: [reason] };
}

function check(title: string, description: string, body?: string): Result {
  const errors: string[] = [],
    hints: string[] = [];
  if (!title.trim()) errors.push("Uzupełnij tytuł.");
  else if (title.length > 65)
    hints.push(`Skróć tytuł (${title.length} znaków, zalecane do 65).`);
  if (!description.trim()) errors.push("Uzupełnij opis strony.");
  else if (description.length > 160)
    hints.push(`Skróć opis (${description.length} znaków, zalecane do 160).`);
  if (body !== undefined) {
    if (!body.trim()) errors.push("Dodaj treść wpisu.");
    else if (!/^ {0,3}##[ \t]+\S|<h2\b/im.test(body))
      hints.push("Podziel tekst nagłówkami H2.");
  }
  return {
    title,
    color: errors.length ? "red" : hints.length ? "yellow" : "green",
    notes: [...errors, ...hints],
  };
}

export function sectionSeo(
  section: Section,
  state: State,
  changes: Record<string, string> = {},
) {
  const field = (key: string) => {
    const f = section.fields.find(
      (f) => f.key === key || f.key === "aboutPage." + key,
    );
    return f && (changes[f.key] ?? f.value);
  };
  const prefix = section.lang + ".";
  if (section.id.startsWith("blog-category-")) {
    const blog = state.sections.find((s) => s.id === "blog/" + section.lang);
    const get = (key: string) =>
      blog?.fields.find((f) => f.key === prefix + key)?.value;
    const label = section.fields.find((f) => f.key.endsWith(".label"));
    const categoryTitle = get("categoryMetaTitle");
    if (label && categoryTitle)
      return check(
        categoryTitle.replace("{name}", changes[label.key] ?? label.value),
        get("metaDescription") ?? "",
      );
  }
  const title = field(prefix + "meta.title") ?? field(prefix + "metaTitle");
  const description =
    field(prefix + "meta.description") ?? field(prefix + "metaDescription");
  if (title === undefined && description === undefined)
    return unknown("Brak metadanych w tej sekcji.");
  return check(title ?? "", description ?? "");
}

export function pageSeo(
  doc: Doc,
  state: State,
  defaults?: ReturnType<typeof template>,
): Result {
  if (doc.section) {
    const section = state.sections.find((s) => s.id === doc.section);
    if (section) return sectionSeo(section, state);
  }
  if (doc.type === "blog") {
    const title = doc.data.title?.trim();
    return check(
      doc.data.metaTitle?.trim() || (title ? title + " | Adamczyk.TOP" : ""),
      doc.data.description || "",
      doc.body,
    );
  }
  if (doc.type === "case-studies")
    return unknown(
      "Tytuł i opis powstają z danych projektu podczas budowania witryny.",
    );
  const meta = defaults ?? template(doc, state);
  const description = doc.data.description || meta.description;
  if (!meta.metaTitle || /\{\w+\}/.test(meta.metaTitle + description))
    return unknown("Nie udało się odczytać pełnych metadanych z szablonu.");
  return check(
    meta.metaTitle,
    description,
    doc.body.trim() ? doc.body : undefined,
  );
}

export function seoLabel(result: Result) {
  return "SEO · " + labels[result.color];
}

export function SeoIcon({ result }: { result: Result }) {
  const text = seoLabel(result);
  return (
    <i
      className={"seoIcon " + result.color}
      role="img"
      aria-label={text}
      title={text}
    />
  );
}

export function SeoDetails({ result }: { result: Result }) {
  return (
    <div className="seoDetails">
      <strong>
        <SeoIcon result={result} /> {seoLabel(result)}
      </strong>
      {result.notes.map((note) => (
        <small key={note}>{note}</small>
      ))}
      {!result.notes.length && (
        <small>Tytuł i opis mieszczą się w zalecanych limitach.</small>
      )}
      {result.title && <small className="seoTitle">{result.title}</small>}
    </div>
  );
}
