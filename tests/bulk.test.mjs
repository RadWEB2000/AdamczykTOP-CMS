import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture } from "./fixture.mjs";
import { questions, resolveFaq } from "../src/faqSearch.ts";

const { server, root, dir } = fixture(4321);
after(() => server.close());
const base = "http://127.0.0.1:4321";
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
const bulk = async (action, list) =>
  send("faq", {
    action,
    questions: list,
    revision: (await state()).faq.revision,
  });
const entries = (docs) => docs.map(({ id, revision }) => ({ id, revision }));

test("Strony: archiwizacja kilku treści, przywrócenie i trwałe usunięcie", async () => {
  const before = await state();
  const pages = before.docs.filter((d) => d.type === "pages").slice(0, 2);
  assert.equal(pages.length, 2);
  const stale = entries(pages);
  stale[1].revision = "x";
  assert.equal(
    (await send("blog", { action: "archive", entries: stale })).status,
    409,
  );
  assert.ok(fs.existsSync(path.join(root, pages[0].id)));

  const raw = fs.readFileSync(path.join(root, pages[0].id), "utf8");
  const done = await send("blog", {
    action: "archive",
    entries: entries(pages),
  });
  assert.equal(done.count, 2);
  const now = await state();
  assert.ok(!now.docs.some((d) => pages.some((p) => p.id === d.id)));
  assert.ok(now.targets.some((t) => t.id === pages[0].id));
  const { key } = now.log.find((x) => x.id === pages[0].id);
  assert.equal((await send("restore", { key })).status, 200);
  assert.equal(fs.readFileSync(path.join(root, pages[0].id), "utf8"), raw);

  const [page] = (await state()).docs.filter((d) => d.id === pages[0].id);
  const request = { action: "delete", entries: entries([page]) };
  assert.equal((await send("blog", request)).status, 400);
  assert.equal(
    (await send("blog", { ...request, confirmDelete: true })).status,
    200,
  );
  // Quick edit still works on posts only.
  const other = (await state()).docs.find((d) => d.type === "pages");
  const quick = { action: "quick", entries: entries([other]), fields: {} };
  assert.equal((await send("blog", quick)).status, 409);
});

test("Pytania: archiwum ukrywa je w treściach, a usunięcie czyści odwołania", async () => {
  const before = await state();
  const doc = before.docs.find(
    (d) =>
      d.type === "blog" &&
      d.data.faq?.length > 1 &&
      d.data.faq.every((f) => f.q),
  );
  const chosen = doc.data.faq.map(({ q }) => ({ lang: doc.lang, q }));
  const find = async () => (await state()).docs.find((d) => d.id === doc.id);

  // Nothing changes when one of the questions is wrong.
  const wrong = [chosen[0], { lang: doc.lang, q: "Nie ma takiego?" }];
  assert.equal((await bulk("archive", wrong)).status, 409);
  assert.deepEqual((await find()).data.faq, doc.data.faq);

  assert.equal((await bulk("archive", chosen)).status, 200);
  const archived = await state();
  const linked = (await find()).data.faq;
  assert.ok(linked.every((f) => f.id));
  assert.equal(linked.length, doc.data.faq.length);
  assert.deepEqual(resolveFaq(archived, linked, doc.lang), []);
  assert.ok(
    !questions(archived, doc.lang).some((x) => x.q === doc.data.faq[0].q),
  );
  assert.equal((await find()).body, doc.body);

  const ids = linked.map(({ id }) => ({ id }));
  assert.equal((await bulk("restore", ids)).status, 200);
  assert.deepEqual(resolveFaq(await state(), linked, doc.lang), doc.data.faq);

  assert.equal((await bulk("delete", [ids[0]])).status, 200);
  assert.deepEqual((await find()).data.faq, linked.slice(1));
  assert.equal((await bulk("delete", ids.slice(1))).status, 200);
  assert.equal((await find()).data.faq, undefined);
  assert.deepEqual((await state()).faq.list, before.faq.list);
});

