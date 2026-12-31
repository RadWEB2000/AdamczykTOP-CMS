import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { createSSO } from "../server/sso.mjs";
import { createAccounts } from "../server/accounts.mjs";
import { randomBytes } from "node:crypto";

const clientId = "123456-example.apps.googleusercontent.com";
const owner = "owner@gmail.com";
const guest = "forge-only@gmail.com";
const vault = "vault.adamczyk.top",
  nexus = "nexus.adamczyk.top",
  forge = "forge.adamczyk.top",
  atlas = "atlas.adamczyk.top";
const check = { "x-forwarded-method": "GET", "x-forwarded-uri": "/" };
async function setup(t, team, staffLogin = async () => null, activate, syncStaff = async () => {}, activateStaff, passwords) {
  let now = Date.now();
  const client = {
    async verifyIdToken({ audience, idToken }) {
      assert.equal(audience, clientId);
      if (idToken === "invalid") throw Error("invalid");
      const claims = JSON.parse(idToken);
      return {
        getPayload: () => ({
          sub: "1234",
          email: owner,
          email_verified: true,
          exp: now / 1000 + 3600,
          aud: clientId,
          ...claims,
        }),
      };
    },
  };
  const accounts=createAccounts({filename:":memory:",key:randomBytes(32),clientId,secret:"test"});
  t.after(()=>accounts.close());
  const server = createSSO({
    syncStaff,
    staffLogin,
    activate,
    activateStaff,
    passwords,
    team,
    accounts,
    clientId,
    owner,
    forge: [guest],
    client,
    now: () => now,
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  function send(host, path = "/check", cookie = "", headers = {}, data) {
    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port: server.address().port,
          path,
          method: data ? "POST" : "GET",
          headers: {
            host,
            cookie,
            origin: "https://" + host,
            "content-type": "application/json",
            ...headers,
          },
        },
        (res) => {
          let body = "";
          res.on("data", (p) => (body += p));
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              location: res.headers.location,
              body,
              cookie: res.headers["set-cookie"]?.[0].split(";")[0],
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(data && JSON.stringify(data));
    });
  }
  async function login(path = "/auth/login", claims = {}, headers = {},invite) {
    const page = await send(vault, path);
    assert.equal(page.status, 200);
    assert.ok(!page.body.includes(owner));
    const nonce = page.body.match(/nonce:\s*"([\w-]+)"/)[1];
    const payload = {invite, credential: JSON.stringify({ nonce, ...claims }) };
    const submit = () =>
      send(vault, "/auth/google", page.cookie, headers, payload);
    return { ...(await submit()), submit };
  }
  const route = (loc) => new URL(loc).pathname + new URL(loc).search;
  const jump = (host) => send(host, "/check", "", check);
  const grant = async (start, sid) => send(vault, route(start.location), sid);
  const finish = (host, start, ticket) =>
    send(host, route(ticket.location), start.cookie);
  return {
    login,
    send,
    jump,
    grant,
    finish,
    route,
    advance: (ms) => (now += ms),
  };
}
test("Zaproszenie współpracownika wymaga zgodnego konta Google i nie otwiera pozostałych paneli", async t => {
  const code = "c".repeat(43), email = "seo@work.example";
  const claims = {email, sub: "employee-123", hd:"work.example"};
  let used = false;
  const identity = {revision:"staff-id", staff:true};
  const verify = async u => used && u.email === email ? identity : null;
  const activateStaff = async (u, token) => {
    if (used || token !== code || u.email !== email || u.sub !== claims.sub) return null;
    used = true;
    return identity;
  };
  const {login,send,grant,jump,finish} = await setup(t, undefined, verify, async () => null, undefined, activateStaff);
  const path = "/auth/login?join=staff";
  assert.match((await send(vault,path)).body, /Połącz konto pracownika/);
  for (const invalid of [{email_verified:false}, {email:"other@work.example"}, {hd:"wrong.example"}]) {
    assert.equal((await login(path,{...claims,...invalid},{},code)).status,403);
  }
  assert.equal((await login("/auth/login?join=1",claims,{},code)).status,403);
  assert.equal(used, false);
  const activated = await login(path,claims,{},code);
  assert.equal(JSON.parse(activated.body).joined,true);
  const start = await send(forge,"/auth/linked");
  const session = await finish(forge,start,await grant(start,activated.cookie));
  assert.equal((await send(forge,"/check",session.cookie,check)).status,204);
  assert.equal((await grant(await jump(nexus),activated.cookie)).status,200);
  assert.equal((await login(path,claims,{},code)).status,403);
});
test("Link klienta wymaga sprawdzonej tożsamości Google i daje dostęp do Forge",async t=>{
  const code="a".repeat(43), email="buyer@gmail.com";
  const member={revision:"test-id",client:true};
  const updates = [];
  const {login,send,jump,grant,finish}=await setup(t,undefined,async u=>u.email===email?member:null,
    async (u,c)=> u.email===email && c===code?member:null,
    async (u) => updates.push(u.email));
  const path="/auth/login?join=1";
  assert.equal((await login(path,{email,email_verified:false},{},code)).status,403);
  assert.equal((await login(path,{email:"wrong@gmail.com"},{},code)).status,403);
  assert.equal((await login(path,{email},{}, "bad")).status,403);
  const session=await login(path,{email},{},code);
  assert.equal(JSON.parse(session.body).joined,true);
  const start=await jump(forge),app=await finish(forge,start,await grant(start,session.cookie));
  assert.equal((await send(forge,"/check",app.cookie,check)).status,204);
  assert.equal((await send(forge,"/auth/account/summary",app.cookie)).status,200);
  assert.deepEqual(updates, []);
  assert.equal((await grant(await jump(nexus),session.cookie)).status,200);
});
test("Prywatny Gmail działa tylko w Forge i profilu do chwili zmiany przypisania", async (t) => {
  let revision = "first";
  const gmail = "staff@gmail.com";
  const {login,send,jump,grant,finish,route} = await setup(t, async () => ({groups:[]}),
    async ({email,sub}) => email === gmail && sub === "456" ? {revision} : null);
  const claims = {email:gmail,sub:"456"};
  assert.equal((await login(undefined,claims)).status,403);
  assert.equal((await login("/auth/login?account=1",{...claims,email_verified:false})).status,403);
  assert.equal((await login(route((await jump(atlas)).location),claims)).status,403);
  assert.equal((await login("/auth/login?account=1",claims)).status,200);
  const start = await jump(forge);
  const hubSession = await login(route(start.location),claims);
  assert.equal(hubSession.status,200);
  const app = await finish(forge,start,await grant(start,hubSession.cookie));
  assert.equal((await send(forge,"/check",app.cookie,check)).status,204);
  assert.equal((await send(vault,"/auth/account/team",hubSession.cookie)).status,200);
  assert.equal((await send(vault,"/auth/account/card",hubSession.cookie)).status,403);
  assert.equal((await grant(await jump(nexus),hubSession.cookie)).status,200);
  revision = "new";
  assert.equal((await send(forge,"/check",app.cookie,check)).status,401);
  assert.equal((await send(vault,"/auth/account/team",hubSession.cookie)).status,401);
});
test("Profil zespołu używa tożsamości SSO i aktualnych przypisań Forge", async (t) => {
  let allowed = true;
  const {send,login,jump,grant} = await setup(t, async (u) => {
    assert.equal(u.email, guest);
    assert.equal(u.sub, "456");
    return allowed ? {groups:[{emails:["team@example.org"]}]} : null;
  });
  const path = "/auth/account/team";
  assert.equal((await send(vault,path)).status,401);
  const session = await login("/auth/login?account=1",{email:guest,sub:"456"});
  assert.equal(session.status,200);
  assert.equal((await send(vault,"/auth/login?account=1",session.cookie)).location,"/auth/account");
  assert.match((await send(vault,path,session.cookie,{"x-sso-email":owner})).body,/team@example.org/);
  allowed = false;
  assert.equal((await send(vault,path,session.cookie)).body,"null");
  assert.equal((await grant(await jump(nexus),session.cookie)).status,200);
});
test("Profil jest przypisany do sesji, a kontakt nie nadaje uprawnień",async t=>{
  const updates = [];
  const {login,send,jump,grant,finish}=await setup(t, undefined, undefined, undefined,
    async (user, payload) => updates.push([user.sub, user.email, payload]));
  assert.equal((await send(vault,"/auth/account")).location,"/auth/login?account=1");
  assert.equal((await send(vault,"/auth/account/data")).status,401);
  const account=await login();
  assert.equal((await send(vault,"/auth/login?account=1",account.cookie)).location,"/auth/account");
  assert.equal((await send(vault,"/auth/account",account.cookie)).status,200);
  const profile=JSON.parse((await send(vault,"/auth/account/data",account.cookie)).body).profile;
  profile.firstName="Anna";profile.emails=["kontakt@example.org"];
  assert.equal((await send(vault,"/auth/account/save",account.cookie,{},profile)).status,403);
  assert.equal((await send(vault,"/auth/account/save",account.cookie,{"x-account":"1"},profile)).status,200);
  for(const host of [forge,atlas]){
    const start=await jump(host);
    const app=await finish(host,start,await grant(start,account.cookie));
    const summary=JSON.parse((await send(host,"/auth/account/summary",app.cookie)).body);
    assert.equal(summary.name,"Anna");
    assert.equal(summary.emails,undefined);
    assert.equal((await send(host,"/auth/account/data",app.cookie)).status,403);
  }
  assert.equal((await login(undefined,{email:"kontakt@example.org"})).status,403);
  const expected = ["1234", owner, {name:"Anna", photo:"", revision:1}];
  // Only the successful save and Forge boot should send this limited payload.
  assert.deepEqual(updates, [expected, expected]);
});
test("SSO: prywatny Nexus i niezależne sesje aplikacji, wspólne wylogowanie", async (t) => {
  const { login, send, jump, grant, finish } = await setup(t);
  assert.equal((await send(nexus)).status, 401);
  assert.match((await jump(nexus)).location, /^https:\/\/vault\.adamczyk\.top\/auth\/login\?state=/);
  assert.equal((await send(nexus, "/auth/login")).status, 404);
  const account = await login();
  assert.equal(account.status, 200);
  assert.match(
    account.headers["set-cookie"][0],
    /Secure; HttpOnly; SameSite=Lax/,
  );
  assert.doesNotMatch(account.headers["set-cookie"][0], /Domain=/i);
  assert.equal((await account.submit()).status, 401);
  const links = [];
  for (const host of [nexus, forge, atlas]) {
    assert.equal((await send(host, "/check", account.cookie)).status, 401);
    const start = await jump(host);
    const ticket = await grant(start, account.cookie);
    const app = await finish(host, start, ticket);
    assert.equal(app.location, "/");
    assert.notEqual(app.cookie, account.cookie);
    assert.equal((await finish(host, start, ticket)).status, 401);
    const result = await send(host, "/check", app.cookie);
    assert.equal(result.status, 204);
    assert.equal(result.headers["x-sso-email"], owner);
    links.push([host, app.cookie]);
  }
  assert.equal(
    (await send(atlas, "/auth/logout", links[2][1], {}, {})).status,
    303,
  );
  for (const [host, key] of links)
    assert.equal((await send(host, "/check", key)).status, 401);
  assert.equal((await grant(await jump(nexus), account.cookie)).status, 200);
});
test("SSO: klient tylko Forge nie ma dostępu do Nexus, Atlas ani Vault", async (t) => {
  const { login, send, jump, grant, finish, route } = await setup(t);
  assert.equal((await login(undefined, { email: guest })).status, 403);
  const start = await jump(forge);
  const g = await login(route(start.location), { email: guest });
  assert.equal(g.status, 200);
  assert.equal((await send(nexus, "/check", g.cookie)).status, 401);
  const cms = await jump(nexus);
  assert.equal((await grant(cms, g.cookie)).status, 200);
  assert.equal((await login(route(cms.location), { email: guest })).status, 403);
  const app = await finish(forge, start, await grant(start, g.cookie));
  assert.equal((await send(forge, "/check", app.cookie)).status, 204);
  const other = await jump(atlas);
  assert.equal(
    (await login(route(other.location), { email: guest })).status,
    403,
  );
  assert.equal((await jump("vault.adamczyk.top")).status, 403);
  assert.equal(
    (await send(nexus, "/check", "", { "x-sso-email": owner })).status,
    401,
  );
});
test("SSO: weryfikacja adresu, klienta, jednorazowego wyzwania i czasu", async (t) => {
  const { login, send, jump, grant, finish, advance } = await setup(t);
  assert.equal((await login(undefined, { email_verified: false })).status, 403);
  assert.equal(
    (await login(undefined, { email: "wrong@gmail.com" })).status,
    403,
  );
  for (const claims of [
    { aud: "other" },
    { nonce: "other" },
    { exp: 1 },
    { sub: "" },
  ])
    assert.equal((await login(undefined, claims)).status, 401);
  assert.equal(
    (await login(undefined, {}, { origin: "https://adamczyk.top" })).status,
    403,
  );
  const session = await login();
  const start = await jump(atlas);
  const ticket = await grant(start, session.cookie);
  assert.equal((await finish(atlas, await jump(atlas), ticket)).status, 401);
  advance(43200000);
  assert.equal((await grant(await jump(nexus), session.cookie)).status, 200);
});
test("SSO: konfiguracja jest obowiązkowa", () => {
  assert.throws(() => createSSO({ owner }));
  assert.throws(() => createSSO({ clientId }));
});
test("Hasło i kod otwierają tylko Forge i profil, także właścicielowi", async (t) => {
  let revision = "r1", down = false;
  const person = { account: owner, email: owner, sub: "1234", client: false };
  const passwords = {
    login: async ({ login, password, code }) => {
      if (down) throw Error("down");
      return login === "radek" && password === "correct" && code === "123456"
        ? { ...person, revision }
        : null;
    },
    state: async (s) => (s.revision === revision ? { ...person, revision } : null),
    setup: async ({ code }) => (code === "s".repeat(43) ? { email: owner, secret: "ABC" } : null),
    save: async ({ code, password }) =>
      code !== "s".repeat(43)
        ? null
        : password === "short"
          ? { error: "password" }
          : { ...person, revision, codes: ["AAAA-BBBB"] },
  };
  const { send, jump, finish, route, grant } = await setup(
    t, undefined, undefined, undefined, undefined, undefined, passwords,
  );
  const good = { login: "radek", password: "correct", code: "123456" };
  const submit = (page, data = good, headers = {}) =>
    send(vault, "/auth/password", page.cookie, headers, data);
  // The form belongs to Forge and the profile. Nexus and Atlas stay with Google.
  assert.match((await send(vault, "/auth/login")).body, /id="password" hidden/);
  for (const host of [nexus, atlas]) {
    const page = await send(vault, route((await jump(host)).location));
    assert.match(page.body, /id="password" hidden/);
    assert.equal((await submit(page)).status, 401);
  }
  assert.equal((await submit({ cookie: "" })).status, 401);
  const start = await jump(forge);
  const page = await send(vault, route(start.location));
  assert.doesNotMatch(page.body, /id="password" hidden/);
  assert.equal((await submit(page, good, { origin: "https://evil.example" })).status, 403);
  assert.equal((await submit(page, { ...good, login: 1 })).status, 400);
  assert.equal((await submit(page, { ...good, code: "x".repeat(300) })).status, 400);
  assert.equal((await submit(page, { ...good, code: "000000" })).status, 403);
  down = true;
  assert.equal((await submit(page)).status, 503);
  down = false;
  const signed = await submit(page);
  assert.equal(signed.status, 200);
  assert.equal((await submit(page)).status, 401);
  const session = await finish(forge, start, await grant(start, signed.cookie));
  const checked = await send(forge, "/check", session.cookie, check);
  assert.equal(checked.status, 204);
  assert.equal(checked.headers["x-sso-subject"], "1234");
  assert.equal((await send(vault, "/auth/account", signed.cookie)).status, 200);
  assert.equal((await send(vault, "/auth/account/card", signed.cookie)).status, 403);
  for (const host of [nexus, atlas])
    assert.equal((await grant(await jump(host), signed.cookie)).status, 200);
  revision = "r2";
  assert.equal((await send(forge, "/check", session.cookie, check)).status, 401);

  const save = { code: "s".repeat(43), login: "", password: "long enough", totp: "123456" };
  assert.equal((await send(vault, "/auth/password")).status, 200);
  assert.equal((await send(vault, "/auth/password/setup", "", {}, { code: "bad" })).status, 400);
  assert.equal((await send(vault, "/auth/password/setup", "", {}, { code: "x".repeat(43) })).status, 403);
  assert.equal((await send(vault, "/auth/password/save", "", {}, { ...save, password: "short" })).status, 422);
  const saved = await send(vault, "/auth/password/save", "", {}, save);
  assert.deepEqual(JSON.parse(saved.body), { ok: true, codes: ["AAAA-BBBB"] });
  assert.equal((await send(vault, "/auth/account", saved.cookie)).status, 200);
  assert.equal((await send(forge, "/auth/password/save", "", {}, save)).status, 404);
});
test("Hasło: limit prób z jednego adresu", async (t) => {
  const { send, jump, route, advance } = await setup(
    t, undefined, undefined, undefined, undefined, undefined, { login: async () => null },
  );
  const open = async () => send(vault, route((await jump(forge)).location));
  let page = await open();
  const submit = (ip) =>
    send(vault, "/auth/password", page.cookie, { "x-forwarded-for": ip }, { login: "a", password: "b", code: "c" });
  for (let i = 0; i < 20; i++) assert.equal((await submit("spoofed, 1.1.1.1")).status, 403);
  assert.equal((await submit("other, 1.1.1.1")).status, 429);
  assert.equal((await submit("2.2.2.2")).status, 403);
  advance(16 * 60_000);
  page = await open();
  assert.equal((await submit("1.1.1.1")).status, 403);
});
