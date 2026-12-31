import { z } from "zod";
import { fail } from "./site.mjs";

export const authorsFile = "data/authors.json";
const text = (max) => z.string().trim().max(max);
const translated = (max) =>
  z.object({ pl: text(max), en: text(max), es: text(max) }).strict();
const link = z.union([
  z.literal(""),
  z.url({ protocol: /^https$/, hostname: z.regexes.domain }).max(500),
]);
const profile = z
  .object({
    firstName: text(60).min(1),
    lastName: text(60),
    photo: z
      .string()
      .regex(/^\.\.\/assets\/images\/.+\.(webp|png|jpe?g|avif)$/i)
      .optional(),
    role: translated(120),
    bio: translated(1500),
    links: z
      .object({
        website: link,
        facebook: link,
        youtube: link,
        instagram: link,
        linkedin: link,
      })
      .strict(),
  })
  .strict();
const labels = {
  firstName: "Imię",
  lastName: "Nazwisko",
  photo: "Zdjęcie",
  role: "Funkcja",
  bio: "Bio",
  links: "Linki",
};

export const readAuthors = (raw) => (raw ? JSON.parse(raw) : []);
export const authorName = (a) => (a.firstName + " " + a.lastName).trim();
const postsOf = (author, docs) =>
  docs.filter(
    (d) =>
      d.type === "blog" &&
      [author.id, authorName(author)].includes(d.data.author),
  );

function slug(name) {
  return name
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Posts must never point to a profile that is no longer in the file. */
export function checkRemoved(before, after, docs) {
  for (const author of before) {
    if (after.some((a) => a.id === author.id)) continue;
    const count = postsOf(author, docs).length;
    if (count)
      fail(
        authorName(author) +
          " ma przypisane wpisy (" +
          count +
          "). Najpierw zmień w nich autora.",
        409,
      );
  }
  if (!after.some((a) => a.owner)) fail("Strona musi mieć właściciela.");
}

export function saveAuthor(authors, { id = null, data }, media) {
  const parsed = profile.safeParse(data);
  if (!parsed.success) {
    const [field, key] = parsed.error.issues[0].path;
    fail(
      "Sprawdź pole " +
        (labels[field] || field || "profilu") +
        (key ? " → " + key : "") +
        ". Linki muszą zaczynać się od https://.",
    );
  }
  const next = parsed.data;
  if (next.photo && !media.some((m) => "../" + m.id === next.photo))
    fail("Wybierz zdjęcie z biblioteki mediów.");
  if (id !== null) {
    const old = authors.find((a) => a.id === id);
    if (!old) fail("Nie znaleziono użytkownika.", 404);
    if (old.owner && !next.lastName) fail("Podaj nazwisko właściciela strony.");
    const author = { id, ...(old.owner && { owner: true }), ...next };
    return { author, authors: authors.map((a) => (a === old ? author : a)) };
  }
  const base = slug(authorName(next));
  if (!base) fail("Imię musi zawierać litery lub cyfry.");
  let unique = base;
  for (let n = 2; authors.some((a) => a.id === unique); n++)
    unique = base + "-" + n;
  // The first profile on a new site belongs to its owner.
  const author = {
    id: unique,
    ...(!authors.length && { owner: true }),
    ...next,
  };
  return { author, authors: [...authors, author] };
}

export function deleteAuthor(authors, id, docs) {
  const author = authors.find((a) => a.id === id);
  if (!author) fail("Nie znaleziono użytkownika.", 404);
  if (author.owner) fail("Nie można usunąć właściciela strony.");
  const next = authors.filter((a) => a !== author);
  checkRemoved(authors, next, docs);
  return { author, authors: next };
}
