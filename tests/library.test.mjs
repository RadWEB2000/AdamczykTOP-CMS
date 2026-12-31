import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture } from "./fixture.mjs";
import {
  questions,
  searchQuestions,
  suggestQuestions,
} from "../src/faqSearch.ts";

const { server, root } = fixture(4320);
after(() => server.close());
const base = "http://127.0.0.1:4320";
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
const none = { pl: "", en: "", es: "" };
const faq = async (action, question, more) =>
  send("faq", {
    action,
    question,
    revision: (await state()).faq.revision,
    ...more,
  });
const opinion = async (action, more) =>
  send("testimonial", {
    action,
    revision: (await state()).testimonials.revision,
    ...more,
  });
const undo = async (id) =>
  send("restore", { key: (await state()).log.find((x) => x.id === id).key });

test("Pytanie z treści staje się wspólne, a poprawka i usunięcie pilnują użyć", async () => {
  const before = await state();
  const doc = before.docs.find(
    (d) =>
      d.type === "blog" &&
      d.lang === "pl" &&
      d.data.faq?.length > 1 &&
      d.data.faq.every((f) => f.q),
  );
  const [{ q, a }] = doc.data.faq;
  const data = { q: { ...none, pl: q }, a: { ...none, pl: a } };
  const saved = await faq("save", { id: null, data });
  assert.equal(saved.status, 200);
  const linked = (await state()).docs.find((d) => d.id === doc.id);
  assert.deepEqual(linked.data.faq, [
    { id: saved.entry },
    ...doc.data.faq.slice(1),
  ]);
  assert.equal(linked.body, doc.body);
  assert.deepEqual({ ...linked.data, faq: 0 }, { ...doc.data, faq: 0 });

  assert.equal((await faq("save", { id: null, data })).status, 409);
  assert.equal((await faq("delete", { id: saved.entry })).status, 409);
  // Removing the base file version would leave the post without its question.
  assert.equal((await undo("data/faq.json")).status, 409);
  const missing = await send("document", {
    ...linked,
    data: { ...linked.data, faq: [{ id: "nie-ma" }] },
  });
  assert.equal(missing.status, 409);
  const stale = await faq("save", { id: saved.entry, data }, { revision: "x" });
  assert.equal(stale.status, 409);

  assert.equal((await undo(doc.id)).status, 200);
  assert.equal((await faq("delete", { id: saved.entry })).status, 200);
  assert.deepEqual((await state()).faq.list, before.faq.list);
  // The old document version points to a question that was deleted.
  assert.equal((await undo(doc.id)).status, 409);
});

test("Otwarty dokument nie zmienia się przy dodawaniu pytania do bazy", async () => {
  const doc = (await state()).docs.find((d) => d.data.faq?.[0]?.q);
  const [{ q, a }] = doc.data.faq;
  const file = path.join(root, doc.id);
  const raw = fs.readFileSync(file, "utf8");
  const data = {
    q: { ...none, [doc.lang]: q },
    a: { ...none, [doc.lang]: a },
  };
  const saved = await faq("save", { id: null, data }, { except: doc.id });
  assert.equal(saved.status, 200);
  assert.equal(fs.readFileSync(file, "utf8"), raw);
  assert.equal((await faq("delete", { id: saved.entry })).status, 200);
  const half = { q: { ...none, en: "Question?" }, a: none };
  assert.equal((await faq("save", { id: null, data: half })).status, 400);
});

test("Opinie: zapis, wybór dla stron i usunięcie", async () => {
  const { testimonials, targets } = await state();
  assert.equal(testimonials.list.length, 5);
  const data = {
    relationship: "client",
    name: "Łucja Żak",
    company: "Sklep",
    text: { ...none, pl: "Dobra współpraca." },
    excerpt: none,
  };
  const save = (id, extra) =>
    opinion("save", { testimonial: { id, data: { ...data, ...extra } } });
  assert.equal((await save(null, { name: "" })).status, 400);
  assert.equal((await save(null, { text: none })).status, 400);
  assert.equal(
    (await save(null, { photo: "../assets/images/brak.webp" })).status,
    400,
  );
  assert.equal((await save(null)).status, 200);
  assert.equal((await state()).testimonials.list.at(-1).id, "lucja-zak");

  const choose = (pages, chosen) => opinion("choose", { pages, chosen });
  const service = targets.find((t) => t.label === "Usługa" && t.lang === "pl");
  const other = targets.find((t) => t.label === "Miasto");
  assert.ok(service.testimonials && !other.testimonials);
  assert.equal((await choose([other.id], ["lucja-zak"])).status, 400);
  assert.equal((await choose(["home/pl"], ["nie-ma"])).status, 400);
  assert.equal(
    (await choose(["home/pl", "home/en"], ["lucja-zak", "klient"])).status,
    200,
  );
  assert.equal((await choose([service.id], ["lucja-zak"])).status, 200);
  assert.deepEqual((await state()).testimonials.pages, {
    "/": ["lucja-zak", "klient"],
    "/en": ["lucja-zak", "klient"],
    [service.url]: ["lucja-zak"],
  });
  assert.equal(
    (await opinion("delete", { testimonial: { id: "lucja-zak" } })).status,
    200,
  );
  assert.deepEqual((await state()).testimonials.pages, {
    "/": ["klient"],
    "/en": ["klient"],
  });
  assert.equal((await choose(["home/pl", "home/en"], null)).status, 200);
  assert.deepEqual((await state()).testimonials.pages, {});
});

test("Wyszukiwarka i podpowiedzi rozumieją odmianę, literówki i temat", async () => {
  const data = await state();
  const list = questions(data, "pl");
  const first = (q) => searchQuestions(list, q)[0]?.q;
  assert.match(first("migracja"), /migracj/);
  assert.match(first("migracij"), /migracj/);
  assert.match(first("wizytowki google"), /wizyt/);
  assert.deepEqual(searchQuestions(list, "xyzabc"), []);
  const doc = data.docs.find(
    (d) => d.data.translationKey === "schema-ai-search",
  );
  const rest = list.filter((x) => !doc.data.faq.some((f) => f.q === x.q));
  const hints = suggestQuestions(rest, doc);
  assert.ok(hints.length && hints.length <= 4);
  assert.deepEqual(
    suggestQuestions(rest, { title: "", data: {}, body: "" }),
    [],
  );
});
