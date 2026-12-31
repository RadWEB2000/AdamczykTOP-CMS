import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture } from "./fixture.mjs";

const { server, root } = fixture(4317);
after(() => server.close());
const base = "http://127.0.0.1:4317";
const state = async () => await (await fetch(base + "/api/state")).json();
const send = (token, content, route = "blog") =>
  fetch(base + "/api/" + route, {
    method: "POST",
    headers: { origin: base, "x-cms-token": token },
    body: JSON.stringify(content),
  });
const entry = ({ id, revision }) => ({ id, revision });
const read = (id) => fs.readFileSync(path.join(root, id), "utf8");
const exists = (id) => fs.existsSync(path.join(root, id));
const blog = (d) => d.type === "blog" && d.lang === "pl";

test("Szybka edycja zachowuje treść i tłumaczenia, zmiana adresu jest odwracalna", async () => {
  const { token, docs } = await state();
  const post = docs.find(
    (d) => blog(d) && d.data.translationKey === "new-website",
  );
  const other = docs.find((d) => blog(d) && d.id !== post.id);
  const old = read(post.id),
    taken = read(other.id);
  const fields = {
    date: "2025-01-03",
    slug: "szybki-test",
    draft: true,
    metaTitle: "Nowy tytuł SEO",
    description: "Nowy opis",
  };
  const edit = (overrides = {}) =>
    send(token, {
      action: "quick",
      entries: [entry(post)],
      fields: { ...fields, ...overrides },
    });
  assert.equal((await edit({ slug: other.slug })).status, 409);
  assert.equal((await edit({ slug: "../x" })).status, 400);
  assert.equal((await edit({ slug: "wiedza" })).status, 400);
  assert.equal((await edit({ title: "Pole niedozwolone" })).status, 400);
  assert.equal((await edit({ date: "2026-02-31" })).status, 400);
  assert.equal(read(other.id), taken);
  assert.equal(read(post.id), old);
  assert.equal((await edit()).status, 200);
  assert.equal((await edit()).status, 409);
  const next = await state();
  const changed = next.docs.find((d) => d.slug === fields.slug);
  assert.equal(changed.body, post.body);
  assert.equal(changed.data.translationKey, post.data.translationKey);
  assert.equal(changed.data.title, post.data.title);
  assert.equal(changed.data.metaTitle, fields.metaTitle);
  assert.equal(changed.data.draft, true);
  assert.equal(changed.data.date, fields.date);
  assert.equal(changed.example, post.example);
  assert.equal(exists(post.id), false);
  assert.equal(
    (await send(token, { key: next.log[0].key }, "restore")).status,
    200,
  );
  assert.equal(read(post.id), old);
  assert.equal(exists(changed.id), false);
});

test("Archiwizacja i usuwanie sprawdzają wszystkie wersje przed zmianami", async () => {
  const { token, docs } = await state();
  const selected = docs.filter(blog).slice(0, 2);
  const entries = selected.map(entry);
  const original = selected.map((d) => read(d.id));
  const op = (action, items = entries, confirmDelete = false) =>
    send(token, { action, entries: items, confirmDelete });
  assert.equal(
    (await op("archive", [entries[0], { ...entries[1], revision: "stara" }]))
      .status,
    409,
  );
  assert.equal((await op("delete", entries)).status, 400);
  assert.equal((await op("archive", [entries[0], entries[0]])).status, 409);
  assert.equal(
    (await op("archive", [{ ...entries[0], id: "content/blog/pl/brak.md" }]))
      .status,
    409,
  );
  assert.deepEqual(
    selected.map((d) => read(d.id)),
    original,
  );
  assert.equal((await op("archive")).status, 200);
  assert.ok(selected.every((d) => !exists(d.id)));
  const { log } = await state();
  for (const post of selected) {
    const archived = log.find(
      (rec) => rec.id === post.id && rec.action === "Archiwizacja",
    );
    assert.equal(
      (await send(token, { key: archived.key }, "restore")).status,
      200,
    );
  }
  assert.deepEqual(
    selected.map((d) => read(d.id)),
    original,
  );
  const count = (await state()).log.length;
  assert.equal((await op("delete", entries, true)).status, 200);
  assert.ok(selected.every((d) => !exists(d.id)));
  assert.equal((await state()).log.length, count);
});
