import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture } from "./fixture.mjs";

const { server, root } = fixture(4319);
after(() => server.close());
const base = "http://127.0.0.1:4319";
const file = path.join(root, "data/authors.json");
const state = async () => await (await fetch(base + "/api/state")).json();
async function send(route, body) {
  const { token } = await state();
  const res = await fetch(base + "/api/" + route, {
    method: "POST",
    headers: { origin: base, "x-cms-token": token },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}
async function author(action, id, data, revision) {
  const { authors } = await state();
  return send("author", {
    action,
    revision: revision ?? authors.revision,
    author: { id, data },
  });
}
const same = { pl: "", en: "", es: "" };
const profile = {
  firstName: "Łucja",
  lastName: "Żak",
  role: { ...same, pl: "Redaktorka" },
  bio: { ...same, pl: "Bio" },
  links: {
    website: "",
    facebook: "",
    youtube: "",
    instagram: "",
    linkedin: "",
  },
};

test("Profil właściciela zachowuje identyfikator i status, konflikt nie nadpisuje pliku", async () => {
  const { authors } = await state();
  const { id, owner, ...data } = authors.list[0];
  assert.equal(owner, true);
  const next = { ...data, bio: { ...data.bio, pl: "Nowe bio" } };
  assert.equal((await author("save", id, next)).status, 200);
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(saved, [{ id, owner: true, ...next }]);
  assert.equal((await author("save", id, data, authors.revision)).status, 409);
  assert.equal(
    (await author("save", id, { ...next, lastName: "" })).status,
    400,
  );
  assert.equal((await author("delete", id)).status, 400);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), saved);
});
test("Nieprawidłowe dane profilu są odrzucane", async () => {
  const before = fs.readFileSync(file, "utf8");
  for (const change of [
    { firstName: " " },
    { owner: true },
    { photo: "../assets/images/me/brak.webp" },
    { photo: "../../../.env" },
    { links: { ...profile.links, website: "javascript:alert(1)" } },
    { links: { ...profile.links, website: "http://example.org" } },
    { bio: { pl: "x" } },
  ])
    assert.equal(
      (await author("save", null, { ...profile, ...change })).status,
      400,
      JSON.stringify(change),
    );
  assert.equal((await author("save", "obcy", profile)).status, 404);
  assert.equal(fs.readFileSync(file, "utf8"), before);
});
test("Autora z wpisami nie można usunąć ani cofnąć jego utworzenia", async () => {
  assert.equal((await author("save", null, profile)).status, 200);
  assert.equal((await author("save", null, profile)).status, 200);
  const { authors, docs, log } = await state();
  assert.deepEqual(
    authors.list.slice(1).map((a) => a.id),
    ["lucja-zak", "lucja-zak-2"],
  );
  assert.ok(authors.list.slice(1).every((a) => !a.owner));
  const post = docs.find((d) => d.type === "blog");
  const assign = async (value) => {
    const doc = (await state()).docs.find((d) => d.id === post.id);
    const data = { ...doc.data, author: value };
    if (!value) delete data.author;
    return send("document", { ...doc, data });
  };
  assert.equal((await assign("lucja-zak-2")).status, 200);
  assert.equal((await author("delete", "lucja-zak-2")).status, 409);
  const created = log.find((r) => r.id === "data/authors.json");
  assert.equal((await send("restore", { key: created.key })).status, 409);
  assert.equal((await assign()).status, 200);
  assert.equal((await author("delete", "lucja-zak-2")).status, 200);
  assert.deepEqual(
    (await state()).authors.list.map((a) => a.id),
    ["radoslaw-adamczyk", "lucja-zak"],
  );
});
