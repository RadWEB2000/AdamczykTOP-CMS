import http from "node:http";
import { providers, report } from "./reports.mjs";
import { download } from "./sources.mjs";
import { fail } from "./site.mjs";
import { gscInput } from "./gsc.mjs";

const minute = 60000;
const day = 1440 * minute;

export async function fetchRows(id, input, env) {
  if (!env.NEXUS_GOOGLE_SOCKET || !["search", "analytics"].includes(id))
    return download(id, input, env);
  const { from, to } = input;
  if (id === "search") {
    const gsc = await googleRequest(env, "/gsc", {view:"performance",from,to,maps:true});
    return {gsc,rows:gsc.tables.date.map(r=>({date:r.key,values:[r.clicks,r.impressions]}))};
  }
  return googleRequest(env,"/daily?" + new URLSearchParams({id,from,to}));
}

async function googleRequest(env,path,body) {
  const response = await new Promise((resolve, reject) => {
    const req = http.request({
      socketPath: env.NEXUS_GOOGLE_SOCKET,
      path, method:body ? "POST" : "GET",
      signal: AbortSignal.timeout(90000)
    }, res => {
      let raw = "";
      res.setEncoding("utf8");
      res.on("data", chunk => raw += chunk);
      res.on("error", reject);
      res.on("end", () => {
        try { resolve({status:res.statusCode, data:JSON.parse(raw)}); }
        catch (e) { reject(e); }
      });
    });
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  }).catch(() => fail("Brak połączenia z usługą raportów Google. Spróbuj ponownie.", 502));
  if (response.status !== 200) fail(response.data.error || "Raport Google jest w trakcie pobierania.",response.status===400?400:502);
  return response.data;
}

export function createReports(read, save, env = process.env, fetcher = fetchRows, now = Date.now) {
  const sources = providers(env);
  const active = sources.filter(s => env.NEXUS_AUTO_REPORTS === "1" && !s.missing.length &&
    (s.id !== "keywords" || env.ADS_KEYWORDS));
  const pending = new Set();
  const status = new Map();
  const configured = id => active.some(s => s.id === id);
  const summary = id => ({ automatic: configured(id), syncing: pending.has(id), ...status.get(id) });
  async function run(input) {
    const id = input?.id;
    const sync = input?.op === "sync";
    if (sync) {
      if (pending.has(id)) fail("Trwa pobieranie danych. Poczekaj na zakończenie.",409);
      pending.add(id);
    }
    try {
      const result = await report(input, read, save, fetcher, env);
      if (sync && configured(id)) status.set(id, {next:now()+360*minute});
      return result;
    } catch (e) {
      if (sync && configured(id) && e.status !== 400) {
        status.set(id,{next:now()+15*minute, error:e.status ? e.message : "Błąd połączenia z API."});
      }
      throw e;
    } finally { if (sync) pending.delete(id); }
  }
  async function request(input) {
    if (input?.op === "gsc" && input.id === "search" && env.NEXUS_GOOGLE_SOCKET) {
      const parsed = gscInput.safeParse(input.detail);
      if (!parsed.success) fail("Sprawdź zakres dat, filtry lub adres URL.");
      return googleRequest(env, "/gsc", parsed.data);
    }
    const result = await run(input);
    return {...result, sync:summary(input.id)};
  }
  async function refresh(id) {
    if (!configured(id) || pending.has(id) || status.get(id)?.next > now()) return;
    const to = new Date(now()).toLocaleDateString("sv-SE",{timeZone:"Europe/Warsaw"});
    const from = new Date(Date.parse(to) - (id==="keywords" ? 364 : 27)*day).toISOString().slice(0,10);
    try {
      await run({op:"sync",id,from,to,keywords:env.ADS_KEYWORDS});
    } catch (e) {
      if (!(status.get(id)?.next > now()))
        status.set(id,{next:now()+15*minute,error:e.status ? e.message : "Nie udało się pobrać danych."});
      console.warn("Nexus: nieudane pobieranie raportu", id, e.status || 500);
    }
  }
  const tick = () => Promise.all(active.map(s => refresh(s.id)));
  function start() {
    if (!active.length) return;
    void tick();
    const timer = setInterval(tick, minute);
    timer.unref();
    return () => clearInterval(timer);
  }
  return {request, start, tick};
}
