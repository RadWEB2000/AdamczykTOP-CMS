import { type Doc, type State, type Section, isDistrict } from "./model";

export function template(doc: Doc, state: State) {
  const target = state.targets.find((t) => t.id === doc.id) || doc;
  const { menuKey: key = "", topic = "", label, lang: l } = target;
  const blocks: Section[] = [];
  function block(id: string, title: string, prefix: string, exact = false) {
    const s = state.sections.find((x) => x.id === id);
    if (!s) return;
    const fields = s.fields.filter((f) =>
      exact
        ? f.key.startsWith(prefix + ".") &&
          !f.key.slice(prefix.length + 1).includes(".")
        : f.key === prefix || f.key.startsWith(prefix + "."),
    );
    if (fields.length) blocks.push({ ...s, fields, title });
  }
  const field = (id: string, k: string) =>
    state.sections
      .find((s) => s.id === id + "/" + l)
      ?.fields.find((f) => f.key === k)?.value || "";
  const menu = (s: string) => field("menu", s);
  const hub = key.split(".columns.")[1]?.split(".")[0];
  const service = l + ".hubs." + hub;
  const [kind, slug] = topic.split(":");
  const name =
    doc.data.title || menu(key + ".label") || menu(key + ".title") || doc.title;
  const parentKey = key.split(".links.")[0];
  const city = state.targets.find((t) => t.id === doc.parent);
  const vars: Record<string, string> = {
    name,
    parent: menu(parentKey + ".title"),
    description: menu(key + ".description"),
    city: isDistrict(doc) ? city?.title || "" : name,
    region: doc.region || "",
    ...target.vars,
  };
  const fill = (s: string) =>
    s.replace(/\{(\w+)\}/g, (token, k) => vars[k] || token);
  let path = "",
    lede = "",
    description = "",
    file = "landing";
  if (key)
    block(
      key.startsWith("PLATFORMS") ? "platformNames/all" : "menu/" + l,
      key.startsWith("PLATFORMS")
        ? "Nazwa we wszystkich językach"
        : "Nazwa i opis w nawigacji",
      key,
      true,
    );
  if (doc.type === "case-studies")
    block(
      "projects/" + l,
      "Pytanie i podejście",
      "walkthroughs." + doc.id.split("/").pop()!.slice(2, -3),
    );
  if (label === "Usługa" || label === "Kategoria usług") {
    const sub = label === "Usługa";
    path = sub ? "subservice" : "service";
    const subKey = service + ".subs." + key.split(".").at(-1);
    if (sub) block("services/" + l, "Opis usługi we wstępie", subKey);
    block(
      "services/" + l,
      "Wstęp wspólny dla kategorii i usług",
      service + ".intro",
    );
    lede = sub ? field("services", subKey) : vars.description;
    if (sub) description = lede || menu(key + ".description");
  } else if (label === "Lista usług") {
    path = "servicesIndex";
    block("services/" + l, "Wprowadzenie, akapity i liczby", l + ".index");
  } else if (label === "Region" || isDistrict(doc)) {
    file = "locations";
    path = isDistrict(doc) ? "district" : "region";
  } else if (topic) {
    path = "topics." + (label === "Technologia" ? "tech" : kind);
    if (kind === "platform")
      block(
        "platforms/" + l,
        "Opis technologii i lista SEO",
        "PLATFORM_INFO." + slug + ".text." + l,
      );
    if (kind === "country") {
      const k = l + ".countryLede." + slug;
      lede = field("landing", k);
      block("landing/" + l, "Wprowadzenie dla kraju", k);
    }
    if (kind === "city")
      block("locations/" + l, "Szablon artykułu i FAQ dla miast", l + ".city");
    else block("landing/" + l, "Wspólne FAQ specjalizacji", l + ".topicFaq");
  } else if (doc.group === "taxonomies") {
    path = key.includes(".groups.")
      ? "groups.business"
      : hub
        ? "groups." + ["industries", "locations", "technologies"][Number(hub)]
        : "expertiseIndex";
  }
  const base = l + "." + path;
  if (path) block(file + "/" + l, "Szablon tego typu stron", base);
  const get = (k: string) => fill(field(file, base + "." + k));
  const faq: { q: string; a: string }[] = [];
  const faqKey =
    kind === "city"
      ? l + ".city.faq"
      : topic && kind !== "region"
        ? l + ".topicFaq"
        : base + ".faq";
  for (let i = 0; i < 100; i++) {
    const faqField = (n: string) =>
      fill(
        field(kind === "city" ? "locations" : file, faqKey + "." + i + "." + n),
      );
    const q = faqField("q") || faqField("0"),
      a = faqField("a") || faqField("1");
    if (!q || !a) break;
    faq.push({ q, a });
  }
  const profile = state.sections.find((x) => x.id === "profile/all");
  const owner = ["givenName", "familyName"]
    .map((k) => profile?.fields.find((f) => f.key === "profile." + k)?.value)
    .join(" ");
  const authorBio =
    !doc.data.author || doc.data.author === owner
      ? field("blog", l + ".authorBio")
      : "";
  let article = "";
  if (kind === "region" || kind === "city") {
    const root = l + "." + kind + ".article.";
    const fields =
      state.sections
        .find((s) => s.id === "locations/" + l)
        ?.fields.filter((f) => f.key.startsWith(root)) || [];
    const text = fields
      .map(
        (f) =>
          (f.key.slice(root.length).endsWith(".0") &&
          f.key.slice(root.length).split(".").length === 2
            ? "## "
            : "") + fill(f.value),
      )
      .join("\n\n");
    if (!/\{\w+\}/.test(text)) article = text;
  }
  return {
    owner,
    authorBio,
    article,
    blocks,
    lede: lede || get("lede"),
    description: description || get("metaDescription"),
    metaTitle: get("metaTitle"),
    title:
      (["city", "region"].includes(kind) || isDistrict(doc)
        ? get("title")
        : "") || name,
    faq,
  };
}

