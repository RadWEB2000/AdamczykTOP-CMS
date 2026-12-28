import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Download,
  RefreshCw,
  Upload,
  ChartNoAxesCombined,
} from "lucide-react";
import { request, today } from "./model";
import { Paginate } from "./parts";
import { SearchConsole, type SearchData } from "./SearchConsole";
type Source = {
  id: string;
  title: string;
  url: string;
  metrics: string[];
  missing: string[];
};
type RecordRow = { date: string; keyword?: string; values: (number | null)[] };
type Report = {
  gsc?: SearchData;
  providers: Source[];
  rows: RecordRow[];
  updated?: number;
  method?: string;
  count?: number;
  sync?: { automatic: boolean; syncing: boolean; next?: number; error?: string };
};
const services: Record<string, string> = {
  "searchconsole.googleapis.com": "Google Search Console API",
  "analyticsadmin.googleapis.com": "Google Analytics Admin API",
  "analyticsdata.googleapis.com": "Google Analytics Data API",
};
function ReportError({ message }: { message: string }) {
  const service = message.split(" ")[1];
  if (!message.startsWith("SERVICE_DISABLED ") || !Object.hasOwn(services, service))
    return <p role="alert">{message}</p>;
  return (
    <p role="alert">
      Google zgłasza, że {services[service]} jest wyłączone.{" "}
      <a className="textlink" target="_blank" rel="noreferrer"
        href={"https://console.cloud.google.com/apis/library/" + service + "?project=13168649597"}>
        Włącz API w Google Cloud <ArrowUpRight size={14} />
      </a>
    </p>
  );
}
const number = (n: number | null) =>
  n == null ? "—" : n.toLocaleString("pl-PL", { maximumFractionDigits: 2 });
