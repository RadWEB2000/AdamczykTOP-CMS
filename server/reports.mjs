import { parse } from "csv-parse/sync";
import { z } from "zod";
import { fail } from "./site.mjs";
import { download } from "./sources.mjs";

const registry = {
  search: [
    "Google Search Console",
    "search.google.com/search-console",
    "Kliknięcia|Wyświetlenia",
    "GOOGLE_TOKEN GSC_SITE",
  ],
  analytics: [
    "Google Analytics 4",
    "analytics.google.com",
    "Sesje|Odsłony|Kluczowe zdarzenia",
    "GOOGLE_TOKEN GA4_PROPERTY",
  ],
  business: [
    "Profil Firmy w Google",
    "business.google.com",
    "Kliknięcia witryny|Połączenia|Trasy",
    "GOOGLE_TOKEN GBP_LOCATION",
  ],
  bing: [
    "Bing Webmaster Tools",
    "www.bing.com/webmasters",
    "Kliknięcia|Wyświetlenia",
    "BING_KEY BING_SITE",
  ],
  keywords: [
    "Google Keyword Planner",
    "ads.google.com",
    "Wyszukiwania",
    "GOOGLE_TOKEN ADS_CUSTOMER ADS_DEVELOPER_TOKEN ADS_VERSION",
  ],
  facebook: [
    "Facebook",
    "business.facebook.com",
    "Odwiedziny|Interakcje",
    "FB_PAGE FB_TOKEN META_VERSION",
  ],
  youtube: [
    "YouTube",
    "studio.youtube.com",
    "Wyświetlenia|Polubienia|Komentarze",
    "GOOGLE_TOKEN",
  ],
  tiktok: [
    "TikTok",
    "www.tiktok.com/tiktokstudio",
    "Obserwujący|Polubienia|Filmy",
    "TIKTOK_TOKEN",
  ],
  linkedin: [
    "LinkedIn",
    "www.linkedin.com",
    "Wyświetlenia|Kliknięcia|Komentarze",
    "LINKEDIN_ORG LINKEDIN_TOKEN LINKEDIN_VERSION",
  ],
  instagram: [
    "Instagram",
    "www.instagram.com",
    "Zasięg",
    "IG_ACCOUNT IG_TOKEN META_VERSION",
  ],
};
const names = {
  Kliknięcia: ["clicks"],
  Wyświetlenia: ["impressions", "views", "odsłony"],
  Sesje: ["sessions"],
  Odsłony: ["screenPageViews", "views", "wyświetlenia"],
  "Kluczowe zdarzenia": ["keyEvents", "conversions", "konwersje"],
  "Kliknięcia witryny": ["websiteClicks", "kliknięcia prowadzące do witryny"],
  Połączenia: ["calls", "callClicks"],
  Trasy: ["businessDirectionRequests", "directions", "wyznaczenia trasy"],
  Wyszukiwania: ["searches", "monthlySearches", "wyszukiwania miesięczne"],
  Odwiedziny: ["page_views_total", "visits"],
  Interakcje: ["engagements", "page_post_engagements"],
  Polubienia: ["likes", "like_count"],
  Komentarze: ["comments", "commentCount"],
  Obserwujący: ["followers", "follower_count"],
  Filmy: ["videos", "video_count"],
  Zasięg: ["reach"],
};
const normalize = (s) => s.toLowerCase().replace(/[\s_-]/g, "");
export function providers(env = process.env) {
  return Object.entries(registry).map(
    ([id, [title, domain, metrics, config]]) => ({
      id,
      title,
      url: "https://" + domain,
      metrics: metrics.split("|"),
      missing: env.NEXUS_GOOGLE_SOCKET && ["search", "analytics"].includes(id)
        ? [] : config.split(" ").filter((k) => !env[k]),
    }),
  );
}
function dateKey(raw) {
  const s = raw
    .trim()
    .replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3")
    .replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, "$3-$2-$1")
    .replace(/^(\d{4}-\d\d)$/, "$1-01");
  return z.iso.date().safeParse(s).success ? s : null;
}
export function csvRows(source, csv) {
  if (typeof csv !== "string" || csv.length > 1500000)
    fail("Wybierz plik CSV do 1,5 MB.");
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const start = lines.findIndex((l) =>
    /^"?(date|data|day|dzień|month|miesiąc)"?[,;\t]/i.test(l.trim()),
  );
  if (start < 0)
    fail("Pierwszą kolumną musi być Data lub Date. Użyj szablonu CSV.");
  let rows;
  try {
    rows = parse(lines.slice(start).join("\n"), {
      delimiter: lines[start].match(/[;,\t]/)[0],
      trim: true,
      skip_empty_lines: true,
      max_record_size: 50000,
    });
  } catch {
    fail("Nie można odczytać CSV. Sprawdź liczbę kolumn i separator.");
  }
  const header = rows.shift().map(normalize);
  const indexes = source.metrics.map((m) =>
    header.findIndex((k) => [m, ...names[m]].map(normalize).includes(k)),
  );
  const kw = header.findIndex((k) =>
    ["fraza", "słowokluczowe", "keyword"].includes(k),
  );
  if (indexes.every((i) => i < 0) || (source.id === "keywords" && kw < 0))
    fail("Brakuje wymaganych kolumn. Porównaj nagłówki z szablonem CSV.");
  return rows.map((r, i) => {
    const values = indexes.map((j) => {
      if (j < 0 || !r[j]) return null;
      const n = Number(r[j].replace(/\s/g, "").replace(",", "."));
      if (!Number.isFinite(n)) fail("Błędna liczba w wierszu " + (i + 2));
      return n;
    });
    return {
      date: dateKey(r[0]),
      keyword: source.id === "keywords" ? r[kw].trim() : "",
      values,
    };
  });
}

