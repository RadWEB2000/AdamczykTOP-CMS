import { DatabaseSync } from "node:sqlite";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { readFileSync, lstatSync, unlinkSync } from "node:fs";
import http from "node:http";
import sharp from "sharp";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";

const home = "https://vault.adamczyk.top";
const scopes = {
  gsc: "https://www.googleapis.com/auth/webmasters.readonly",
  ga: "https://www.googleapis.com/auth/analytics.readonly",
};
const clean = z.string().trim();
const profileSchema = z.object({
  firstName: clean.max(65),
  lastName: clean.max(85),
  bio: clean.max(350),
  emails: z.array(clean.email().max(254)).max(12),
  phones: z
    .array(
      clean
        .regex(/^\+?[\d ()-]{6,30}$/)
        .refine((v) => v.replace(/\D/g, "").length >= 6),
    )
    .max(12),
  socials: z
    .array(
      clean
        .max(500)
        .url()
        .refine((v) => {
          try {
            const url = new URL(v);
            return url.protocol === "https:" && !url.username && !url.password;
          } catch {
            return false;
          }
        }),
    )
    .max(12),
  revision: z.number().int().min(0),
  photo: z.string().max(2200000).optional(),
});
class Invalid extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
async function body(req, limit = 2500000) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    throw new Invalid("Wymagany JSON.");
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > limit)
      throw new Invalid("Plik jest za duży.", 413);
    parts.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString());
  } catch {
    throw new Invalid("Nieprawidłowe dane.");
  }
}
async function photo(data) {
  if (!data) return "";
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(data))
    throw new Invalid("Wybierz JPG, PNG lub WebP.");
  try {
    const img = sharp(Buffer.from(data.split(",")[1], "base64"), {
      limitInputPixels: 16000000,
    });
    if (!["jpeg", "png", "webp"].includes((await img.metadata()).format))
      throw Error();
    const out = await img
      .rotate()
      .resize(320, 320, { fit: "cover" })
      .webp({ quality: 86 })
      .toBuffer();
    return "data:image/webp;base64," + out.toString("base64");
  } catch {
    throw new Invalid("Nie udało się odczytać zdjęcia.");
  }
}

