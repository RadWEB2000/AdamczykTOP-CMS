import { z } from "zod";
import { fail, langs, slugify } from "./site.mjs";

export const faqFile = "data/faq.json";
export const testimonialsFile = "data/testimonials.json";
export const readFaq = (raw) => (raw ? JSON.parse(raw) : []);
export const readTestimonials = (raw) =>
  raw ? JSON.parse(raw) : { list: [], pages: {} };

const text = (max) => z.string().trim().max(max);
const translated = (max) =>
  z.object({ pl: text(max), en: text(max), es: text(max) }).strict();
const names = { pl: "polskiej", en: "angielskiej", es: "hiszpańskiej" };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

function uniqueId(list, name, fallback) {
  const base = slugify(name).slice(0, 60).replace(/-$/, "") || fallback;
  let id = base;
  for (let n = 2; list.some((x) => x.id === id); n++) id = base + "-" + n;
  return id;
}

// ——— Pytania FAQ ———
const question = z.object({ q: translated(300), a: translated(5000) }).strict();
const refs = (doc) => (doc.data.faq || []).filter((f) => f.id);
const usedBy = (id, docs) =>
  docs.filter((d) => refs(d).some((f) => f.id === id));

export function saveQuestion(list, { id = null, data }) {
  const parsed = question.safeParse(data);
  if (!parsed.success)
    fail("Pytanie może mieć do 300 znaków, a odpowiedź do 5000.");
  const next = parsed.data;
  const filled = langs.filter((l) => next.q[l] || next.a[l]);
  if (!filled.length) fail("Wpisz pytanie i odpowiedź.");
  for (const l of filled) {
    if (!next.q[l] || !next.a[l])
      fail("Uzupełnij pytanie i odpowiedź w wersji " + names[l] + ".");
    const twin = list.find(
      (x) => x.id !== id && x.q[l] && same(x.q[l], next.q[l]),
    );
    if (twin)
      fail(
        (twin.archived
          ? "To pytanie jest w archiwum bazy w wersji "
          : "To pytanie jest już w bazie w wersji ") +
          names[l] +
          ".",
        409,
      );
  }
  if (id !== null) {
    const old = list.find((x) => x.id === id);
    if (!old) fail("Nie znaleziono pytania.", 404);
    const entry = { id, ...(old.archived && { archived: true }), ...next };
    return { entry, list: list.map((x) => (x.id === id ? entry : x)) };
  }
  const entry = { id: uniqueId(list, next.q[filled[0]], "pytanie"), ...next };
  return { entry, list: [...list, entry] };
}

/** Documents must never point to a question that is no longer in the file. */
export function checkQuestions(list, docs) {
  for (const doc of docs)
    for (const { id } of refs(doc))
      if (!list.some((x) => x.id === id))
        fail(
          "Treść „" + doc.title + "” używa pytania, którego nie ma w bazie.",
          409,
        );
}

export function deleteQuestion(list, id, docs) {
  const entry = list.find((x) => x.id === id);
  if (!entry) fail("Nie znaleziono pytania.", 404);
  const count = usedBy(id, docs).length;
  if (count)
    fail(
      "Pytanie jest używane w treściach (" + count + "). Najpierw je odepnij.",
      409,
    );
  return { entry, list: list.filter((x) => x !== entry) };
}

/** Own questions with exactly the same text become references to the base. */
export function linkQuestion(doc, entry) {
  const q = entry.q[doc.lang],
    a = entry.a[doc.lang];
  let found = false;
  const faq = (doc.data.faq || []).map((f) => {
    if (f.id || !q || f.q.trim() !== q || f.a.trim() !== a) return f;
    found = true;
    return { id: entry.id };
  });
  return found ? faq : null;
}

// The same comparison groups questions in the panel (src/faqSearch.ts).
const plain = (s) =>
  (
    s
      .toLowerCase()
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[a-z0-9]+/g) || []
  ).join(" ");

/**
 * Archives, restores or deletes many questions at once: `{ id }` from the base
 * or `{ lang, q }` written only in documents. Returns the new base and the
 * question lists of the changed documents.
 */