export async function report(input, read, save, fetchRows = download, env = process.env) {
  const all = providers(env);
  const source = all.find((p) => p.id === input?.id);
  if (!source) fail("Wybierz źródło.");
  const id = source.id;
  const result = () => ({ providers: all, ...(read(id) || { rows: [] }) });
  if (input.op === "read") return result();
  let rows, gsc;
  if (input.op === "import") rows = csvRows(source, input.csv);
  else if (input.op === "sync") {
    if (source.missing.length) fail("Uzupełnij konfigurację w cms/.env.");
    const { from, to } = input;
    if (
      !z.iso.date().safeParse(from).success ||
      !z.iso.date().safeParse(to).success ||
      from > to ||
      Date.parse(to) - Date.parse(from) > (id === "search" ? 490 : 366) * 86400000
    )
      fail(id === "search" ? "Wybierz okres do 16 miesięcy." : "Wybierz okres do roku.");
    const fetched = await fetchRows(id, input, env);
    if (id === "search" && fetched?.gsc) ({rows,gsc} = fetched);
    else rows = fetched;
  } else fail("Nieznana operacja");
  if (!rows.length) fail("Brak wyników w raporcie. Zachowano poprzednie dane.");
  const key = (r) => r.date + "|" + (r.keyword || "");
  const seen = new Set();
  const previous = read(id);
  if (input.op === "import" && id === "search") gsc = previous?.gsc;
  const combined = new Map((previous?.rows || []).map((r) => [key(r), r]));
  for (const r of rows) {
    if (
      !r.date ||
      !dateKey(r.date) ||
      r.values.length !== source.metrics.length ||
      !r.values.some(Number.isFinite) ||
      !r.values.every((n) => n === null || (Number.isFinite(n) && n >= 0)) ||
      (id === "keywords" && (!r.keyword || r.keyword.length > 200))
    )
      fail(
        "Niepoprawna data, fraza lub wartość metryki. Sprawdź format raportu.",
      );
    if (seen.has(key(r)))
      fail("Powtórzona data lub fraza. Użyj jednego wiersza na dzień i frazę.");
    seen.add(key(r));
    const old = combined.get(key(r));
    combined.set(key(r), {
      ...r,
      values: r.values.map((n, i) => n ?? old?.values[i] ?? null),
    });
  }
  if (combined.size > 50000)
    fail("Przekroczono limit 50 000 rekordów dla źródła.");
  save(id, {
    ...(gsc && {gsc}),
    rows: [...combined.values()].sort((a, b) => a.date.localeCompare(b.date)),
    updated: Date.now(),
    method: input.op === "sync" ? "API" : "CSV",
  });
  return { ...result(), count: rows.length };
}
