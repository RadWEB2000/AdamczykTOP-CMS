import { geography } from "./geography.mjs";
import ts from "typescript";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseDocument } from "yaml";
import { z } from "zod";

export const langs = ["pl", "en", "es"];
export const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
export const hash = (s) => createHash("sha256").update(s).digest("hex");
// On Windows an antivirus or the site's dev server can lock a file for a moment.
export function unlocked(run) {
  // 25 + 50 + … + 400 ms: together at most 3.4 s.
  for (let wait = 25; ; wait += 25)
    try {
      return run();
    } catch (error) {
      if (!["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
      if (wait > 400) {
        console.error(error.message);
        fail(
          "Plik jest teraz używany przez inny program. Nic nie zmieniono, spróbuj ponownie za chwilę.",
          503,
        );
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
    }
}
const slash = (p) => p.split(path.sep).join("/");
const prefix = (l) => (l === "pl" ? "" : "/" + l);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const date = z.iso.date();
const nonempty = z.string().trim().min(1);
const tags = z.array(nonempty);
// Own question of a document or a reference to the shared base (data/faq.json).
const faq = z.array(
  z.union([
    z.object({ id: nonempty }).strict(),
    z.object({ q: nonempty, a: nonempty }).strict(),
  ]),
);
const editorialSeo = {
  seoKeywords: z.array(nonempty.max(100)).max(5).optional(),
  pillarContent: z.boolean().optional(),
};
const schemas = {
  blog: z
    .object({
      ...editorialSeo,
      title: nonempty,
      metaTitle: nonempty.optional(),
      description: nonempty,
      date,
      updated: date.optional(),
      category: z.enum(["knowledge", "news", "updates"]),
      translationKey: nonempty,
      cover: nonempty.optional(),
      ogImage: nonempty.optional(),
      author: nonempty.optional(),
      authorBio: z.string().optional(),
      draft: z.boolean().optional(),
      tags: tags.optional(),
      services: tags.optional(),
      topics: tags.optional(),
      faq: faq.optional(),
    })
    .strict(),
  pages: z
    .object({
      ...editorialSeo,
      title: nonempty.optional(),
      lede: z.string().optional(),
      description: z.string().optional(),
      faq: faq.optional(),
    })
    .strict(),
  "case-studies": z.object({ lede: z.string().optional() }).strict(),
};
export function local(root, name) {
  if (
    typeof name !== "string" ||
    !name ||
    name.includes("\\") ||
    /[:\x00-\x1f]/.test(name) ||
    name
      .split("/")
      .some(
        (part) =>
          !part ||
          /^\.{1,2}$/.test(part) ||
          /[ .]$/.test(part) ||
          /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part),
      )
  )
    fail("Nieprawidłowa ścieżka");
  let cur = root;
  for (const part of name.split("/")) {
    cur = path.join(cur, part);
    if (fs.lstatSync(cur, { throwIfNoEntry: false })?.isSymbolicLink())
      fail("Połączenia z innymi katalogami są wyłączone");
  }
  return cur;
}
function files(root, start, re) {
  const found = [];
  function walk(dir) {
    const full = local(root, dir);
    if (!fs.existsSync(full)) return;
    for (const f of fs.readdirSync(full, { withFileTypes: true })) {
      const name = dir + "/" + f.name;
      if (f.isDirectory() && !f.isSymbolicLink()) walk(name);
      else if (f.isFile() && re.test(f.name)) found.push(name);
    }
  }
  walk(start);
  return found;
}
export function mediaList(root) {
  return files(root, "assets/images", /\.(webp|png|jpe?g|avif|gif|svg)$/i)
    .map((id) => {
      const info = fs.statSync(local(root, id));
      return {
        id,
        name: path.basename(id),
        folder: id.split("/").at(-2),
        size: info.size,
        time: info.mtimeMs,
      };
    })
    .sort((a, b) => b.time - a.time);
}
function split(raw) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(raw);
  if (!m || m.index) fail("Brak nagłówka YAML");
  const yaml = parseDocument(m[1]);
  if (yaml.errors.length) fail(yaml.errors[0].message);
  return {
    yaml,
    data: yaml.toJS({ maxAliasCount: 10 }) || {},
    body: raw
      .slice(m[0].length)
      .replace(/^\r?\n/, "")
      .replace(/\r\n/g, "\n"),
  };
}
// A district has no entry in the catalog: its file sits in the city directory.
const cityOf = (catalog, id) => {
  const parent = id.replace(/\/[^/]+\.md$/, ".md");
  return catalog.targets.find((t) => t.id === parent && t.label === "Miasto");
};
export function listDocuments(root, catalog) {
  return files(root, "content", /\.md$/)
    .filter(
      (id) =>
        Object.hasOwn(schemas, id.split("/")[1]) &&
        langs.includes(id.split("/")[2]),
    )
    .map((id) => {
      const file = local(root, id),
        raw = fs.readFileSync(file, "utf8");
      const [, type, lang, ...rest] = id.split("/"),
        slug = rest.join("/").slice(0, -3);
      const { data, body } = split(raw);
      const option = catalog.targets.find((x) => x.id === id);
      const city = type === "pages" && !option && cityOf(catalog, id);
      const title = data.title || option?.title || slug;
      const url =
        option?.url ||
        prefix(lang) + "/" + (type === "blog" ? "blog/" : "") + slug;
      return {
        id,
        type,
        group: option?.group || (city ? "locations" : type),
        label: option?.label || (city ? "Dzielnica" : undefined),
        parent: option?.parent || (city ? city.id : undefined),
        region: option?.region,
        lang,
        slug,
        title,
        url,
        data,
        body,
        revision: hash(raw),
        time: fs.statSync(file).mtimeMs,
        example: /^# DUMMY/m.test(raw),
      };
    })
    .sort(
      (a, b) =>
        (b.data.updated || b.data.date || "").localeCompare(
          a.data.updated || a.data.date || "",
        ) || langs.indexOf(a.lang) - langs.indexOf(b.lang),
    );
}
export function documentText(
  root,
  catalog,
  input,
  current,
  originalId = input.id,
) {
  const { id, body } = input;
  const [dir, type, lang, ...rest] = id.split("/");
  const slug = rest.join("/").slice(0, -3);
  if (
    dir !== "content" ||
    !Object.hasOwn(schemas, type) ||
    !langs.includes(lang) ||
    !id.endsWith(".md")
  )
    fail("Nieznana kolekcja");
  const target = catalog.targets.find((t) => t.id === id),
    district = type === "pages" && !target && cityOf(catalog, id);
  if (type === "blog") {
    if (
      !slugPattern.test(slug) ||
      slug.length > 140 ||
      catalog.reserved.includes(prefix(lang) + "/blog/" + slug)
    )
      fail("Niedozwolony lub zarezerwowany adres wpisu");
  } else if (district) {
    const name = slug.split("/").at(-1);
    if (!slugPattern.test(name) || name.length > 80)
      fail("Adres dzielnicy może zawierać małe litery, cyfry i myślniki.");
    if (!input.data?.title) fail("Wpisz nazwę dzielnicy.");
    if (typeof body !== "string" || !body.trim())
      fail("Uzupełnij treść dzielnicy.");
  } else if (!target && current === null)
    fail("Wybierz istniejącą stronę Astro");
  else if (input.data?.title) fail("Nazwa tej strony pochodzi z witryny.");
  const parsed = schemas[type].safeParse(input.data);
  if (!parsed.success)
    fail(
      "Sprawdź pole " +
        parsed.error.issues[0].path.join(" → ") +
        ". Uzupełnij wymagane wartości lub popraw format.",
    );
  const data = parsed.data;
  if (
    typeof body !== "string" ||
    body.length > 500000 ||
    (!body.trim() &&
      !data.draft &&
      (type === "blog" ||
        (!data.lede && !data.description && !data.faq?.length)))
  )
    fail("Uzupełnij treść lub zapisz wpis jako szkic.");
  if (!body.trim() && target?.label === "Miasto")
    fail("Uzupełnij treść. Opis miasta zastępuje cały artykuł z szablonu.");
  if (data.updated && data.date > data.updated)
    fail("Aktualizacja nie może poprzedzać daty wpisu");
  if (type === "blog") {
    if (
      listDocuments(root, catalog).some(
        (d) =>
          d.type === type &&
          d.lang === lang &&
          d.id !== originalId &&
          d.data.translationKey === data.translationKey,
      )
    )
      fail("Ten wpis ma już wersję w wybranym języku.", 409);
    for (const image of [data.cover, data.ogImage].filter(Boolean)) {
      const rel = slash(
        path.relative(root, path.resolve(path.dirname(local(root, id)), image)),
      );
      if (
        !mediaList(root).some((x) => x.id === rel) ||
        image !== "../".repeat(id.split("/").length - 1) + rel
      )
        fail("Wybierz obraz z biblioteki mediów.");
    }
  }
  const { yaml, data: old } =
    current === null ? { yaml: parseDocument(""), data: {} } : split(current);
  for (const key of Object.keys(old)) if (!(key in data)) yaml.delete(key);
  for (const [key, val] of Object.entries(data))
    if (JSON.stringify(old[key]) !== JSON.stringify(val)) yaml.set(key, val);
  let text = yaml.contents ? yaml.toString({ lineWidth: 0 }) : "";
  if (input.clearExample === true) text = text.replace(/^# DUMMY[^\n]*\n/m, "");
  const out = "---\n" + text + "---\n\n" + body.trimEnd() + "\n";
  split(out);
  return current?.includes("\r\n") ? out.replace(/\n/g, "\r\n") : out;
}

/** Replaces only the question list, everything else stays as it was. */
export function replaceFaq(raw, faq) {
  const { yaml } = split(raw);
  // Without questions the page goes back to the ones from its template.
  if (faq.length) yaml.set("faq", faq);
  else yaml.delete("faq");
  const header = /^\uFEFF?---\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m;
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = "---\n" + yaml.toString({ lineWidth: 0 }) + "---\n";
  return raw.replace(header, () => text.replace(/\n/g, eol));
}
export const documentData = (raw) => split(raw).data;

const quickFields = z
  .object({
    date,
    draft: z.boolean(),
    metaTitle: z.string().trim(),
    description: nonempty,
    slug: z.string().max(140).regex(slugPattern),
  })
  .strict();

export function quickPost(root, catalog, original, current, fields) {
  const parsed = quickFields.safeParse(fields);
  if (!parsed.success) fail("Sprawdź datę, status, opis i adres wpisu.");
  const { slug, draft, metaTitle, ...changes } = parsed.data;
  const id = "content/blog/" + original.lang + "/" + slug + ".md";
  const data = { ...original.data, ...changes, draft, metaTitle };
  if (!draft) delete data.draft;
  if (!metaTitle) delete data.metaTitle;
  const raw = documentText(
    root,
    catalog,
    { id, data, body: original.body },
    current,
    original.id,
  );
  // Keep the entire original Markdown body, including trailing whitespace.
  const header = /^\uFEFF?---\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m;
  return { id, raw: raw.match(header)[0] + current.replace(header, "") };
}

export function ensureTranslationFree(root, catalog, raw, ignoreId) {
  const { data } = split(raw);
  const lang = ignoreId.split("/")[2];
  if (
    listDocuments(root, catalog).some(
      (d) =>
        d.type === "blog" &&
        d.lang === lang &&
        d.id !== ignoreId &&
        d.data.translationKey === data.translationKey,
    )
  )
    fail("Ta wersja językowa ma już inny wpis.", 409);
}

// Extract only literal text nodes. The website modules are never executed.
function parseSource(file, raw) {
  const tree = ts.createSourceFile(
    file,
    raw,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  if (tree.parseDiagnostics.length) fail("Błąd składni w " + file);
  const nodes = new Map();
  function walk(n, keys) {
    if (!n) return;
    if (
      ts.isAsExpression(n) ||
      ts.isSatisfiesExpression(n) ||
      ts.isParenthesizedExpression(n)
    )
      return walk(n.expression, keys);
    if (ts.isObjectLiteralExpression(n))
      for (const p of n.properties) {
        if (ts.isPropertyAssignment(p))
          walk(p.initializer, [...keys, p.name.text]);
      }
    if (ts.isArrayLiteralExpression(n))
      n.elements.forEach((v, i) => walk(v, [...keys, i]));
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n))
      nodes.set(keys.join("."), {
        value: n.text,
        start: n.getStart(tree),
        end: n.end,
      });
  }
  for (const s of tree.statements)
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations)
        walk(d.initializer, [d.name.text]);
  return nodes;
}
const base = "data/static/";
const pages = {
  home: "Strona główna",
  about: "O mnie",
  services: "Usługi",
  contact: "Kontakt",
  blog: "Blog",
  calculator: "Kalkulator",
  "case-studies": "Case studies",
  landing: "Specjalizacje",
  locations: "Lokalizacje",
};
// Same slug rules as the website uses for generated city addresses.
export const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
const fixed =
  /^(id|slug|href|type|display|flag|photo|relationship|day|numberLocale|currency|variant|from|to|lang|locale|code|target|icon|unitKey|formatLocale)$/;
