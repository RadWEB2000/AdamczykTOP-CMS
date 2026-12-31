import http from "node:http";
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { OAuth2Client } from "google-auth-library";
import { createAccounts } from "./accounts.mjs";

const login = fs.readFileSync(new URL("./login.html", import.meta.url), "utf8");
const setupPage = fs.readFileSync(new URL("./password.html", import.meta.url), "utf8");
const hub = "vault.adamczyk.top";
const nexus = "nexus.adamczyk.top";
const forgeHost = "forge.adamczyk.top";

// Only the identity from a verified SSO session is passed to Forge.
function forgeIdentity(user, path, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        method: body ? "POST" : "GET",
        socketPath: "/run/forge/api.sock",
        path,
        headers: {
          ...(body
            ? {
                "content-type": "application/json",
                "x-crm": "1",
                ...(["/api/staff-profile", "/api/staff-activate"].includes(path) ||
                path.startsWith("/api/password-")
                  ? { "x-sso-internal": process.env.FORGE_SSO_KEY }
                  : {}),
                origin: "https://" + forgeHost,
              }
            : {}),
          host: forgeHost,
          "x-forge-gateway": process.env.FORGE_SSO_KEY,
          "x-sso-email": user.email,
          "x-sso-subject": user.sub,
        },
        signal: AbortSignal.timeout(3000),
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (raw += chunk));
        res.on("error", reject);
        res.on("end", () => {
          if ([401, 403].includes(res.statusCode)) return resolve(null);
          if (res.statusCode !== 200) return reject(new Error("Forge"));
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}
const nobody = { email: "", sub: "" };
const apps = new Map([
  [hub, "Vault"],
  [nexus, "Nexus"],
  ["forge.adamczyk.top", "Forge"],
  ["atlas.adamczyk.top", "Atlas"],
]);
const sid = "__Host-at-session";
const flow = "__Host-at-flow";
const challenge = "__Host-at-login";
const lifetime = 12 * 3600;
const random = () => randomBytes(32).toString("base64url");
const cookie = (key, value, seconds) =>
  key +
  "=" +
  value +
  "; Path=/; Max-Age=" +
  seconds +
  "; Secure; HttpOnly; SameSite=Lax";
const readCookie = (req, key) =>
  req.headers.cookie
    ?.split(/;\s*/)
    .find((s) => s.startsWith(key + "="))
    ?.slice(key.length + 1);

// The gateway is the only process holding the sessions. Each host gets a different
// opaque cookie. No authentication cookie is scoped to the parent domain.
export function createSSO({
  clientId,
  owner,
  forge = [],
  atlas = [],
  client = new OAuth2Client(),
  accounts,
  team = (user) => forgeIdentity(user, "/api/team-profile"),
  activate = (user, code) =>
    forgeIdentity(user, "/api/portal-activate", { code }),
  activateStaff = (user, code) =>
    forgeIdentity(user, "/api/staff-activate", { code }),
  staffLogin = (user) => forgeIdentity(user, "/api/staff-login"),
  syncStaff = (user, profile) => forgeIdentity(user, "/api/staff-profile", profile),
  passwords = {
    login: (data) => forgeIdentity(nobody, "/api/password-login", data),
    state: (data) => forgeIdentity(nobody, "/api/password-state", data),
    setup: (data) => forgeIdentity(nobody, "/api/password-setup", data),
    save: (data) => forgeIdentity(nobody, "/api/password-save", data),
  },
  now = Date.now,
}) {
  const valid = (email) =>
    typeof email === "string" && /^[^\s@]+@gmail\.com$/.test(email);
  if (
    !/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(
      clientId ?? "",
    ) ||
    ![owner, ...forge, ...atlas].every(valid)
  )
    throw new Error("Sprawdź konfigurację Google i listy dostępu.");
  const access = new Map([
    [hub, new Set([owner])],
    [nexus, new Set([owner])],
    ["forge.adamczyk.top", new Set([owner, ...forge])],
    ["atlas.adamczyk.top", new Set([owner, ...atlas])],
  ]);
  const sessions = new Map(),
    pending = new Map(),
    tickets = new Map(),
    attempts = new Map(),
    guesses = new Map();
  function store(map, fields, seconds, limit = 1024) {
    for (const [k, v] of map) if (v.until <= now()) map.delete(k);
    if (map.size >= limit) map.delete(map.keys().next().value);
    const key = random();
    map.set(key, { ...fields, until: now() + seconds * 1000 });
    return key;
  }
  function take(map, key) {
    const entry = map.get(key);
    map.delete(key);
    return entry?.until > now() ? entry : null;
  }
  // Forge locks an account after repeated failures. This limits one address
  // that tries many accounts. Caddy sets the header to the real client address.
  function guess(req, failed) {
    const ip = req.headers["x-forwarded-for"]?.split(",").pop().trim() || "";
    for (const [k, v] of guesses) if (v.until <= now()) guesses.delete(k);
    const entry = guesses.get(ip) ?? { count: 0, until: now() + 900_000 };
    if (failed) {
      entry.count++;
      if (guesses.size < 10_000 || guesses.has(ip)) guesses.set(ip, entry);
    }
    return entry.count < 20;
  }
  function handle(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    const reply = (code, data) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    const error = (code, message) => reply(code, { error: message });
    const redirect = (url) => {
      res.writeHead(303, { Location: url });
      res.end();
    };
    return run().catch(() => {
      if (!res.headersSent) error(500, "Błąd usługi logowania.");
      else res.end();
    });
    async function run() {
      const host = req.headers.host;
      if (!access.has(host)) return error(403, "Nieznana aplikacja.");
      const origin = "https://" + host;
      const url = new URL(req.url, origin);
      const path = url.pathname;
      const get = req.method === "GET";
      const post = req.method === "POST";
      if (post && req.headers.origin !== origin)
        return error(403, "Nieprawidłowe źródło.");
      const id = readCookie(req, sid);
      const session = sessions.get(id);
      const user =
        session?.host === host &&
        session.user.until > now() &&
        session.until > now()
          ? session.user
          : null;
      // A password opens Forge and the account profile only. The other panels
      // still require Google, also for the owner.
      const permit = (target, person) =>
        person &&
        (person.local
          ? target === forgeHost
          : access.get(target)?.has(person.email) ||
            (target === forgeHost && !!person.staffRevision));
      const hasProfile = (email) =>
        [...access.values()].some((list) => list.has(email));
      const deny = () =>
        error(403, "To konto nie ma dostępu do tej aplikacji.");
      const expired = () =>
        error(401, "Logowanie wygasło. Wróć do aplikacji i spróbuj ponownie.");
      let isClient = false;
      if (
        user?.staffRevision &&
        path !== "/auth/logout" &&
        path !== "/auth/google"
      ) {
        const current = await staffLogin(user);
        isClient = !!current?.client;
        if (current?.revision !== user.staffRevision) {
          user.until = 0;
          return expired();
        }
      }
      if (user?.local && path !== "/auth/logout") {
        // Changing or withdrawing the password ends its sessions.
        const current = await passwords.state(user.local);
        isClient = !!current?.client;
        if (current?.email !== user.email || current.sub !== user.sub) {
          user.until = 0;
          return expired();
        }
      }
      // Returns null after replying to an invalid request.
      const readJson = async () => {
        if (req.headers["content-type"] !== "application/json")
          return void error(400, "Nieprawidłowe dane.");
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 16384) return void error(413, "Za duże żądanie.");
          chunks.push(chunk);
        }
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString());
          if (data && typeof data === "object") return data;
        } catch {
          // Reported below.
        }
        return void error(400, "Nieprawidłowe dane.");
      };
      const openSession = (person) => {
        if (user) user.until = 0;
        const key = store(
          sessions,
          { host, user: { ...person, until: now() + lifetime * 1000 } },
          lifetime,
          256,
        );
        res.setHeader("Set-Cookie", [
          cookie(sid, key, lifetime),
          cookie(challenge, "", 0),
        ]);
      };
      const localUser = ({ email, sub, account, revision }) => ({
        email,
        sub,
        local: { account, revision },
      });
      const securePage = (script, google) => {
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
        const gsi = (path) => (google ? " https://accounts.google.com/gsi/" + path : "");
        res.setHeader(
          "Content-Security-Policy",
          [
            "default-src 'self'",
            "base-uri 'none'",
            "object-src 'none'",
            "frame-ancestors 'none'",
            "form-action 'self'",
            "img-src 'self' data:",
            "script-src 'nonce-" + script + "'" + gsi("client"),
            "style-src 'self' 'unsafe-inline'" + gsi("style"),
            "frame-src" + (gsi("") || " 'none'"),
            "connect-src 'self'" + gsi(""),
          ].join("; "),
        );
      };
      const begin = () => {
        const proof = random();
        const state = store(pending, { host, proof }, 600);
        res.setHeader("Set-Cookie", cookie(flow, proof, 600));
        return redirect("https://" + hub + "/auth/login?state=" + state);
      };
      // Start a fresh exchange even if the browser has a different Forge cookie.
      if (host === forgeHost && get && path === "/auth/linked") return begin();
      // Only Caddy calls this internal endpoint, before proxying to an app.
      if (get && path === "/check") {
        if (host === hub) return deny();
        if (!user) {
          if (
            req.headers["x-forwarded-method"] === "GET" &&
            req.headers["x-forwarded-uri"]?.split("?")[0] === "/"
          )
            return begin();
          return expired();
        }
        if (!permit(host, user)) return deny();
        res.writeHead(204, {
          "X-SSO-Email": user.email,
          "X-SSO-Subject": user.sub,
        });
        return res.end();
      }
      if (
        accounts &&
        (path === "/auth/account" || path.startsWith("/auth/account/"))
      ) {
        if (!user) {
          if (host === hub && get && path === "/auth/account")
            return redirect("/auth/login?account=1");
          return expired();
        }
        if (
          host === hub
            ? !(user.staffRevision || user.local || hasProfile(user.email))
            : !permit(host, user)
        )
          return deny();
        if (path === "/auth/account/card" && !permit(hub, user)) return deny();
        if (get && path === "/auth/account/team" && host === hub) {
          if (!permit(forgeHost, user)) return reply(200, null);
          try {
            return reply(200, await team(user));
          } catch {
            return error(503, "Nie udało się pobrać danych zespołu z Forge.");
          }
        }
        return accounts.handle({
          req,
          res,
          path,
          user,
          hub: host === hub,
          reply,
          // Also refresh existing accounts when Forge boots. Never forward
          // contact addresses, linked accounts or other private fields.
          syncProfile: async ({ firstName, lastName, photo, revision }) => {
            if (isClient || (host !== hub && host !== forgeHost) || !permit(forgeHost, user)) return;
            try {
              await syncStaff(user, {
                name: [firstName, lastName].filter(Boolean).join(" ").trim(),
                photo,
                revision,
              });
            } catch {
              // The account remains usable during a Forge outage.
              console.warn("Nie udało się odświeżyć profilu w Forge.");
            }
          },
        });
      }
      if (post && path === "/auth/logout") {
        if (user) {
          user.until = 0;
          for (const [key, entry] of sessions)
            if (entry.user === user) sessions.delete(key);
        }
        attempts.delete(readCookie(req, challenge));
        res.setHeader("Set-Cookie", [
          cookie(sid, "", 0),
          cookie(flow, "", 0),
          cookie(challenge, "", 0),
        ]);
        return redirect("/");
      }
      if (get && path === "/auth/finish" && host !== hub) {
        const grant = take(tickets, url.searchParams.get("code"));
        if (
          !grant ||
          grant.host !== host ||
          grant.proof !== readCookie(req, flow) ||
          grant.user.until <= now() ||
          !permit(host, grant.user)
        )
          return expired();
        const ttl = Math.ceil((grant.user.until - now()) / 1000);
        const key = store(sessions, { host, user: grant.user }, ttl, 256);
        res.setHeader("Set-Cookie", [
          cookie(sid, key, ttl),
          cookie(flow, "", 0),
        ]);
        return redirect("/");
      }
      if (host !== hub) return error(404, "Brak strony.");
      if (
        get &&
        [
          "/auth/apps.js",
          "/auth/favicon.svg",
          "/auth/inter.woff2",
          "/auth/bricolage-grotesque.woff2",
        ].includes(path)
      ) {
        const content = fs.readFileSync(
          new URL(
            "../dist/" +
              (path === "/auth/favicon.svg" ? "adamczyk.svg" : path.slice(6)),
            import.meta.url,
          ),
        );
        res.writeHead(200, {
          "Content-Type": path.endsWith(".svg")
            ? "image/svg+xml"
            : path.endsWith(".js")
              ? "text/javascript"
              : "font/woff2",
        });
        return res.end(content);
      }
      if (get && path === "/auth/login") {
        const state = url.searchParams.get("state");
        const target = state ? pending.get(state) : null;
        if (state && !(target?.until > now())) return expired();
        const staffInvite = !state && url.searchParams.get("join") === "staff";
        const join = staffInvite || (!state && url.searchParams.get("join") === "1");
        const account =
          !join &&
          !!accounts &&
          !state &&
          url.searchParams.get("account") === "1";
        if (
          user &&
          !join &&
          (account
            ? user.staffRevision || user.local || hasProfile(user.email)
            : permit(target?.host ?? hub, user))
        ) {
          if (!target)
            return redirect(
              accounts && url.searchParams.get("account") === "1"
                ? "/auth/account"
                : "https://" + nexus + "/",
            );
          pending.delete(state);
          const code = store(
            tickets,
            { host: target.host, proof: target.proof, user },
            45,
          );
          return redirect(
            "https://" + target.host + "/auth/finish?code=" + code,
          );
        }
        const nonce = random(),
          script = random();
        const key = store(
          attempts,
          { nonce, account, join, staffInvite, host: target?.host ?? hub },
          600,
        );
        res.setHeader("Set-Cookie", cookie(challenge, key, 600));
        res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        securePage(script, true);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(
          login
            .replaceAll("{{script}}", script)
            .replace("{{id}}", clientId)
            .replace("{{nonce}}", nonce)
            .replace(
              "{{password}}",
              !join && (account || target?.host === forgeHost) ? "" : "hidden",
            )
            .replace(
              "{{app}}",
              staffInvite
                ? "Połącz konto pracownika z Forge"
                : join
                ? "Aktywuj konto klienta Forge"
                : account
                  ? "Adamczyk.TOP"
                  : apps.get(target?.host ?? hub),
            ),
        );
      }
      if (get && path === "/auth/password") {
        const script = random();
        securePage(script, false);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(setupPage.replaceAll("{{script}}", script));
      }
      if (
        post &&
        ["/auth/password", "/auth/password/setup", "/auth/password/save"].includes(path)
      ) {
        const signIn = path === "/auth/password";
        // Keep the attempt after a mistake, so the form can be corrected.
        const attempt = attempts.get(readCookie(req, challenge));
        if (
          signIn &&
          (!(attempt?.until > now()) ||
            attempt.join ||
            !(attempt.account || attempt.host === forgeHost))
        )
          return expired();
        const wait = "Za dużo prób z tego adresu. Spróbuj ponownie za 15 minut.";
        if (!guess(req)) return error(429, wait);
        const data = await readJson();
        if (!data) return;
        const fields = signIn
          ? ["login", "password", "code"]
          : path.endsWith("setup")
            ? ["code"]
            : ["code", "login", "password", "totp"];
        if (
          fields.some((k) => typeof data[k] !== "string" || data[k].length > 256) ||
          (!signIn && !/^[A-Za-z0-9_-]{43}$/.test(data.code))
        )
          return error(400, "Sprawdź wpisane dane.");
        const clean = Object.fromEntries(fields.map((k) => [k, data[k]]));
        let result;
        try {
          result = await passwords[
            signIn ? "login" : path.endsWith("setup") ? "setup" : "save"
          ](clean);
        } catch {
          return error(503, "Forge chwilowo nie odpowiada. Spróbuj ponownie za moment.");
        }
        if (!result) {
          guess(req, true);
          return error(
            403,
            signIn
              ? "Nieprawidłowy login, hasło lub kod. Każdy kod działa raz. Po 5 błędach logowanie hasłem jest zablokowane na 15 minut."
              : "Link wygasł lub został już użyty. Poproś o nowy link.",
          );
        }
        if (path.endsWith("setup")) return reply(200, result);
        if (result.error)
          return error(
            422,
            {
              login:
                "Login może mieć od 3 do 40 znaków: małe litery bez polskich znaków, cyfry, kropkę, myślnik i podkreślenie.",
              taken: "Ten login jest zajęty. Wybierz inny.",
              password:
                "Hasło musi mieć co najmniej 12 znaków i różnić się od loginu oraz e-maila.",
              code: "Kod z aplikacji się nie zgadza. Wpisz aktualny kod i sprawdź, czy telefon ma dokładną godzinę.",
            }[result.error] ?? "Sprawdź wpisane dane.",
          );
        if (signIn) attempts.delete(readCookie(req, challenge));
        openSession(localUser(result));
        return reply(200, { ok: true, codes: result.codes });
      }
      if (post && path === "/auth/google") {
        const attempt = take(attempts, readCookie(req, challenge));
        if (!attempt) return expired();
        const data = await readJson();
        if (!data) return;
        let p, invitation;
        try {
          const { credential, invite } = data;
          invitation = invite;
          if (!credential || typeof credential !== "string") return expired();
          const token = await client.verifyIdToken({
            idToken: credential,
            audience: clientId,
          });
          p = token.getPayload();
        } catch {
          return error(
            401,
            "Nie udało się potwierdzić logowania przez Google.",
          );
        }
        if (
          !p?.sub ||
          p.aud !== clientId ||
          p.nonce !== attempt.nonce ||
          !(p.exp * 1000 > now())
        )
          return expired();
        const email = p.email?.toLowerCase();
        const workspace =
          typeof p.hd === "string" &&
          !!p.hd &&
          email?.endsWith("@" + p.hd.toLowerCase());
        if (p.email_verified !== true || !(valid(email) || workspace))
          return deny();
        let staffRevision;
        if (attempt.join) {
          if (
            typeof invitation !== "string" ||
            !/^[A-Za-z0-9_-]{43}$/.test(invitation)
          )
            return deny();
          const redeem = attempt.staffInvite ? activateStaff : activate;
          const result = await redeem({ email, sub: p.sub }, invitation);
          if (!result?.revision || !(attempt.staffInvite ? result.staff : result.client))
            return error(
              403,
              "Link wygasł, został użyty lub wybrano inny adres Google. Poproś o nowy link lub zaloguj się w Forge.",
            );
          staffRevision = result.revision;
        } else if (
          !(attempt.account
            ? hasProfile(email)
            : access.get(attempt.host).has(email))
        ) {
          if (!attempt.account && attempt.host !== forgeHost) return deny();
          const staff = await staffLogin({ email, sub: p.sub });
          if (!staff?.revision) return deny();
          staffRevision = staff.revision;
        }
        openSession({
          email,
          sub: p.sub,
          staffRevision,
          firstName: p.given_name,
          lastName: p.family_name,
        });
        return reply(
          200,
          attempt.join ? { ok: true, joined: true } : { ok: true },
        );
      }
      return error(404, "Brak strony.");
    }
  }
  return http.createServer(handle);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const list = (name) =>
    (process.env[name] || "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
  process.umask(0o077);
  const accounts = process.env.ACCOUNTS_KEY
    ? createAccounts({
        filename: "/accounts/account.sqlite",
        key: Buffer.from(process.env.ACCOUNTS_KEY, "hex"),
        clientId: process.env.GOOGLE_CLIENT_ID,
        secret: process.env.ACCOUNTS_GOOGLE_SECRET,
      })
    : undefined;
  accounts?.listen("/run/analytics/report.sock");
  const server = createSSO({
    accounts,
    clientId: process.env.GOOGLE_CLIENT_ID,
    owner: process.env.SSO_OWNER_EMAIL?.trim().toLowerCase(),
    forge: list("SSO_FORGE_EMAILS"),
    atlas: list("SSO_ATLAS_EMAILS"),
  });
  const socket = "/run/sso/login.sock";
  if (fs.lstatSync(socket, { throwIfNoEntry: false })?.isSocket())
    fs.unlinkSync(socket);
  server.listen(socket);
}
