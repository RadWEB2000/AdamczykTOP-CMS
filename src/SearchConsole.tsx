import { useState, useEffect } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Download,
  Filter,
  ScanSearch,
  Search,
  X,
} from "lucide-react";
import { request } from "./model";
import { Paginate } from "./parts";
import "./searchConsole.css";

const measures = ["clicks", "impressions", "ctr", "position"] as const;
type Metric = (typeof measures)[number];
type Row = {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number | null;
  position: number | null;
};
type MapInfo = {
  path: string;
  lastSubmitted?: string;
  lastDownloaded?: string;
  type?: string;
  isPending: boolean;
  isSitemapsIndex: boolean;
  errors: string;
  warnings: string;
  contents?: { type: string; submitted?: string }[];
  children?: MapInfo[];
  issue?: string;
};
export type SearchData = {
  from: string;
  to: string;
  updated: number;
  property: string;
  permission?: string;
  incomplete?: string;
  total: Row | null;
  tables: Record<string, Row[]>;
  issues: Record<string, string>;
  maps?: MapInfo[];
};
type Clause = { dimension: string; operator: string; expression: string };
type Inspection = {
  inspectionResultLink?: string;
  indexStatusResult?: Record<string, string | string[]>;
  richResultsResult?: {
    verdict?: string;
    detectedItems?: {
      richResultType: string;
      items: {
        name?: string;
        issues?: { severity: string; issueMessage: string }[];
      }[];
    }[];
  };
  ampResult?: { verdict?: string; issues?: { issueMessage: string }[] };
};
const labels: Record<Metric, string> = {
  clicks: "Kliknięcia",
  impressions: "Wyświetlenia",
  ctr: "Średni CTR",
  position: "Średnia pozycja",
};
const colors: Record<Metric, string> = {
  clicks: "#4253ed",
  impressions: "#8952d9",
  ctr: "#008d79",
  position: "#d67312",
};
const kinds: Record<string, string> = {
  web: "Wyszukiwarka",
  image: "Grafika",
  video: "Wideo",
  news: "Wiadomości",
  discover: "Discover",
  googleNews: "Google News",
  webMultimodal: "Multimodalne",
};
const dimensions: Record<string, string> = {
  query: "Zapytania",
  page: "Strony",
  country: "Kraje",
  device: "Urządzenia",
  searchAppearance: "Wygląd w wyszukiwarce",
  date: "Daty",
  hour: "Godziny",
};
const operators: Record<string, string> = {
  equals: "Równa się",
  notEquals: "Nie równa się",
  contains: "Zawiera",
  notContains: "Nie zawiera",
  includingRegex: "Pasuje do regex",
  excludingRegex: "Wyklucz regex",
};
const number = (n: number, digits = 0) =>
  n.toLocaleString("pl-PL", { maximumFractionDigits: digits });
function fmt(m: Metric, n: number | null | undefined) {
  return n == null
    ? "—"
    : m === "ctr"
      ? number(n * 100, 2) + "%"
      : number(n, m === "position" ? 2 : 0);
}
const short = (s: string) =>
  s.length > 10
    ? s.slice(5, 16).replace("T", " ")
    : s.slice(8, 10) + "." + s.slice(5, 7);