test("Pytanie z różnymi odpowiedziami w treściach nie trafia do archiwum", async () => {
  const [a, b] = (await state()).docs.filter(
    (d) => d.type === "blog" && d.lang === "pl",
  );
  for (const [doc, answer] of [
    [a, "Raz."],
    [b, "Dwa."],
  ])
    assert.equal(
      (
        await send("document", {
          ...doc,
          data: { ...doc.data, faq: [{ q: "Wspólne pytanie?", a: answer }] },
        })
      ).status,
      200,
    );
  const item = [{ lang: "pl", q: "Wspólne pytanie?" }];
  assert.equal((await bulk("archive", item)).status, 409);
  assert.equal((await bulk("delete", item)).documents, 2);
});

test("Media: ochrona używanych plików, archiwum i przywracanie", async () => {
  const media = async (action, ids, more) =>
    send("media", { action, ids, ...more });
  const { media: list } = await state();
  const used = list.find((m) => m.usedIn);
  const [first, second] = list.filter((m) => !m.usedIn);
  const file = (id) => path.join(root, id);
  const bytes = fs.readFileSync(file(first.id));

  // One used image stops the whole operation.
  assert.equal((await media("archive", [first.id, used.id])).status, 409);
  assert.ok(fs.existsSync(file(first.id)));
  assert.equal((await media("archive", ["../x.webp"])).status, 409);

  assert.equal((await media("archive", [first.id, second.id])).status, 200);
  assert.ok(!fs.existsSync(file(first.id)));
  assert.equal((await state()).archivedMedia.length, 2);
  const url = "/api/image?id=" + encodeURIComponent(first.id);
  assert.equal((await fetch(base + url)).status, 404);
  assert.equal((await fetch(base + url + "&archive=1")).status, 200);
  assert.equal((await media("restore", [first.id])).status, 200);
  assert.deepEqual(fs.readFileSync(file(first.id)), bytes);

  // The same name with other content does not replace the archived file.
  const archived = path.join(dir, "history", second.id);
  const old = fs.readFileSync(archived);
  fs.writeFileSync(file(second.id), bytes);
  assert.equal((await media("archive", [second.id])).status, 200);
  assert.deepEqual(fs.readFileSync(archived), old);
  assert.equal((await state()).archivedMedia.length, 2);

  const all = (await state()).archivedMedia.map((m) => m.id);
  assert.equal((await media("delete", all, { archived: true })).status, 400);
  const sure = { archived: true, confirmDelete: true };
  assert.equal((await media("delete", all, sure)).status, 200);
  assert.deepEqual((await state()).archivedMedia, []);
});

test("Obraz z wpisu jest chroniony, a przywracany wpis musi mieć swoje obrazy", async () => {
  const { media: list, docs } = await state();
  const image = list.find((m) => !m.usedIn);
  const doc = docs.find((d) => d.type === "blog");
  const cover = "../../../" + image.id;
  const saved = await send("document", {
    ...doc,
    data: { ...doc.data, cover },
  });
  assert.equal(saved.status, 200);
  const used = (await state()).media.find((m) => m.id === image.id);
  assert.deepEqual(used.usedIn, [doc.id]);
  const removal = { ids: [image.id], confirmDelete: true };
  assert.equal(
    (await send("media", { action: "delete", ...removal })).status,
    409,
  );

  const entry = entries([{ id: doc.id, revision: saved.revision }]);
  assert.equal(
    (await send("blog", { action: "archive", entries: entry })).status,
    200,
  );
  assert.equal(
    (await send("media", { action: "archive", ids: [image.id] })).status,
    200,
  );
  const { key } = (await state()).log.find((x) => x.id === doc.id);
  assert.equal((await send("restore", { key })).status, 409);
  assert.equal(
    (await send("media", { action: "restore", ids: [image.id] })).status,
    200,
  );
  assert.equal((await send("restore", { key })).status, 200);
});