const actions: Record<string, string> = {
  audit: "Audyt SEO",
  technical: "Techniczne SEO",
  speed: "Szybkość strony",
  schema: "Dane strukturalne",
  migration: "Migracja",
  content: "Treści",
  links: "Link building",
  local: "Lokalne SEO",
  international: "Międzynarodowe SEO",
  ecommerce: "E-commerce",
  ai: "AI",
};
export function Relations({
  state,
  doc,
  patch,
}: {
  state: State;
  doc: Doc;
  patch: (v: Partial<Doc["data"]>) => void;
}) {
  const topics = state.targets
    .filter((t) => t.lang === doc.lang && t.topic)
    .map((t) => [t.topic!, t.label + " · " + t.title]);
  for (const d of state.docs.filter(
    (t) => t.lang === doc.lang && isDistrict(t),
  )) {
    const city = state.targets.find((t) => t.id === d.parent);
    if (city?.topic)
      topics.push([
        "district:" + city.topic.split(":")[1] + ":" + d.slug.split("/").at(-1),
        "Dzielnica · " + city.title + " / " + d.title,
      ]);
  }
  return (
    <>
      {(["services", "topics"] as const).map((field) => {
        const values = doc.data[field] || [],
          options = field === "services" ? Object.entries(actions) : topics;
        const title =
          field === "services" ? "Usługi" : "Specjalizacje i lokalizacje";
        return (
          <div key={field}>
            <label>
              {title}
              <select
                aria-label={title}
                value=""
                onChange={(e) =>
                  patch({ [field]: [...values, e.target.value] })
                }
              >
                <option value="" disabled>
                  Dodaj powiązanie…
                </option>
                {options
                  .filter(([key]) => !values.includes(key))
                  .map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
            <div className="row wrap chips">
              {values.map((v, i) => (
                <button
                  key={i}
                  title="Usuń powiązanie"
                  onClick={() =>
                    patch({ [field]: values.filter((_, n) => n !== i) })
                  }
                >
                  {options.find((x) => x[0] === v)?.[1] || v} ×
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}