export function createAccounts({
  filename,
  key,
  clientId,
  secret,
  readOnly = false,
  oauth = () => new OAuth2Client(clientId, secret, home),
  send = fetch,
}) {
  if (key.length !== 32 || !secret || !clientId)
    throw Error("Brak konfiguracji kont.");
  const db = new DatabaseSync(filename, { readOnly });
  if (!readOnly) db.exec(
    "PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS profiles(subject TEXT PRIMARY KEY, payload BLOB NOT NULL); CREATE TABLE IF NOT EXISTS grants(subject TEXT, id TEXT, payload BLOB NOT NULL, PRIMARY KEY(subject,id))",
  );
  function seal(id, object) {
    const nonce = randomBytes(12),
      c = createCipheriv("aes-256-gcm", key, nonce);
    c.setAAD(Buffer.from(id));
    return Buffer.concat([
      nonce,
      c.update(JSON.stringify(object)),
      c.final(),
      c.getAuthTag(),
    ]);
  }
  function open(id, bytes) {
    const d = createDecipheriv("aes-256-gcm", key, bytes.slice(0, 12));
    d.setAAD(Buffer.from(id));
    d.setAuthTag(bytes.slice(-16));
    return JSON.parse(
      Buffer.concat([d.update(bytes.slice(12, -16)), d.final()]).toString(),
    );
  }
  function profile(user) {
    const row = db
      .prepare("SELECT payload FROM profiles WHERE subject=?")
      .get(user.sub);
    return row
      ? open("profile/" + user.sub, row.payload)
      : {
          firstName: user.firstName || "",
          lastName: user.lastName || "",
          photo: "",
          bio: "",
          emails: [user.email],
          phones: [],
          socials: [],
          revision: 0,
        };
  }
  async function save(user, input) {
    const result = profileSchema.safeParse(input);
    if (!result.success)
      throw new Invalid(
        "Sprawdź dane kontaktowe. Linki muszą zaczynać się od https://.",
      );
    const obj = result.data;
    const image = obj.photo === undefined ? undefined : await photo(obj.photo);
    const old = profile(user);
    if (old.revision !== obj.revision)
      throw new Invalid(
        "Profil zmieniono w innej karcie. Odśwież stronę.",
        409,
      );
    for (const k of ["emails", "phones", "socials"])
      obj[k] = [...new Set(obj[k])];
    obj.photo = image ?? old.photo;
    obj.revision++;
    db.prepare("INSERT OR REPLACE INTO profiles VALUES(?,?)").run(
      user.sub,
      seal("profile/" + user.sub, obj),
    );
    return obj;
  }
  const grants = (sub) =>
    db
      .prepare("SELECT * FROM grants WHERE subject=?")
      .all(sub)
      .map((r) => ({ id: r.id, ...open(sub + "/" + r.id, r.payload) }));
  const list = (sub) =>
    grants(sub).map(({ id, email, services, tokens }) => ({
      id,
      email,
      services,
      persistent: !!tokens.refresh_token,
      expires: tokens.expiry_date || 0,
    }));
  async function connect(user, { code, services, expectedEmail }) {
    if (
      typeof code !== "string" ||
      !code ||
      code.length > 4096 ||
      !Array.isArray(services) ||
      !services.length ||
      services.some((k) => !Object.hasOwn(scopes, k))
    )
      throw new Invalid("Nieprawidłowa odpowiedź Google.");
    const client = oauth();
    let tokens, claims;
    try {
      ({ tokens } = await client.getToken({ code, redirect_uri: home }));
      claims = (
        await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: clientId,
        })
      ).getPayload();
    } catch {
      throw new Invalid(
        "Google nie potwierdziło połączenia. Spróbuj ponownie.",
        502,
      );
    }
    if (
      !tokens.access_token ||
      !claims?.sub ||
      !claims.email ||
      claims.email_verified !== true
    )
      throw new Invalid("Google nie potwierdziło adresu e-mail.");
    if (
      expectedEmail !== undefined &&
      (typeof expectedEmail !== "string" ||
        claims.email.toLowerCase() !== expectedEmail.toLowerCase())
    )
      throw new Invalid(
        "Wybrano inne konto Google. Wybierz wskazany adres i spróbuj ponownie.",
      );
    const granted = Object.keys(scopes).filter((k) =>
      tokens.scope?.split(" ").includes(scopes[k]),
    );
    if (!services.every((s) => granted.includes(s)))
      throw new Invalid(
        "Nie przyznano wybranych uprawnień. Zaznacz je w oknie Google.",
      );
    const existing = grants(user.sub),
      old = existing.find((g) => g.google === claims.sub);
    if (!old && existing.length >= 30) throw new Invalid("Limit 30 połączeń.");
    const id = old?.id || randomUUID();
    const data = {
      google: claims.sub,
      email: claims.email,
      services: granted,
      tokens: {
        refresh_token: tokens.refresh_token || old?.tokens.refresh_token,
        access_token: tokens.access_token,
        expiry_date: tokens.expiry_date,
      },
    };
    db.prepare("INSERT OR REPLACE INTO grants VALUES(?,?,?)").run(
      user.sub,
      id,
      seal(user.sub + "/" + id, data),
    );
    return list(user.sub);
  }
  function remove(user, id) {
    if (
      typeof id !== "string" ||
      !db
        .prepare("DELETE FROM grants WHERE subject=? AND id=?")
        .run(user.sub, id).changes
    )
      throw new Invalid("Nie znaleziono połączenia.", 404);
    return list(user.sub);
  }
  const refreshed = new Map();
  async function query(sub, { id, service, op, property, start, end, options }) {
    if (
      typeof sub !== "string" ||
      typeof id !== "string" ||
      !Object.hasOwn(scopes, service)
    )
      throw new Invalid("Brak połączenia.");
    const row = db
      .prepare("SELECT payload FROM grants WHERE subject=? AND id=?")
      .get(sub, id);
    if (!row)
      throw new Invalid("Połącz konto Google w ustawieniach profilu.", 403);
    const grant = open(sub + "/" + id, row.payload);
    if (!grant.services.includes(service))
      throw new Invalid("Brak wybranego uprawnienia.", 403);
    const client = oauth();
    // The read-only reporter never writes OAuth credentials to disk. Only reuse
    // a refresh while the encrypted grant still exists and is unchanged.
    const cached = refreshed.get(id);
    client.setCredentials(cached && cached.payload.equals(row.payload) ? cached.tokens : grant.tokens);
    let access;
    try {
      access = (await client.getAccessToken()).token;
      if (!access) throw Error();
      if (readOnly) {
        if (refreshed.size >= 30 && !cached) refreshed.delete(refreshed.keys().next().value);
        refreshed.set(id, { payload: Buffer.from(row.payload), tokens: client.credentials });
      }
      if (!readOnly && client.credentials.access_token !== grant.tokens.access_token) {
        const tokens = client.credentials;
        grant.tokens = {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token || grant.tokens.refresh_token,
          expiry_date: tokens.expiry_date,
        };
        db.prepare(
          "UPDATE grants SET payload=? WHERE subject=? AND id=? AND payload=?",
        ).run(seal(sub + "/" + id, grant), sub, id, row.payload);
      }
    } catch {
      throw new Invalid("Odnów połączenie z Google w profilu.", 403);
    }
    async function google(url, content) {
      const res = await send(url, {
        method: content ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + access,
          "Content-Type": "application/json",
        },
        body: content ? JSON.stringify(content) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(35000),
      });
      if (!res.ok) {
        const error = (await res.json().catch(() => ({})))?.error;
        const disabled = error?.details?.some(d=>d.reason==="SERVICE_DISABLED");
        const serviceName = url.includes("analyticsadmin.") ? "analyticsadmin.googleapis.com" :
          url.includes("analyticsdata.") ? "analyticsdata.googleapis.com" : "searchconsole.googleapis.com";
        if (disabled) throw new Invalid("SERVICE_DISABLED " + serviceName, 502);
        if (res.status===401) throw new Invalid("Odnów połączenie z Google.",403);
        if (res.status===429) throw new Invalid("Wyczerpano limit Google. Spróbuj później.",429);
        if (res.status===403) throw new Invalid("Brak dostępu do tej usługi na wybranym koncie Google.",403);
        throw new Invalid("Google (" + res.status + "). Sprawdź ustawienia źródła.",502);
      }
      return res.json();
    }
    const sites = "https://www.googleapis.com/webmasters/v3/sites";
    if (op === "list") {
      if (service === "gsc")
        return ((await google(sites)).siteEntry || [])
          .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
          .map((s) => ({ id: s.siteUrl, name: s.siteUrl,
            ...(readOnly && { permission: s.permissionLevel }) }));
      const items = [];
      let page = "";
      do {
        const data = await google(
          "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200" +
            (page ? "&pageToken=" + encodeURIComponent(page) : ""),
        );
        for (const a of data.accountSummaries || [])
          for (const p of a.propertySummaries || [])
            items.push({
              id: p.property.split("/").pop(),
              name: a.displayName + " · " + p.displayName,
            });
        page = data.nextPageToken;
      } while (page);
      return items;
    }
    if (typeof property !== "string" || !property || property.length > 300)
      throw new Invalid("Brak usługi.");
    if (service === "ga" && op === "streams" && /^\d{1,20}$/.test(property)) {
      const urls = [];
      let page = "";
      do {
        const result = await google("https://analyticsadmin.googleapis.com/v1beta/properties/" +
          property + "/dataStreams?pageSize=200" + (page ? "&pageToken=" + encodeURIComponent(page) : ""));
        for (const stream of result.dataStreams || []) urls.push(stream.webStreamData?.defaultUri || "");
        page = result.nextPageToken;
      } while (page);
      return urls;
    }
    const site = sites + "/" + encodeURIComponent(property);
    if (readOnly && service === "gsc") {
      if (op === "performance") return google(site + "/searchAnalytics/query", options);
      if (op === "children") return google(site + "/sitemaps?sitemapIndex=" + encodeURIComponent(options.index));
      if (op === "inspect")
        return google("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
          inspectionUrl: options.url, siteUrl: property, languageCode: "pl-PL"
        });
    }
    if (service === "gsc" && op === "maps") return google(site + "/sitemaps");
    if (
      ![start, end].every(
        (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d),
      )
    )
      throw new Invalid("Nieprawidłowa data.");
    const range = { startDate: start, endDate: end };
    if (!readOnly && service === "gsc" && ["keywords", "marketKeywords", "marketAi"].includes(op)) {
      if (Date.parse(end) - Date.parse(start) !== 27 * 86400000)
        throw new Invalid("Wybierz okres 28 dni.");
      const body = { ...range, dimensions: ["query"], type: "web", dataState: "final", rowLimit: 5000 };
      if (op !== "keywords") {
        const country = options?.country;
        if (!["pol","deu","aut","gbr","usa","rou","esp"].includes(country))
          throw new Invalid("Nieprawidłowy rynek.");
        body.dimensionFilterGroups = [{ filters: [{dimension: "country", operator: "equals", expression: country}] }];
        if (op === "marketAi") {
          body.dimensions = ["page"];
          body.scope = "generativeAi";
        }
      }
      return google(site + "/searchAnalytics/query", body);
    }
    if (service === "gsc" && op === "daily")
      return google(site + "/searchAnalytics/query", {
        ...range,
        dimensions: ["date"],
        dataState: "all",
        rowLimit: 25000,
      });
    if (
      service === "ga" &&
      /^\d{1,20}$/.test(property) &&
      ["daily", "measurement", "nexus"].includes(op)
    ) {
      const metrics =
        op === "nexus"
          ? ["sessions", "screenPageViews", "keyEvents"]
          : op === "daily"
          ? ["sessions", "keyEvents"]
          : [
              "totalUsers",
              "newUsers",
              "userEngagementDuration",
              "engagedSessions",
              "eventCount",
              "sessions",
              "activeUsers",
            ];
      return google(
        "https://analyticsdata.googleapis.com/v1beta/properties/" +
          property +
          ":runReport",
        {
          dateRanges: [range],
          ...(op !== "measurement" ? { dimensions: [{ name: "date" }] } : {}),
          metrics: metrics.map((name) => ({ name })),
        },
      );
    }
    throw new Invalid("Nieobsługiwana operacja.");
  }
  function listen(path) {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSocket())
      unlinkSync(path);
    return http
      .createServer(async (req, res) => {
        res.setHeader("Content-Type", "application/json");
        try {
          if (req.method !== "POST" || req.url !== "/report")
            throw new Invalid("Brak operacji.", 404);
          const data = await body(req, 8192);
          if (data.op === "accounts" && typeof data.sub === "string")
            return res.end(JSON.stringify(list(data.sub)));
          res.end(JSON.stringify(await query(data.sub, data)));
        } catch (e) {
          res.writeHead(e.status || 502);
          res.end(
            JSON.stringify({
              error:
                e instanceof Invalid ? e.message : "Błąd połączenia Google.",
            }),
          );
        }
      })
      .listen(path);
  }
  async function handle({ req, res, path, user, hub, reply, syncProfile }) {
    const get = req.method === "GET";
    const p = profile(user);
    const summary = {
      name: [p.firstName, p.lastName].filter(Boolean).join(" "),
      photo: p.photo,
      accounts: list(user.sub),
    };
    if (get && path === "/auth/account/summary") {
      await syncProfile?.(p);
      return reply(200, summary);
    }
    if (get && path === "/auth/account/card" && hub) {
      if (req.headers.origin === "https://nexus.adamczyk.top") {
        res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Vary", "Origin");
      }
      return reply(200, { name: summary.name, photo: summary.photo });
    }
    if (!hub) return reply(403, {});
    if (get && path === "/auth/account/data")
      return reply(200, {
        ...summary,
        profile: p,
        email: user.email,
        clientId,
        scopes,
      });
    if (
      get &&
      ["/auth/account", "/auth/account/ui.js", "/auth/account/ui.css"].includes(
        path,
      )
    ) {
      const ext = path.endsWith(".js")
        ? "js"
        : path.endsWith(".css")
          ? "css"
          : "html";
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
      res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; img-src 'self' data:; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/",
      );
      res.setHeader(
        "Content-Type",
        { js: "text/javascript", css: "text/css", html: "text/html" }[ext] +
          "; charset=utf-8",
      );
      return res.end(
        readFileSync(new URL("./account." + ext, import.meta.url)),
      );
    }
    if (
      req.method !== "POST" ||
      req.headers["x-account"] !== "1" ||
      req.headers.origin !== home
    )
      return reply(403, {});
    try {
      const data = await body(req);
      if (path === "/auth/account/save") {
        const saved = await save(user, data);
        await syncProfile?.(saved);
        return reply(200, saved);
      }
      if (path === "/auth/account/connect")
        return reply(200, await connect(user, data));
      if (path === "/auth/account/remove")
        return reply(200, remove(user, data.id));
      if (path === "/auth/account/list")
        return reply(200, await query(user.sub, { ...data, op: "list" }));
      return reply(404, {});
    } catch (e) {
      return reply(e.status || 502, {
        error:
          e instanceof Invalid ? e.message : "Nie udało się wykonać operacji.",
      });
    }
  }
  return {
    handle,
    listen,
    query,
    save,
    profile,
    list,
    connect,
    remove,
    close: () => db.close(),
  };
}
