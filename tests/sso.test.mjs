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
async function setup(t, team, staffLogin = async () => null, activate, syncStaff = async () => {}) {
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
