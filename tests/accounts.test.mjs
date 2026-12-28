import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { createAccounts } from "../server/accounts.mjs";

const user = { sub: "101", email: "a@example.org" },
  other = { sub: "202", email: "b@example.org" };
function setup(t) {
  const calls = [];
  const accounts = createAccounts({
    filename: ":memory:",
    key: randomBytes(32),
    clientId: "mock",
    secret: "mock",
    oauth: () => ({
      async getToken({ code, redirect_uri }) {
        assert.equal(redirect_uri, "https://vault.adamczyk.top");
        return {
          tokens: {
            access_token: "private-" + code,
            id_token: code,
            scope:
              "https://www.googleapis.com/auth/" +
              (code === "one" ? "webmasters" : "analytics") +
              ".readonly",
            refresh_token: "init-" + code,
          },
        };
      },
      async verifyIdToken({ idToken }) {
        return {
          getPayload: () => ({
            sub: idToken,
            email: idToken + "@example.com",
            email_verified: true,
          }),
        };
      },
      setCredentials(x) {
        this.credentials = x;
      },
      async getAccessToken() {
        return { token: this.credentials.access_token };
      },
    }),
    send: async (url, params) => {
      calls.push([url, params.headers.Authorization]);
      return {
        ok: true,
        json: async () =>
          url.endsWith("sites")
            ? {
                siteEntry: [
                  { siteUrl: "sc-domain:example.com" },
                  { siteUrl: "hidden", permissionLevel: "siteUnverifiedUser" },
                ],
              }
            : url.includes("accountSummaries")
              ? {
                  accountSummaries: [
                    {
                      displayName: "GA",
                      propertySummaries: [
                        { property: "properties/123", displayName: "Test" },
                      ],
                    },
                  ],
                }
              : url.includes("dataStreams") ? {dataStreams:[{webStreamData:{defaultUri:"https://example.org/"}}]} : { rows: [] },
      };
    },
  });
  t.after(() => accounts.close());
  return { accounts, calls };
}
test("Połączenie wskazanego adresu wymaga potwierdzenia tego konta przez Google", async (t) => {
  const { accounts } = setup(t);
  const params = { code:"one", services:["gsc"] };
  await assert.rejects(accounts.connect(user, {...params, expectedEmail:"other@example.com"}), /inne konto/);
  assert.deepEqual(accounts.list(user.sub), []);
  await accounts.connect(user, {...params, expectedEmail:"ONE@example.com"});
  assert.equal(accounts.list(user.sub).length, 1);
});
test("Osobne profile, walidacja kontaktów, zdjęcie i konflikt zapisu", async (t) => {
  const { accounts: a } = setup(t);
  const image = await sharp({
    create: { width: 10, height: 8, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  const data = {
    ...a.profile(user),
    firstName: "Kasia",
    lastName: "Żółć",
    bio: "SEO",
    emails: ["a@example.org", "b@example.org"],
    phones: ["+48 123 000 999", "123 000 888"],
    socials: ["https://example.com/k"],
    photo: "data:image/png;base64," + image.toString("base64"),
  };
  const saved = await a.save(user, data);
  assert.match(saved.photo, /^data:image\/webp/);
  assert.equal(a.profile(user).revision, 1);
  assert.equal(a.profile(other).firstName, "");
  assert.equal(a.profile(user).phones.length, 2);
  await assert.rejects(a.save(user, data), { status: 409 });
  await assert.rejects(
    a.save(user, { ...saved, socials: ["javascript:alert(1)"] }),
  );
  await assert.rejects(a.save(user, { ...saved, emails: ["broken"] }));
});
test("Połączenia z różnych kont są oddzielone według użytkownika i usługi", async (t) => {
  const { accounts: a, calls } = setup(t);
  const [first] = await a.connect(user, { code: "one", services: ["gsc"] });
  await a.connect(user, { code: "two", services: ["ga"] });
  const second = a.list(user.sub).find((x) => x.email.startsWith("two"));
  assert.equal(a.list(other.sub).length, 0);
  assert.doesNotMatch(JSON.stringify(a.list(user.sub)), /private-|init-/);
  await assert.rejects(
    a.query(other.sub, { id: first.id, service: "gsc", op: "list" }),
  );
  await assert.rejects(
    a.query(user.sub, { id: first.id, service: "ga", op: "list" }),
  );
  assert.equal(
    (await a.query(user.sub, { id: first.id, service: "gsc", op: "list" }))
      .length,
    1,
  );
  assert.equal(
    (await a.query(user.sub, { id: second.id, service: "ga", op: "list" }))[0]
      .id,
    "123",
  );
  assert.deepEqual(
    calls.map((c) => c[1]),
    ["Bearer private-one", "Bearer private-two"],
  );
  assert.deepEqual(await a.query(user.sub,{id:second.id,service:"ga",op:"streams",property:"123"}),["https://example.org/"]);
  await assert.rejects(a.query(user.sub,{id:second.id,service:"ga",op:"streams",property:"bogus"}));
  await a.connect(user, { code: "one", services: ["gsc"] });
  assert.equal(a.list(user.sub).length, 2);
  assert.throws(() => a.remove(other, first.id));
  a.remove(user, first.id);
  await assert.rejects(
    a.query(user.sub, { id: first.id, service: "gsc", op: "list" }),
  );
  assert.equal(a.list(user.sub).length, 1);
});
