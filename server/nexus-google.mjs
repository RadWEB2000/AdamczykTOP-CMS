import http from "node:http";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { createAccounts } from "./accounts.mjs";
import { gscInput, searchReport } from "./gsc.mjs";

const sites = ["sc-domain:adamczyk.top", "https://adamczyk.top/", "https://www.adamczyk.top/"];
const services = { search: "gsc", analytics: "ga" };
function matchesSite(uri) {
  try {
    return ["adamczyk.top", "www.adamczyk.top"].includes(new URL(uri).hostname);
  } catch {
    return false;
  }
}
function unavailable(message) {
  throw Object.assign(new Error(message), { status: 502 });
}

// Only the owner's grants and the configured website can be queried through
// this socket. No caller-supplied subject, account or property is accepted.
export async function fetchGoogle(accounts, subject, { id, from, to, detail }, gaProperty = "") {
  const service = services[id];
  const grants = accounts.list(subject).filter(g => g.services.includes(service))
    .sort((a,b) => Number(b.persistent) - Number(a.persistent));
  if (!grants.length) unavailable("Połącz konto Google w ustawieniach profilu.");
  const candidates = new Map();
  let issue;
  function failed(e) {
    if (e.message.startsWith("SERVICE_DISABLED ")) throw e;
    issue = e;
  }
  for (const grant of grants) {
    const query = (op, property, options) => accounts.query(subject, {
      id: grant.id, service, op, property, start: from, end: to, options
    });
    try {
      const properties = await query("list");
      for (const p of properties) {
        if (service === "gsc" && !sites.includes(p.id)) continue;
        if (service === "ga" && gaProperty && p.id !== gaProperty) continue;
        if (!candidates.has(p.id)) candidates.set(p.id, []);
        candidates.get(p.id).push({query, permission:p.permission});
      }
    } catch (e) { failed(e); }
  }
  let property;
  if (service === "gsc") {
    property = sites.find(site => candidates.has(site));
  } else if (gaProperty) {
    if (candidates.has(gaProperty)) property = gaProperty;
  } else {
    for (const [key, queries] of candidates) {
      for (const {query} of queries) {
        let streams;
        try {
          streams = await query("streams", key);
        } catch (e) {
          failed(e);
          continue;
        }
        if (streams.some(matchesSite)) {
          if (property) unavailable("Kilka usług GA4 dla adamczyk.top. Wskaż GA4_PROPERTY na serwerze.");
          property = key;
        }
        break;
      }
    }
  }
  if (!property) {
    if (issue) throw issue;
    unavailable("Nie znaleziono witryny adamczyk.top na połączonych kontach. Sprawdź dostęp w Moim koncie.");
  }
  for (const {query,permission} of candidates.get(property)) {
    try {
      if (service === "gsc" && detail)
        return await searchReport(detail,property,permission,(op,options)=>query(op,property,options));
      const result = await query(service === "gsc" ? "daily" : "nexus", property);
      return (result.rows || []).map(r => service === "gsc"
        ? {date:r.keys[0], values:[r.clicks,r.impressions]}
        : {date:r.dimensionValues[0].value.replace(/^(....)(..)(..)$/, "$1-$2-$3"),
           values:r.metricValues.map(m => Number(m.value))});
    } catch (e) { failed(e); }
  }
  throw issue;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const subject = z.string().min(1).parse(env.NEXUS_GOOGLE_SUBJECT);
  const accounts = createAccounts({
    filename: "/accounts/account.sqlite", readOnly: true,
    key: Buffer.from(env.ACCOUNTS_KEY, "hex"),
    secret: env.ACCOUNTS_GOOGLE_SECRET, clientId: env.GOOGLE_CLIENT_ID
  });
  const socket = "/run/nexus-google/results.sock";
  process.umask(0o077);
  if (fs.lstatSync(socket, {throwIfNoEntry:false})?.isSocket()) fs.unlinkSync(socket);
  const input = z.strictObject({id:z.enum(["search","analytics"]),from:z.iso.date(),to:z.iso.date()});
  const running = new Map();
  http.createServer(async (req,res) => {
    res.setHeader("Content-Type","application/json");
    let data;
    if (req.method === "POST" && req.url === "/gsc") {
      try {
        let body = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          body += part;
          if (body.length > 32000) throw Error();
        }
        data={id:"search",detail:gscInput.parse(JSON.parse(body))};
      } catch { return res.writeHead(400).end("{}"); }
    } else {
      const url = new URL(req.url, "http://localhost");
      const parsed = input.safeParse(Object.fromEntries(url.searchParams));
      if (req.method !== "GET" || url.pathname !== "/daily" || !parsed.success ||
        parsed.data.from > parsed.data.to || Date.parse(parsed.data.to)-Date.parse(parsed.data.from)>366*86400000)
        return res.writeHead(400).end("{}");
      data=parsed.data;
    }
    const id = JSON.stringify(data);
    if (!running.has(id)) {
      if (running.size >= 4) return res.writeHead(409).end("{}");
      running.set(id, fetchGoogle(accounts,subject,data,env.GA4_PROPERTY)
        .finally(()=>running.delete(id)));
    }
    try {
      res.end(JSON.stringify(await running.get(id)));
    } catch (e) {
      res.writeHead(e.status===400?400:502).end(JSON.stringify({error:e.status ? e.message : "Błąd połączenia z Google."}));
    }
  }).listen(socket);
}