export function siteCatalog(root) {
  const sourceCache = new Map();
  function source(file) {
    if (!sourceCache.has(file)) {
      const raw = fs.readFileSync(local(root, file), "utf8");
      sourceCache.set(file, { raw, nodes: parseSource(file, raw) });
    }
    return sourceCache.get(file);
  }
  function catalog() {
    const sections = [],
      targets = [],
      reserved = [];
    function add(file, name, lang, title, ok) {
      const { raw, nodes } = source(file);
      const fields = Array.from(nodes)
        .filter(
          ([k, node]) =>
            ok(k) && !fixed.test(k.split(".").at(-1)) && node.value !== "",
        )
        .map(([key, { value }]) => ({ key, value }));
      if (fields.length)
        sections.push({
          id: name + "/" + lang,
          lang,
          title,
          file,
          revision: hash(raw),
          fields,
        });
    }
    const navFile = base + "navigation.ts",
      nav = source(navFile).nodes;
    const cases = source(base + "case-studies.ts").nodes;
    const cities = source(base + "locations/generated.ts").nodes;
    const names = source(base + "locations/regions.ts").nodes;
    const forms = source(base + "locations/pl-city-forms.ts").nodes;
    const geo = geography(
      source(base + "locations/generated.ts"),
      source(base + "locations/pl-city-forms.ts"),
    );
    const get = (k) => nav.get(k)?.value;
    const list = (key) => {
      const found = [];
      while (nav.has(key + "." + found.length + ".href"))
        found.push(key + "." + found.length);
      return found;
    };
    for (const lang of langs) {
      for (const [page, label] of Object.entries(pages)) {
        const start = (page === "about" ? "aboutPage." : "") + lang + ".";
        add(base + "pages/" + page + ".ts", page, lang, label, (key) =>
          key.startsWith(start),
        );
      }
      add(
        navFile,
        "menu",
        lang,
        "Menu i nawigacja",
        (k) =>
          k.startsWith(lang + ".") &&
          /\.(title|label|description|eyebrow|text)$/.test(k),
      );
      add(
        base + "pages/about.ts",
        "career",
        lang,
        "Doświadczenie",
        (k) => k.startsWith("career.") && k.endsWith("." + lang),
      );
      add(
        base + "case-studies.ts",
        "projects",
        lang,
        "Pytania i opisy projektów",
        (k) => k.startsWith("walkthroughs.") && k.endsWith("." + lang),
      );
      add(
        base + "pages/platforms.ts",
        "platforms",
        lang,
        "Technologie i platformy",
        (k) =>
          k.startsWith("PLATFORM_INFO.") && k.includes(".text." + lang + "."),
      );
      add(
        navFile,
        "platformNames",
        "all",
        "Nazwy technologii",
        (k) => /^PLATFORMS\.\d+\.label$/.test(k) && lang === "pl",
      );
      const items = new Map();
      for (let i = 0; nav.has(lang + ".items." + i + ".id"); i++)
        items.set(get(lang + ".items." + i + ".id"), lang + ".items." + i);
      const page = (group, label, title, url, more) => {
        if (!title || !url || targets.some((t) => t.url === url)) return;
        targets.push({
          id: "content/pages/" + lang + url.slice(prefix(lang).length) + ".md",
          title,
          url,
          lang,
          type: "pages",
          group,
          label,
          ...more,
        });
      };
      // Pages without Markdown support are edited through their text section.
      const text = (group, label, title, url, section) =>
        targets.push({
          id: section,
          title,
          url,
          lang,
          type: "pages",
          group,
          label,
          section,
        });
      const link = (group, label, key, topic) =>
        page(group, label, get(key + ".label"), get(key + ".href"), {
          menuKey: key,
          topic,
        });
      const hub = (label, key) =>
        page(
          "taxonomies",
          label,
          get(key + ".title") || get(key + ".label"),
          get(key + ".href"),
          { menuKey: key },
        );

      for (const [id, name] of [
        ["home", "home"],
        ["about", "about"],
        ["case-studies", "case-studies"],
        ["calculators", "calculator"],
      ])
        text(
          "pages",
          "Podstrona",
          pages[name],
          get(items.get(id) + ".href"),
          name + "/" + lang,
        );
      text(
        "pages",
        "Podstrona",
        pages.contact,
        get(lang + ".contact"),
        "contact/" + lang,
      );

      const services = items.get("services");
      page(
        "taxonomies",
        "Lista usług",
        get(services + ".label"),
        get(services + ".href"),
        { menuKey: services },
      );
      for (const column of list(services + ".columns")) {
        hub("Kategoria usług", column);
        for (const key of list(column + ".links"))
          link("services", "Usługa", key);
      }

      const expertise = items.get("expertise");
      page(
        "taxonomies",
        "Lista specjalizacji",
        get(expertise + ".label"),
        get(expertise + ".href"),
        { menuKey: expertise },
      );
      // Column order is fixed by the website: industries, locations, technologies.
      const [industries, locations, technologies] = list(
        expertise + ".columns",
      );
      const business = industries + ".groups.0";
      hub("Lista specjalizacji", industries);
      hub("Lista specjalizacji", business);
      hub("Lista lokalizacji", locations);
      hub("Lista specjalizacji", technologies);
      for (const key of list(industries + ".links"))
        link("industries", "Branża", key, "industry:" + key.split(".").at(-1));
      for (const key of list(business + ".links"))
        link(
          "industries",
          "Typ biznesu",
          key,
          "business:" +
            ["ecommerce", "local", "b2b", "personal"][
              Number(key.split(".").at(-1))
            ],
        );
      for (let i = 0; nav.has("PLATFORMS." + i + ".slug"); i++) {
        const key = "PLATFORMS." + i,
          only = [];
        while (nav.has(key + ".only." + only.length))
          only.push(get(key + ".only." + only.length));
        if (only.length && !only.includes(lang)) continue;
        page(
          "technologies",
          get(key + ".kind") === "platform" ? "Platforma" : "Technologia",
          get(key + ".label"),
          get(technologies + ".href") + "/" + get(key + ".slug"),
          { menuKey: key, topic: "platform:" + get(key + ".slug") },
        );
      }
      const countries = list(locations + ".groups.0.links");
      for (const key of countries)
        link("locations", "Państwo", key, "country:" + get(key + ".flag"));
      for (const key of countries) {
        const url = get(key + ".href"),
          parent = targets.find((t) => t.url === url)?.id;
        const start = "LOCATIONS.countries." + get(key + ".flag") + ".cities.";
        const found = [];
        for (let i = 0; cities.has(start + i + ".id"); i++)
          found.push({
            topic: "city:" + cities.get(start + i + ".id").value,
            title: cities.get(start + i + ".name." + lang)?.value,
            region: cities.get(start + i + ".region")?.value,
          });
        for (const region of new Set(found.map((c) => c.region))) {
          const title =
            names.get("REGION_NAMES." + region + "." + lang)?.value || region;
          page("locations", "Region", title, url + "/" + slugify(title), {
            parent,
            topic: "region:" + get(key + ".flag") + ":" + region,
            vars: {
              cities: new Intl.ListFormat(lang, { type: "conjunction" }).format(
                found.filter((c) => c.region === region).map((c) => c.title),
              ),
              inRegion:
                names.get("REGION_IN." + region + "." + lang)?.value || title,
            },
            region,
          });
        }
        for (const { title, region, topic } of found) {
          if (!title) continue;
          const inCity = forms.get("forms." + title + ".0")?.value,
            fromCity = forms.get("forms." + title + ".1")?.value;
          const area =
            title === "Świętochłowice"
              ? "Górnego Śląska"
              : forms.get("regions." + region)?.value || "okolic";
          page("locations", "Miasto", title, url + "/" + slugify(title), {
            parent,
            topic,
            vars: {
              ...geo(topic, lang, title, inCity || "w Twoim mieście"),
              ...(lang === "pl"
                ? {
                    inCity: inCity || "w Twoim mieście",
                    fromCity: fromCity || "z okolicy",
                    location: inCity || "– " + title,
                    market: fromCity ? fromCity + " i " + area : "– " + title,
                  }
                : {}),
            },
            region,
          });
        }
      }

      const blog = items.get("blog");
      text(
        "taxonomies",
        "Lista wpisów",
        get(blog + ".label"),
        get(blog + ".href"),
        "blog/" + lang,
      );
      reserved.push(get(blog + ".href"));
      list(blog + ".links").forEach((key, i) => {
        const title = get(key + ".label"),
          id = "blog-category-" + (i + 1);
        add(navFile, id, lang, "Kategoria bloga: " + title, (k) =>
          k.startsWith(key + "."),
        );
        text(
          "taxonomies",
          "Kategoria bloga",
          title,
          get(key + ".href"),
          id + "/" + lang,
        );
        reserved.push(get(key + ".href"));
      });
      for (const [key, { value: title }] of cases) {
        const found = key.match(/^walkthroughs\.(\d+)\.question\.(pl|en|es)$/);
        if (!found || found[2] !== lang) continue;
        const slug = "p-" + found[1];
        targets.push({
          id: "content/case-studies/" + lang + "/" + slug + ".md",
          title,
          url:
            prefix(lang) +
            (lang === "es" ? "/casos-de-exito/" : "/case-studies/") +
            slug,
          lang,
          type: "case-studies",
          group: "case-studies",
          label: "Case study",
        });
      }
    }
    add(
      base + "pages/about.ts",
      "profile",
      "all",
      "Link do profilu Useme",
      (k) => k.startsWith("profile."),
    );
    add(
      base + "pages/contact.ts",
      "details",
      "all",
      "Telefon, adres i godziny pracy",
      (k) => k.startsWith("CONTACT_"),
    );
    add(
      "lib/configs/contact.js",
      "email",
      "all",
      "Adres e-mail",
      (k) => k === "CONTACT_EMAIL",
    );
    return { sections, targets, reserved };
  }
  return { catalog, source };
}
export function replaceFields(section, source, changes) {
  const allowed = new Set(section.fields.map((f) => f.key));
  const patches = [];
  for (const [k, value] of Object.entries(changes)) {
    if (
      !allowed.has(k) ||
      typeof value !== "string" ||
      !value.trim() ||
      value.length > 15000
    )
      fail("Nieprawidłowe pole " + k);
    const node = source.nodes.get(k);
    if (k === "CONTACT_EMAIL" && !z.email().safeParse(value).success)
      fail("Sprawdź adres e-mail");
    if (/^https?:/.test(node.value) && !/^https?:\/\/[^\s]+$/.test(value))
      fail("Sprawdź adres URL");
    if (
      k.startsWith("CONTACT_HOURS.") &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    )
      fail("Godziny wpisz w formacie HH:MM");
    const tokens = (s) => (s.match(/\{[\w]+\}/g) || []).sort().join();
    if (tokens(node.value) !== tokens(value))
      fail("Zachowaj znaczniki szablonu w polu " + k);
    patches.push({ ...node, text: JSON.stringify(value) });
  }
  let raw = source.raw;
  for (const p of patches.sort((a, b) => b.start - a.start))
    raw = raw.slice(0, p.start) + p.text + raw.slice(p.end);
  parseSource(section.file, raw);
  return raw;
}