export function bulkQuestions(list, { action, questions }, docs) {
  if (
    !["archive", "restore", "delete"].includes(action) ||
    !Array.isArray(questions) ||
    !questions.length
  )
    fail("Nieprawidłowa operacja na pytaniach.");
  const changed = new Map();
  const faqOf = (doc) => changed.get(doc.id) || doc.data.faq || [];
  const replace = (doc, test, value) => {
    const faq = faqOf(doc);
    if (faq.some(test))
      changed.set(
        doc.id,
        faq.flatMap((f) => (test(f) ? value : [f])),
      );
  };
  let next = list;
  for (const item of questions) {
    if (item?.id) {
      if (!next.some((x) => x.id === item.id))
        fail("Nie znaleziono pytania. Odśwież panel.", 409);
      if (action === "delete") {
        next = next.filter((x) => x.id !== item.id);
        for (const doc of docs) replace(doc, (f) => f.id === item.id, []);
      } else
        next = next.map((x) => {
          if (x.id !== item.id) return x;
          const { id, archived, ...rest } = x;
          return {
            id,
            ...(action === "archive" && { archived: true }),
            ...rest,
          };
        });
      continue;
    }
    if (action === "restore" || typeof item?.q !== "string")
      fail("Nieprawidłowa operacja na pytaniach.");
    const key = plain(item.q);
    const test = (f) => !f.id && plain(f.q) === key;
    const places = docs.filter(
      (d) => d.lang === item.lang && faqOf(d).some(test),
    );
    if (!places.length) fail("Nie znaleziono pytania. Odśwież panel.", 409);
    let value = [];
    if (action === "archive") {
      const found = places.flatMap((d) => faqOf(d).filter(test));
      if (found.some((f) => f.a.trim() !== found[0].a.trim()))
        fail(
          "Pytanie „" +
            item.q +
            "” ma w treściach różne odpowiedzi. Najpierw je ujednolić.",
          409,
        );
      const empty = { pl: "", en: "", es: "" };
      const { entry } = saveQuestion(next, {
        data: {
          q: { ...empty, [item.lang]: found[0].q },
          a: { ...empty, [item.lang]: found[0].a },
        },
      });
      const { id, ...rest } = entry;
      next = [...next, { id, archived: true, ...rest }];
      value = [{ id }];
    }
    for (const doc of places) replace(doc, test, value);
  }
  return { list: next, changed };
}

// ——— Opinie ———
const testimonial = z
  .object({
    relationship: z.enum(["client", "colleague"]),
    anonymous: z.boolean().optional(),
    name: text(100),
    company: text(120),
    date: z.iso.date().optional(),
    photo: z
      .string()
      .regex(/^\.\.\/assets\/images\/.+\.(webp|png|jpe?g|avif|svg)$/i)
      .optional(),
    text: translated(5000),
    excerpt: translated(400),
  })
  .strict();
const labels = {
  name: "Imię i nazwisko",
  company: "Firma",
  date: "Data",
  photo: "Zdjęcie",
  text: "Treść opinii",
  excerpt: "Fragment na karty",
};

/** Places where the website renders the testimonials section. */
export const showsTestimonials = (t) =>
  ["home", "about"].includes(t.section?.split("/")[0]) ||
  ["Lista usług", "Kategoria usług", "Usługa"].includes(t.label);
const address = (url) => url.replace(/\/$/, "") || "/";

export function saveTestimonial(data, { id = null, data: input }, media) {
  const parsed = testimonial.safeParse(input);
  if (!parsed.success) {
    const [field, lang] = parsed.error.issues[0].path;
    fail(
      "Sprawdź pole " +
        (labels[field] || "opinii") +
        (lang ? " → " + lang.toUpperCase() : "") +
        ".",
    );
  }
  const { anonymous, ...next } = parsed.data;
  if (!anonymous && !next.name)
    fail("Podaj imię i nazwisko albo oznacz opinię jako anonimową.");
  if (!langs.some((l) => next.text[l])) fail("Wpisz treść opinii.");
  for (const l of langs)
    if (next.excerpt[l] && !next.text[l])
      fail("Uzupełnij pełną treść w wersji " + names[l] + ".");
  if (next.photo && !media.some((m) => "../" + m.id === next.photo))
    fail("Wybierz zdjęcie z biblioteki mediów.");
  const body = { ...(anonymous && { anonymous }), ...next };
  if (id !== null) {
    if (!data.list.some((x) => x.id === id))
      fail("Nie znaleziono opinii.", 404);
    const entry = { id, ...body };
    return {
      entry,
      data: { ...data, list: data.list.map((x) => (x.id === id ? entry : x)) },
    };
  }
  const entry = {
    id: uniqueId(data.list, anonymous ? "klient" : next.name, "opinia"),
    ...body,
  };
  return { entry, data: { ...data, list: [...data.list, entry] } };
}

/** A page left without its last chosen testimonial goes back to showing all. */
export function deleteTestimonial(data, id) {
  const entry = data.list.find((x) => x.id === id);
  if (!entry) fail("Nie znaleziono opinii.", 404);
  const pages = {};
  for (const [url, ids] of Object.entries(data.pages)) {
    const rest = ids.filter((x) => x !== id);
    if (rest.length || !ids.length) pages[url] = rest;
  }
  return { entry, data: { list: data.list.filter((x) => x !== entry), pages } };
}

export function chooseTestimonials(data, targets, { pages: ids, chosen }) {
  if (!Array.isArray(ids) || !ids.length) fail("Wybierz stronę witryny.");
  if (
    chosen !== null &&
    (!Array.isArray(chosen) ||
      new Set(chosen).size !== chosen.length ||
      chosen.some((id) => !data.list.some((x) => x.id === id)))
  )
    fail("Nieprawidłowy wybór opinii. Odśwież panel.");
  const pages = { ...data.pages };
  let title;
  for (const id of ids) {
    const target = targets.find((t) => t.id === id);
    if (!target || !showsTestimonials(target))
      fail("Ta strona nie pokazuje opinii.");
    title ??= target.title;
    if (chosen === null) delete pages[address(target.url)];
    else pages[address(target.url)] = chosen;
  }
  return { title, data: { ...data, pages } };
}