const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86400000).toLocaleDateString("sv-SE");
export function Reports({ token }: { token: string }) {
  const [id, choose] = useState("search"),
    [data, set] = useState<Report>(),
    [busy, wait] = useState(true),
    [error, err] = useState(""),
    [from, start] = useState(daysAgo(27)),
    [to, end] = useState(today()),
    [metric, select] = useState(0),
    [keywords, terms] = useState(""),
    [filter, search] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [daily, showDaily] = useState(false);
  async function load(op = "read", csv?: string) {
    wait(true);
    err("");
    try {
      const next: Report = await request("reports", token, {
        id,
        op,
        csv,
        from,
        to,
        keywords,
      });
      set(next);
      if (op !== "read") showDaily(op === "import");
      if (op === "import" || (op === "read" && !next.sync?.automatic && next.rows.length)) {
        start(next.rows[0].date);
        end(next.rows.at(-1)!.date);
      }
    } catch (e) {
      err((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
  }, [id]);
  useEffect(() => {
    if (!data?.sync?.automatic || busy) return;
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const next: Report = await request("reports", token, { id, op: "read" });
        if (active) {
          set(next);
          if (next.updated && next.updated !== data.updated) err("");
        }
      } catch { /* Leave the last successful view in place. */ }
    };
    const timer = setInterval(refresh, data.sync.syncing ? 3000 : 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [id, busy, data, token]);
  const source = data?.providers.find((x) => x.id === id);
  if (!source || !data) return <div>{error || "Wczytuję raporty…"}</div>;
  const kw = id === "keywords",
    snapshot = id === "tiktok",
    reach = id === "instagram";
  const rows = data.rows.filter(
    (r) =>
      r.date >= from &&
      r.date <= to &&
      (!kw || !filter || filter === r.keyword),
  );
  const keys = Array.from(new Set(data.rows.map((r) => r.keyword)));
  const byDate = new Map<string, number>();
  const stats = source.metrics.map((_, i) => {
    let total = 0,
      count = 0;
    for (const r of rows) {
      const n = r.values[i];
      if (n == null) continue;
      total = snapshot ? n : total + n;
      count++;
      if (i === metric) byDate.set(r.date, (byDate.get(r.date) || 0) + n);
    }
    return count ? (reach ? total / count : total) : null;
  });
  const points = [...byDate],
    max = Math.max(1, ...byDate.values());
  const headers = ["Data", ...(kw ? ["Fraza"] : []), ...source.metrics].join(
    ";",
  );
  return (
    <>
      <div className="between wrap">
        <div>
          <h1>Analityka</h1>
          <p>Raporty witryny i profili społecznościowych</p>
        </div>
        <div className="tools">
          <label>
            Od{" "}
            <input
              type="date"
              value={from}
              onChange={(e) => start(e.target.value)}
            />
          </label>
          <label>
            Do{" "}
            <input
              type="date"
              value={to}
              onChange={(e) => end(e.target.value)}
            />
          </label>
          {id === "search" && data.gsc ? (
            <select aria-label="Zakres raportu" value={to === today() ? String(1+(Date.parse(to)-Date.parse(from))/86400000) : ""}
              onChange={e => { if (e.target.value) {start(daysAgo(Number(e.target.value)-1)); end(today());} }}>
              <option value="">Własny okres</option>
              {[1,7,28,90,180,365,486].map(n=><option key={n} value={n}>{n===1?"Dzisiaj":n+" dni"}</option>)}
            </select>
          ) : <button
            className="btn"
            onClick={() => {
              start(daysAgo(27));
              end(today());
            }}
          >
            28 dni
          </button>}
        </div>
      </div>
      <div className={data.gsc ? "reportGrid has-gsc" : "reportGrid"}>
        <div className="panel sourceList">
          {data.providers.map((s, i) => (
            <div key={s.id}>
              {i === 0 ? (
                <small>Wyszukiwanie i ruch</small>
              ) : i === 5 ? (
                <small>Social media</small>
              ) : null}
              <button
                disabled={busy}
                aria-pressed={s.id === id}
                onClick={() => {
                  if (s.id === id) return;
                  choose(s.id);
                  showDaily(false);
                  set({
                    ...data,
                    rows: [],
                    updated: undefined,
                    gsc: undefined,
                    count: undefined,
                    sync: undefined,
                  });
                  select(0);
                  search("");
                  start(daysAgo(s.id === "keywords" ? 365 : 27));
                  end(today());
                }}
              >
                {s.title}
                <span
                  aria-label={
                    s.missing.length
                      ? "Brak konfiguracji API"
                      : "API skonfigurowane"
                  }
                  className={s.missing.length ? "" : "ready"}
                />
              </button>
            </div>
          ))}
        </div>
        <div className="reportBody">
          <section className="panel pad reportBody">
            <div className="between wrap">
              <div>
                <h2>
                  <a href={data.gsc ? source.url + "?resource_id=" + encodeURIComponent(data.gsc.property) : source.url} target="_blank" rel="noreferrer">
                    {source.title} <ArrowUpRight size={16} />
                  </a>
                </h2>
                <small>
                  {data.updated
                    ? data.method +
                      " · " +
                      new Date(data.updated).toLocaleString("pl-PL")
                    : "Brak pobranych raportów"}
                </small>
              </div>
              <div className="tools">
                {data.gsc && <button className="btn" onClick={()=>showDaily(!daily)}>
                  {daily ? "Raport GSC" : "Archiwum dzienne"}
                </button>}
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".csv,.tsv,.txt"
                  aria-label="Plik CSV"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    if (f.size > 1500000) return err("Limit pliku to 1,5 MB.");
                    await load("import", await f.text());
                  }}
                />
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  <Upload />
                  Importuj CSV
                </button>
                <button
                  className="btn primary"
                  disabled={busy || data.sync?.syncing || !!source.missing.length || to < from}
                  onClick={() => load("sync")}
                >
                  <RefreshCw />
                  Pobierz z API
                </button>
              </div>
            </div>
            {kw && (
              <>
                <label>
                  Frazy do sprawdzenia
                  <input
                    value={keywords}
                    onChange={(e) => terms(e.target.value)}
                    placeholder="audyt seo, pozycjonowanie stron"
                  />
                </label>
                <small>
                  Dane miesięczne z datą pierwszego dnia miesiąca. API zwraca
                  dostępne miesiące z ostatniego roku.
                </small>
              </>
            )}
            {snapshot && (
              <small>
                API zapisuje bieżący stan profilu z dzisiejszą datą. Karty
                pokazują ostatni dostępny stan w okresie.
              </small>
            )}
            {data.sync?.automatic && (
              <small>
                {data.sync.syncing ? "Pobieranie danych z API…" :
                  "Automatyczne pobieranie co 6 godzin · " + (kw ? "ostatni rok" : "ostatnie 28 dni")}
                {!data.sync.syncing && data.sync.next && (
                  " · " + (data.sync.error ? "Ponowna próba " : "Następne pobranie ") +
                  new Date(data.sync.next).toLocaleString("pl-PL", {dateStyle:"short", timeStyle:"short"})
                )}
              </small>
            )}
            <details key={id} className="setup" open={!data.rows.length && !data.sync?.automatic}>
              <summary>
                {source.missing.length
                  ? "Skonfiguruj API lub użyj CSV"
                  : "Ustawienia importu · API skonfigurowane"}
              </summary>
              {source.missing.length > 0 && (
                <p>
                  Uzupełnij w pliku cms/.env pola{" "}
                  <b>{source.missing.join(", ")}</b> i uruchom Nexus ponownie.
                  Opis znajdziesz w .env.example.
                </p>
              )}
              <p>
                CSV UTF-8 do 1,5 MB. Użyj daty RRRR-MM-DD i jednego wiersza na{" "}
                {kw ? "miesiąc i frazę" : "dzień"}. Nowe wartości zastąpią
                odpowiadające im dane w raporcie.
              </p>
              <a
                className="textlink"
                href={
                  "data:text/csv;charset=utf-8," +
                  encodeURIComponent("\ufeff" + headers + "\r\n")
                }
                download={id + ".csv"}
              >
                <Download />
                Pobierz szablon CSV
              </a>
            </details>
            {error || data.sync?.error ? (
              <ReportError message={error || data.sync!.error!} />
            ) : busy ? (
              <small>Wczytywanie…</small>
            ) : data.count ? (
              <small role="status">Zapisano rekordów · {data.count}</small>
            ) : null}
            {from > to && (
              <p role="alert">Data początkowa jest późniejsza niż końcowa.</p>
            )}
          </section>
          {kw && data.rows.length > 0 && (
            <select
              aria-label="Filtr fraz"
              value={filter}
              onChange={(e) => search(e.target.value)}
            >
              <option value="">Wszystkie frazy</option>
              {keys.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          )}
          {id === "search" && data.gsc && !daily ? (
            <SearchConsole snapshot={data.gsc} {...{from,to,token}} />
          ) : <>
          <div className="metrics">
            {source.metrics.map((m, i) => (
              <button
                key={m}
                aria-pressed={metric === i}
                className="panel"
                onClick={() => select(i)}
              >
                <small>{reach ? "Średni zasięg dzienny" : m}</small>
                <strong>{number(stats[i])}</strong>
              </button>
            ))}
          </div>
          <section className="panel pad">
            <h2>{source.metrics[metric]}</h2>
            {!points.length ? (
              <div className="noData">
                <ChartNoAxesCombined size={38} />
                <p>
                  {data.rows.length
                    ? "Brak wartości w tym okresie"
                    : "Zaimportuj raport lub pobierz dane z API."}
                </p>
              </div>
            ) : (
              <>
                <div className="bars">
                  {points.map(([d, n]) => (
                    <div
                      key={d}
                      title={d + " · " + number(n)}
                      style={{ height: Math.max(1, (n / max) * 100) + "%" }}
                    />
                  ))}
                </div>
                <div className="between">
                  <small>{points[0][0]}</small>
                  <small>{points.at(-1)?.[0]}</small>
                </div>
              </>
            )}
          </section>
          {!!rows.length && (
            <div className="panel pad reportTable">
              <Paginate
                key={id + from + to + filter}
                items={[...rows].reverse()}
              >
                {(part) => (
                  <table>
                    <thead>
                      <tr>
                        {headers.split(";").map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {part.map((r, i) => (
                        <tr key={i}>
                          <td>{r.date}</td>
                          {kw && <td>{r.keyword}</td>}
                          {r.values.map((n, k) => (
                            <td key={k}>{number(n)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Paginate>
            </div>
          )}
          </>}
        </div>
      </div>
    </>
  );
}