const stamp = (d?: string) =>
  d
    ? new Date(d).toLocaleString("pl-PL", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
const countries: Record<string, string> = {
  pol: "Polska",
  deu: "Niemcy",
  gbr: "Wielka Brytania",
  usa: "Stany Zjednoczone",
  esp: "Hiszpania",
  fra: "Francja",
  ukr: "Ukraina",
  nld: "Holandia",
  ita: "Włochy",
  swe: "Szwecja",
  cze: "Czechy",
  irl: "Irlandia",
  bel: "Belgia",
  aut: "Austria",
  nor: "Norwegia",
  che: "Szwajcaria",
  can: "Kanada",
  dnk: "Dania",
  ind: "Indie",
  rou: "Rumunia",
  aus: "Australia",
  svk: "Słowacja",
  prt: "Portugalia",
  hun: "Węgry",
  ltu: "Litwa",
  bra: "Brazylia",
  fin: "Finlandia",
  jpn: "Japonia",
  chn: "Chiny",
  xxx: "Nieznany",
};
const devices: Record<string, string> = {
  DESKTOP: "Komputer",
  MOBILE: "Telefon",
  TABLET: "Tablet",
};
const showKey = (d: string, k: string) =>
  d === "device"
    ? devices[k] || k
    : d === "country"
      ? countries[k.toLowerCase()] || k.toUpperCase()
      : d === "hour"
        ? k.replace("T", " ").slice(0, 16)
        : k;
function exportCsv(dim: string, rows: Row[]) {
  const csv = [
    [dimensions[dim], ...measures.map((m) => labels[m])],
    ...rows.map((r) => [
      r.key,
      ...measures.map((m) => fmt(m, r[m]).replace(/\s/g, "")),
    ]),
  ]
    .map((row) =>
      row
        .map(
          (cell) =>
            '"' +
            (/^[=+@\-\t\r]/.test(cell) ? "'" : "") +
            cell.replaceAll('"', '""') +
            '"',
        )
        .join(";"),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "gsc-" + dim + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Trend({ rows, selected }: { rows: Row[]; selected: Metric[] }) {
  const [hover, point] = useState<number>();
  const series = selected.map((metric) => {
    const values = rows
      .map((r) => r[metric])
      .filter((n): n is number => n != null);
    const max = Math.max(1e-8, ...values);
    const y = (n: number) =>
      metric === "position"
        ? 10 + (180 * (n - 1)) / Math.max(1, max - 1)
        : 190 - (180 * n) / max;
    return { metric, max, y };
  });
  const x = (i: number) =>
    rows.length === 1 ? 500 : (i * 1000) / (rows.length - 1);
  const current = hover != null ? rows[hover] : undefined;
  if (!rows.length)
    return (
      <p className="empty">
        Google nie zwrócił danych dla tego okresu i filtrów.
      </p>
    );
  return (
    <section className="panel pad gsc-trend">
      <div className="between wrap">
        <h2>Skuteczność</h2>
        <div className="tools">
          {series.map(({ metric, max }) => (
            <small key={metric}>
              <i style={{ background: colors[metric] }} />
              {labels[metric]} · {metric === "position" ? "1" : "0"} –{" "}
              {fmt(metric, max < 1e-7 ? 0 : max)}
            </small>
          ))}
        </div>
      </div>
      <div
        className="gsc-plot"
        tabIndex={0}
        role="group"
        aria-label="Wykres skuteczności. Użyj strzałek w lewo i w prawo."
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          point(
            Math.max(
              0,
              Math.min(
                rows.length - 1,
                Math.round(
                  ((e.clientX - box.left) / box.width) * (rows.length - 1),
                ),
              ),
            ),
          );
        }}
        onPointerLeave={() => point(undefined)}
        onBlur={() => point(undefined)}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            point(
              Math.min(
                rows.length - 1,
                Math.max(0, (hover ?? -1) + (e.key === "ArrowLeft" ? -1 : 1)),
              ),
            );
          }
        }}
      >
        <svg
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {[10, 55, 100, 145, 190].map((n) => (
            <line key={n} x1={0} x2={1000} y1={n} y2={n} stroke="var(--line)" />
          ))}
          {series.map(({ metric, y }) => (
            <path
              key={metric}
              fill="none"
              stroke={colors[metric]}
              strokeWidth={2.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              d={rows
                .map((r, i) =>
                  r[metric] == null
                    ? ""
                    : (i && rows[i - 1][metric] != null ? "L" : "M") +
                      x(i) +
                      " " +
                      y(r[metric]),
                )
                .join(" ")}
            />
          ))}
          {current && (
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1={0}
              y2={200}
              stroke="var(--muted)"
              strokeDasharray="4 4"
            />
          )}
        </svg>
        {series.map(({ metric, y }) =>
          rows.map(
            (r, i) =>
              r[metric] != null &&
              (hover === i ||
                rows.length <= 32 ||
                (rows[i - 1]?.[metric] == null &&
                  rows[i + 1]?.[metric] == null)) && (
                <span
                  key={metric + i}
                  style={{
                    left: x(i) / 10 + "%",
                    top: y(r[metric]) / 2 + "%",
                    background: colors[metric],
                  }}
                />
              ),
          ),
        )}
        {current && (
          <div
            className="gsc-tip panel"
            role="status"
            style={
              x(hover!) > 500
                ? { right: (1000 - x(hover!)) / 10 + "%" }
                : { left: x(hover!) / 10 + "%" }
            }
          >
            <b>{current.key}</b>
            {measures.map((m) => (
              <div key={m} className="between">
                <span>{labels[m]}</span>
                <b>{fmt(m, current[m])}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="between">
        {rows
          .filter(
            (_, i) =>
              i === rows.length - 1 ||
              (i % Math.ceil(rows.length / 5) === 0 &&
                rows.length - i > rows.length / 8),
          )
          .map((r) => (
            <small key={r.key}>{short(r.key)}</small>
          ))}
      </div>
    </section>
  );
}
function Breakdown({
  data,
  previous,
  visible,
  drill,
  inspect,
}: {
  data: SearchData;
  previous?: SearchData;
  visible: Metric[];
  drill: (d: string, k: string) => void;
  inspect: (url: string) => void;
}) {
  const tabs = Object.keys(dimensions).filter(
    (d) => data.tables[d] || data.issues[d],
  );
  const [tab, choose] = useState("query"),
    [term, search] = useState(""),
    [sort, order] = useState<Metric | "key">("clicks"),
    [desc, reverse] = useState(true);
  const dim = tabs.includes(tab) ? tab : tabs[0];
  const rows = (data.tables[dim] || []).filter((r) =>
    [r.key, showKey(dim, r.key)].some((k) =>
      k.toLowerCase().includes(term.trim().toLowerCase()),
    ),
  );
  rows.sort((a, b) => {
    const l = a[sort],
      r = b[sort];
    if (l == null || r == null) return Number(l == null) - Number(r == null);
    const diff =
      typeof l === "number"
        ? l - Number(r)
        : showKey(dim, l).localeCompare(showKey(dim, String(r)), "pl");
    return (desc ? -1 : 1) * diff || b.impressions - a.impressions;
  });
  const canFilter = !["date", "hour"].includes(dim);
  const prior = new Map((previous?.tables[dim] || []).map((r) => [r.key, r]));
  return (
    <section className="panel pad gsc-data">
      <div className="gsc-tabs">
        {tabs.map((d) => (
          <button
            key={d}
            aria-pressed={dim === d}
            onClick={() => {
              choose(d);
              search("");
              order(["date", "hour"].includes(d) ? "key" : "clicks");
              reverse(true);
            }}
          >
            {dimensions[d]} <small>{number(data.tables[d]?.length || 0)}</small>
          </button>
        ))}
      </div>
      <div className="between wrap">
        <label className="gsc-find">
          <Search size={16} />
          <input
            aria-label="Szukaj w tabeli"
            placeholder="Szukaj w tabeli…"
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          className="btn"
          disabled={!rows.length}
          onClick={() => exportCsv(dim, rows)}
        >
          <Download />
          Eksport CSV
        </button>
      </div>
      {data.issues[dim] && <p role="alert">{data.issues[dim]}</p>}
      <div className="reportTable">
        <Paginate key={dim + term + sort + desc} items={rows} size={15}>
          {(part) => (
            <table>
              <thead>
                <tr>
                  {(["key", ...visible] as const).map((m) => (
                    <th
                      key={m}
                      aria-sort={
                        sort === m
                          ? desc
                            ? "descending"
                            : "ascending"
                          : "none"
                      }
                    >
                      <button
                        onClick={() => {
                          reverse(
                            m === sort
                              ? !desc
                              : m !== "key" && m !== "position",
                          );
                          order(m);
                        }}
                      >
                        {m === "key"
                          ? dimensions[dim]
                          : m === "ctr"
                            ? "CTR"
                            : m === "position"
                              ? "Pozycja"
                              : labels[m]}
                        {sort === m &&
                          (desc ? (
                            <ArrowDown size={14} />
                          ) : (
                            <ArrowUp size={14} />
                          ))}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {part.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <div className="row">
                        {canFilter ? (
                          <button
                            className="gsc-drill"
                            title={"Filtruj · " + r.key}
                            onClick={() => drill(dim, r.key)}
                          >
                            {showKey(dim, r.key)}
                          </button>
                        ) : (
                          showKey(dim, r.key)
                        )}
                        {dim === "page" && (
                          <button
                            title="Sprawdź indeksowanie"
                            aria-label={"Sprawdź indeksowanie " + r.key}
                            onClick={() => inspect(r.key)}
                          >
                            <ScanSearch size={17} />
                          </button>
                        )}
                      </div>
                    </td>
                    {visible.map((m) => (
                      <td key={m}>
                        {fmt(m, r[m])}
                        {previous && canFilter && (
                          <small
                            className="gsc-difference"
                            title={
                              "Poprzednio · " + fmt(m, prior.get(r.key)?.[m])
                            }
                          >
                            {delta(m, r[m], prior.get(r.key)?.[m])}
                          </small>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Paginate>
      </div>
      <small>
        {dim === "query"
          ? "Google ukrywa część zapytań ze względu na prywatność. Suma wierszy może być niższa od wartości na wykresie."
          : dim === "hour"
            ? "Godziny w strefie czasu pacyficznego Google."
            : canFilter
              ? "Wybierz wiersz, aby przefiltrować cały raport."
              : "Daty według czasu pacyficznego Google."}
      </small>
    </section>
  );
}

function Sitemaps({ data }: { data: SearchData }) {
  const maps = [...(data.maps || [])].sort(
    (a, b) =>
      Number(b.errors) - Number(a.errors) || a.path.localeCompare(b.path),
  );
  const problems = maps.filter((m) => Number(m.errors) > 0).length;
  function item(m: MapInfo, child = false) {
    return (
      <details key={m.path} className="gsc-map" open={Number(m.errors) > 0}>
        <summary>
          <span>
            {m.path.replace(/^https?:\/\/[^/]+/, "/").replace(/^\/\//, "/") ||
              "/"}
            {m.isSitemapsIndex ? " · Indeks" : ""}
          </span>
          <strong className={Number(m.errors) ? "gsc-bad" : ""}>
            {Number(m.errors)
              ? "Błędy · " + m.errors
              : m.isPending
                ? "Oczekuje"
                : Number(m.warnings)
                  ? "Ostrzeżenia · " + m.warnings
                  : "Bez błędów"}
          </strong>
          <ChevronDown size={16} />
        </summary>
        <a className="textlink" href={m.path} target="_blank" rel="noreferrer">
          {m.path} <ArrowUpRight size={14} />
        </a>
        <dl>
          <dt>Przesłano</dt>
          <dd>{stamp(m.lastSubmitted)}</dd>
          <dt>Ostatni odczyt</dt>
          <dd>{stamp(m.lastDownloaded)}</dd>
          <dt>Typ</dt>
          <dd>{m.isSitemapsIndex ? "Indeks map" : m.type || "—"}</dd>
          <dt>Błędy / ostrzeżenia</dt>
          <dd>
            {m.errors || 0} / {m.warnings || 0}
          </dd>
          {m.contents?.map((c) => (
            <div key={c.type}>
              <dt>Przesłane adresy · {c.type}</dt>
              <dd>{c.submitted ?? "—"}</dd>
            </div>
          ))}
        </dl>
        {m.issue && <small>{m.issue}</small>}
        {!child && m.children?.map((c) => item(c, true))}
      </details>
    );
  }
  return (
    <section className="panel pad">
      <h2>Mapy witryny</h2>
      <p>
        Zgłoszone mapy i indeksy · {maps.length} &nbsp; Z błędami · {problems}
      </p>
      {data.issues.maps && <p role="alert">{data.issues.maps}</p>}
      {maps.map((m) => item(m))}
    </section>
  );
}

const inspectionFields: Record<string, string> = {
  coverageState: "Stan indeksowania",
  verdict: "Wynik",
  robotsTxtState: "Dostęp według robots.txt",
  indexingState: "Zezwolenie na indeksowanie",
  pageFetchState: "Pobieranie strony",
  lastCrawlTime: "Ostatnie skanowanie",
  crawledAs: "Googlebot",
  googleCanonical: "Adres kanoniczny Google",
  userCanonical: "Zadeklarowany adres kanoniczny",
  sitemap: "Mapy witryny",
  referringUrls: "Strony odsyłające",
};
const states: Record<string, string> = {
  PASS: "Prawidłowo",
  FAIL: "Błąd",
  NEUTRAL: "Wykluczono",
  PARTIAL: "Częściowo",
  ALLOWED: "Dozwolone",
  INDEXING_ALLOWED: "Dozwolone",
  SUCCESSFUL: "Pobrano",
  MOBILE: "Smartfon",
  DESKTOP: "Komputer",
};
function Inspect({ token, initial }: { token: string; initial: string }) {
  const [url, setUrl] = useState(initial),
    [result, set] = useState<Inspection>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  return (
    <section className="panel pad gsc-inspect">
      <h2>Sprawdzenie adresu URL</h2>
      <small>
        Stan ostatniej wersji znanej Google. Inspekcja nie uruchamia ponownego
        indeksowania.
      </small>
      <form
        className="tools"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          fail("");
          set(undefined);
          try {
            set(
              await request("reports", token, {
                op: "gsc",
                id: "search",
                detail: { view: "inspect", url },
              }),
            );
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <input
          aria-label="Adres do sprawdzenia"
          type="url"
          required
          maxLength={2048}
          disabled={busy}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            set(undefined);
          }}
        />
        <button className="btn primary" disabled={busy}>
          <ScanSearch />
          {busy ? "Sprawdzam…" : "Sprawdź URL"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <h2>
            {result.indexStatusResult?.coverageState || "Wynik inspekcji"}
          </h2>
          <dl>
            {Object.entries(inspectionFields).map(([field, name]) => {
              const value = result.indexStatusResult?.[field];
              if (!value || field === "coverageState") return null;
              return (
                <div key={field}>
                  <dt>{name}</dt>
                  <dd>
                    {Array.isArray(value)
                      ? value.map((v, i) => <div key={i}>{v}</div>)
                      : field === "lastCrawlTime"
                        ? stamp(value)
                        : states[value] || value}
                  </dd>
                </div>
              );
            })}
          </dl>
          {result.richResultsResult?.detectedItems?.map((g) => (
            <div key={g.richResultType}>
              <b>
                {g.richResultType} · {g.items.length}
              </b>
              {g.items.map((item, i) => (
                <div key={i}>
                  {item.name}
                  {item.issues?.map((e, j) => (
                    <p key={j}>
                      {e.severity} · {e.issueMessage}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          ))}
          {result.inspectionResultLink && (
            <a
              href={result.inspectionResultLink}
              className="textlink"
              target="_blank"
              rel="noreferrer"
            >
              Otwórz inspekcję w GSC <ArrowUpRight size={14} />
            </a>
          )}
          <details className="setup">
            <summary>Pełna odpowiedź Google</summary>
            <pre>{JSON.stringify(result, null, 2)}</pre>
          </details>
        </>
      )}
    </section>
  );
}
function Filters({
  options,
  add,
}: {
  options: string[];
  add: (f: Clause) => void;
}) {
  const [dimension, choose] = useState(options[0]);
  return (
    <form
      className="tools gsc-filter"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        add({
          dimension,
          operator: String(data.get("operator")),
          expression: String(data.get("expression")).trim(),
        });
      }}
    >
      <select
        aria-label="Wymiar"
        value={dimension}
        onChange={(e) => choose(e.target.value)}
      >
        {options.map((d) => (
          <option key={d} value={d}>
            {dimensions[d]}
          </option>
        ))}
      </select>
      <select key={dimension} name="operator" aria-label="Operator">
        {Object.entries(operators)
          .filter(
            ([k]) =>
              ["page", "query"].includes(dimension) ||
              k === "equals" ||
              k === "notEquals",
          )
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
      </select>
      {dimension === "device" ? (
        <select aria-label="Urządzenie" name="expression">
          {Object.entries(devices).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      ) : (
        <input
          key={dimension}
          aria-label="Wartość filtra"
          name="expression"
          placeholder={
            dimension === "country" ? "Kod kraju, np. pol" : "Wartość…"
          }
          maxLength={4096}
          required
          pattern={".*\\S.*"}
        />
      )}
      <button className="btn primary">Zastosuj</button>
    </form>
  );
}
const links = [
  ["index", "Indeksowanie stron"],
  ["links", "Linki"],
  ["core-web-vitals", "Podstawowe wskaźniki internetowe"],
  ["manual-actions", "Ręczne działania"],
  ["security-issues", "Bezpieczeństwo"],
];
function delta(m: Metric, current?: number | null, previous?: number | null) {
  if (current == null || previous == null) return "—";
  const diff = current - previous;
  return (
    (diff > 0 ? "+" : "") +
    (m === "ctr" ? number(diff * 100, 2) + " p.p." : fmt(m, diff))
  );
}

export function SearchConsole({
  snapshot,
  token,
  from,
  to,
}: {
  snapshot: SearchData;
  token: string;
  from: string;
  to: string;
}) {
  const [view, change] = useState("results"),
    [type, setType] = useState("web"),
    [ai, setAi] = useState(false);
  const [selected, toggle] = useState<Metric[]>(["clicks", "impressions"]);
  const [filters, setFilters] = useState<Clause[]>([]),
    [adding, open] = useState(false);
  const [comparison, compare] = useState(false),
    [hourly, hours] = useState(false);
  const [previous, setPrevious] = useState<SearchData>(),
    [data, set] = useState<SearchData>(snapshot),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [url, setUrl] = useState("https://adamczyk.top/");
  const interval = Date.parse(to) - Date.parse(from) + 86400000;
  const valid = interval > 0 && interval <= 491 * 86400000;
  const byHour = hourly && interval <= 7 * 86400000;
  const showPosition = !ai && !["googleNews", "discover"].includes(type);
  const visible = measures.filter((m) => m !== "position" || showPosition);
  const active = selected.filter((m) => visible.includes(m));
  const options = [
    "query",
    "page",
    "country",
    "device",
    "searchAppearance",
  ].filter(
    (d) =>
      !(ai && ["searchAppearance", "query"].includes(d)) &&
      !(
        d === "query" &&
        ["discover", "googleNews", "webMultimodal"].includes(type)
      ),
  );
  const current =
    snapshot.from === from &&
    snapshot.to === to &&
    type === "web" &&
    !ai &&
    !byHour &&
    !filters.length;
  useEffect(() => {
    if (view !== "results" || !valid) return;
    let live = true;
    wait(true);
    fail("");
    setPrevious(undefined);
    const get = (start: string, end: string): Promise<SearchData> =>
      request("reports", token, {
        id: "search",
        op: "gsc",
        detail: {
          view: "performance",
          type,
          filters,
          ai,
          hourly: byHour,
          from: start,
          to: end,
        },
      });
    const timer = setTimeout(
      async () => {
        try {
          const result = current ? snapshot : await get(from, to);
          if (!live) return;
          set(result);
          if (comparison) {
            const prev = await get(
              new Date(Date.parse(from) - interval).toISOString().slice(0, 10),
              new Date(Date.parse(from) - 86400000).toISOString().slice(0, 10),
            );
            if (live) setPrevious(prev);
          }
        } catch (e) {
          if (live) fail((e as Error).message);
        } finally {
          if (live) wait(false);
        }
      },
      current ? 0 : 300,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [
    snapshot.updated,
    view,
    from,
    to,
    type,
    ai,
    byHour,
    filters,
    comparison,
    token,
    valid,
  ]);
  function addFilter(clause: Clause) {
    setFilters([
      ...filters.filter((f) => f.dimension !== clause.dimension),
      clause,
    ]);
    open(false);
  }
  const maps = snapshot.maps || [];
  const bad = maps.filter((m) => Number(m.errors) > 0).length;
  const resource = "?resource_id=" + encodeURIComponent(snapshot.property);
  const gsc = "https://search.google.com/search-console/";
  return (
    <div className="gsc reportBody">
      <section className="panel gsc-head">
        <div className="gsc-tabs">
          <button
            aria-pressed={view === "results"}
            onClick={() => change("results")}
          >
            Wyniki wyszukiwania
          </button>
          <button aria-pressed={view === "maps"} onClick={() => change("maps")}>
            Mapy witryny <small>{maps.length}</small>
            {bad > 0 && (
              <b className="gsc-bad">
                {bad === 1 ? "1 błąd" : "Z błędami · " + bad}
              </b>
            )}
          </button>
          <button
            aria-pressed={view === "inspect"}
            onClick={() => change("inspect")}
          >
            Inspekcja URL
          </button>
        </div>
        <small title={snapshot.permission}>
          {snapshot.property}{" "}
          {snapshot.permission === "siteOwner"
            ? " · Właściciel"
            : snapshot.permission === "siteFullUser"
              ? " · Pełny dostęp"
              : ""}
        </small>
      </section>
      {view === "maps" ? (
        <Sitemaps data={snapshot} />
      ) : view === "inspect" ? (
        <Inspect token={token} initial={url} />
      ) : (
        <>
          <div className="tools gsc-controls">
            <select
              value={type}
              aria-label="Typ wyszukiwania"
              onChange={(e) => {
                setType(e.target.value);
                setAi(false);
                setFilters([]);
                open(false);
              }}
            >
              {Object.entries(kinds).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {["web", "webMultimodal", "discover"].includes(type) && (
              <button
                className="btn"
                aria-pressed={ai}
                onClick={() => {
                  setAi(!ai);
                  setFilters([]);
                  open(false);
                }}
              >
                Tylko funkcje AI
              </button>
            )}
            <button
              className="btn"
              aria-pressed={adding}
              onClick={() => open(!adding)}
            >
              <Filter />
              Filtr
            </button>
            {interval <= 7 * 86400000 && (
              <button
                className="btn"
                aria-pressed={byHour}
                onClick={() => hours(!byHour)}
              >
                Godziny
              </button>
            )}
            <button
              className="btn"
              aria-pressed={comparison}
              onClick={() => compare(!comparison)}
            >
              Porównaj z poprzednim okresem
            </button>
            {filters.map((f) => (
              <button
                key={f.dimension}
                className="btn gsc-chip"
                onClick={() => setFilters(filters.filter((v) => v !== f))}
              >
                {dimensions[f.dimension]} · {operators[f.operator]} ·{" "}
                {showKey(f.dimension, f.expression)} <X />
              </button>
            ))}
          </div>
          {adding && <Filters options={options} add={addFilter} />}
          {!valid ? (
            <p role="alert">Wybierz prawidłowy okres do 16 miesięcy.</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : busy ? (
            <div className="panel pad" role="status">
              Pobieram dane z Search Console…
            </div>
          ) : (
            <>
              {previous && (
                <small>
                  Porównanie z okresem {previous.from} – {previous.to}
                </small>
              )}
              <div className="metrics">
                {visible.map((m) => {
                  const on =
                    active.includes(m) || (!active.length && m === "clicks");
                  return (
                    <button
                      key={m}
                      className="panel"
                      aria-pressed={on}
                      style={
                        on
                          ? {
                              borderColor: colors[m],
                              boxShadow: "inset 0 2px 0 " + colors[m],
                            }
                          : undefined
                      }
                      onClick={() =>
                        toggle(
                          on
                            ? active.length > 1
                              ? active.filter((v) => v !== m)
                              : [m]
                            : [
                                ...(active.length
                                  ? active
                                  : ["clicks" as const]),
                                m,
                              ],
                        )
                      }
                    >
                      <small>
                        <span
                          className="gsc-box"
                          style={{ background: on ? colors[m] : undefined }}
                        >
                          {on && <Check size={12} />}
                        </span>
                        {labels[m]}
                      </small>
                      <strong>{fmt(m, data.total?.[m])}</strong>
                      {previous && (
                        <small>
                          {fmt(m, previous.total?.[m])} ·{" "}
                          {delta(m, data.total?.[m], previous.total?.[m])}
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>
              {data.incomplete && (
                <small>
                  Dane od {showKey("hour", data.incomplete)} są wstępne i mogą
                  się zmienić.
                </small>
              )}
              <Trend
                rows={data.tables[byHour ? "hour" : "date"] || []}
                selected={active.length ? active : ["clicks"]}
              />
              <Breakdown
                data={data}
                previous={previous}
                visible={visible}
                drill={(dimension, expression) =>
                  addFilter({ dimension, expression, operator: "equals" })
                }
                inspect={(value) => {
                  setUrl(value);
                  change("inspect");
                }}
              />
            </>
          )}
        </>
      )}
      <section className="panel pad">
        <h2>Więcej w Google Search Console</h2>
        <div className="tools">
          {links.map(([path, label]) => (
            <a
              key={path}
              className="textlink"
              target="_blank"
              rel="noreferrer"
              href={gsc + path + resource}
            >
              {label} <ArrowUpRight size={14} />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
