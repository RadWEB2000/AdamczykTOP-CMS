import type { Data, Doc, FaqEntry, FaqItem, Lang, State } from "./model";

/** Pytanie do wyboru: z bazy (`entry`) albo wpisane w pojedynczej treści. */
export type Question = {
  key: string;
  q: string;
  a: string;
  entry?: FaqEntry;
  /** Brak wersji w wybranym języku, `q` i `a` są w innym. */
  missing?: boolean;
  /** Treści w dowolnym języku, które korzystają z pytania. */
  docs: Doc[];
};

const stopwords = new Set(
  (
    "a aby albo ale bez bo by byc byl byla bylo byly bym ci co czy czym dla do gdy gdzie go i ich ile im inne innych ja jak jaka jaki jakie jako je jego jej jesli jest jestem juz kiedy kto ktora ktore ktorego ktorej ktory ktorych ktorym lub ma maja mam mi mnie moga moge moj moja moje mozna moze mozesz musi musze na nad nam nas nasz nie niz no o od on ona one oraz po pod podczas przed przez przy sa samo sam sama sie swoj swoja swoje ta tak tam te tego tej ten to tu tym tylko w we wiec wszystko z za ze zeby " +
    "about all an and any are as at be been but can do does for from had has have how if in into is it its may more my need not of on or our should so than that the their them then there these they this those was we what when where which who why will with would you your " +
    "al algo antes como con cual cuales cuando cuanto cuanta de del desde donde el ella en entre era es esa ese eso esta estan este esto hay la las le lo los mas me mi mis muy ni o para pero por porque puede puedo que quien se ser si sin sobre son su sus tambien te tiene tienen tu tus un una uno unos y ya"
  ).split(" "),
);
export const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const words = (s: string) => plain(s).match(/[a-z0-9]+/g) || [];
const terms = (s: string) => {
  const all = words(s);
  const useful = all.filter((w) => w.length > 1 && !stopwords.has(w));
  return useful.length ? useful : all;
};
// Początek słowa łączy odmiany: strona, stronie, stronami.
const stem = (w: string) => w.slice(0, 5);
const sameQuestion = (s: string) => words(s).join(" ");

export const resolveFaq = (state: State, items: FaqItem[] = [], lang: Lang) =>
  items.flatMap((item) => {
    if (item.id === undefined) return [item];
    const entry = state.faq.list.find((x) => x.id === item.id);
    return entry?.q[lang] && !entry.archived
      ? [{ q: entry.q[lang], a: entry.a[lang] }]
      : [];
  });

export const questionUse = (state: State, id: string) =>
  state.docs.filter((d) => d.data.faq?.some((f) => f.id === id));

export function questions(state: State, lang: Lang, fallback = false) {
  const found: Question[] = [];
  const known = new Map<string, Question>();
  for (const entry of state.faq.list) {
    const missing = !entry.q[lang];
    if ((missing || entry.archived) && !fallback) continue;
    const text = missing
      ? (["pl", "en", "es"] as const).find((l) => entry.q[l])!
      : lang;
    const item: Question = {
      key: "base/" + entry.id,
      q: entry.q[text],
      a: entry.a[text],
      entry,
      missing,
      docs: questionUse(state, entry.id),
    };
    found.push(item);
    if (!missing && !entry.archived) known.set(sameQuestion(item.q), item);
  }
  for (const doc of state.docs)
    if (doc.lang === lang)
      for (const item of doc.data.faq || []) {
        if (item.id !== undefined) continue;
        const key = sameQuestion(item.q);
        const old = known.get(key);
        if (old) {
          if (!old.entry && !old.docs.includes(doc)) old.docs.push(doc);
          continue;
        }
        const next = { key: "own/" + key, q: item.q, a: item.a, docs: [doc] };
        known.set(key, next);
        found.push(next);
      }
  return found;
}

/** Temat pytania wynika też z treści, w których już jest. */
const context = ({ docs }: Question) =>
  docs.map((d) => [d.title, ...(d.data.tags || [])].join(" ")).join(" ");

/** Słowa rzadkie w całej bazie mówią o temacie więcej niż częste. */
function rarity(list: Question[]) {
  const seen = new Map<string, number>();
  for (const { q, a } of list)
    for (const s of new Set(terms(q + " " + a).map(stem)))
      seen.set(s, (seen.get(s) || 0) + 1);
  return (s: string) => Math.log(1 + list.length / (1 + (seen.get(s) || 0)));
}

/** Najwyżej jedna literówka. */
function close(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let x = a.length,
    y = b.length;
  while (x > i && y > i && a[x - 1] === b[y - 1]) {
    x--;
    y--;
  }
  return Math.max(x, y) - i <= 1;
}
function match(query: string, word: string) {
  if (word === query) return 1;
  if (word.startsWith(query)) return 0.9;
  if (query.length < 5 || word.length < 4) return 0;
  if (stem(query) === stem(word)) return 0.7;
  return close(query, word) ||
    (word.length > query.length && close(query, word.slice(0, query.length)))
    ? 0.5
    : 0;
}

export function searchQuestions(list: Question[], query: string) {
  const wanted = [...new Set(terms(query))];
  if (!wanted.length) return list;
  const weight = rarity(list);
  return list
    .map((item) => {
      const q = words(item.q),
        a = words(item.a),
        topic = words(context(item));
      let score = 0,
        hits = 0;
      for (const term of wanted) {
        const best = (all: string[]) =>
          all.reduce((max, w) => Math.max(max, match(term, w)), 0);
        const value = Math.max(best(q) * 3, best(a), best(topic));
        if (value) hits++;
        score += value * weight(stem(term));
      }
      return { item, score, hits };
    })
    .filter((x) => x.hits >= Math.ceil(wanted.length / 2))
    .sort((a, b) => b.hits - a.hits || b.score - a.score)
    .map((x) => x.item);
}

const MIN_SCORE = 0.85;
/** Pytania pasujące do tytułu, nagłówków i treści, od najlepiej dopasowanych. */
export function suggestQuestions(
  list: Question[],
  { title, data, body }: { title: string; data: Data; body: string },
  limit = 4,
) {
  const text = body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\]\([^)]*\)/g, "] ")
    .replace(/<[^>]+>|https?:\S+/g, " ");
  const counts = new Map<string, number>();
  const add = (s: string, value: number) => {
    for (const w of terms(s)) {
      const key = stem(w);
      counts.set(key, (counts.get(key) || 0) + value);
    }
  };
  add(text, 1);
  add((text.match(/^#{2,4} .+$/gm) || []).join(" "), 2);
  add([title, ...(data.tags || []), ...(data.seoKeywords || [])].join(" "), 4);
  add(data.description || data.lede || "", 1);
  if (counts.size < 5) return [];
  const weight = rarity(list);
  const cover = (s: string) => {
    let all = 0,
      hit = 0;
    for (const key of new Set(terms(s).map(stem))) {
      const w = weight(key) ** 2;
      all += w;
      hit += w * Math.min(1, Math.log1p(counts.get(key) || 0) / Math.log(5));
    }
    return all ? hit / all : 0;
  };
  return list
    .map((item) => ({
      item,
      score: cover(item.q) + cover(item.a) + 0.6 * cover(context(item)),
    }))
    .filter((x) => x.score > MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}
