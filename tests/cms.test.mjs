import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture } from "./fixture.mjs";
import {
  local,
  documentText,
  siteCatalog,
  listDocuments,
} from "../server/site.mjs";
const { server, root } = fixture(4313);
after(() => server.close());
const base = "http://127.0.0.1:4313";
const get = async () => await (await fetch(base + "/api/state")).json();
const post = (op, token, content) =>
  fetch(base + "/api/" + op, {
    method: "POST",
    headers: { origin: base, "x-cms-token": token },
    body: JSON.stringify(content),
  });

test("Aktualne dokumenty są zgodne z edytorem", () => {
  const catalog = siteCatalog(root).catalog();
  const docs = listDocuments(root, catalog);
  assert.ok(docs.length > 0);
  for (const d of docs) {
    const raw = fs.readFileSync(local(root, d.id), "utf8");
    const result = documentText(root, catalog, d, raw);
    if (raw.includes("# DUMMY")) assert.ok(result.includes("# DUMMY"));
    assert.ok(result.replaceAll("\r\n", "\n").includes(d.body.trim()));
    if (raw.includes("\r\n")) assert.ok(result.includes("\r\n"));
  }
});
test("Pola SEO dokumentów mają ograniczoną liczbę i długość fraz", () => {
  const catalog = siteCatalog(root).catalog();
  const doc = listDocuments(root, catalog).find((d) => d.type === "blog");
  const raw = fs.readFileSync(local(root, doc.id), "utf8");
  const write = (fields) =>
    documentText(
      root,
      catalog,
      {
        ...doc,
        data: { ...doc.data, ...fields },
      },
      raw,
    );
  assert.match(
    write({ seoKeywords: ["nowa strona"], pillarContent: true }),
    /pillarContent: true/,
  );
  for (const seoKeywords of [[" "], ["a".repeat(101)], Array(6).fill("seo")]) {
    assert.throws(() => write({ seoKeywords }), /seoKeywords/);
  }
  assert.throws(() => write({ pillarContent: "true" }), /pillarContent/);
});
test("Obca strona i nieprawidłowy adres nie mogą zapisać treści", async () => {
  const { token } = await get();
  assert.equal((await post("document", "bad", {})).status, 403);
  assert.equal(
    (await post("document", token, { id: "content/blog/pl/../../folder.md" }))
      .status,
    400,
  );
  assert.equal(
    (
      await post("document", token, {
        id: "content/blog/pl/wiedza.md",
        data: {},
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await post("section", token, {
        id: "menu/pl",
        changes: { "pl.items.1.href": "https://test.example" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await post("document", token, {
        id: "content/pages/pl/nie-istnieje.md",
        revision: null,
      })
    ).status,
    400,
  );
});
test("Konflikt wersji i odzyskanie identycznego źródła", async () => {
  const state = await get();
  const info = state.docs.find((d) => d.type === "blog");
  const dest = path.join(root, info.id);
  const original = fs.readFileSync(dest);
  const payload = { ...info, body: "## Zmieniono", clearExample: true };
  assert.equal((await post("document", state.token, payload)).status, 200);
  assert.equal((await post("document", state.token, payload)).status, 409);
  assert.ok(!fs.readFileSync(dest, "utf8").includes("# DUMMY"));
  const [entry] = (await get()).log;
  assert.equal(
    (await post("restore", state.token, { key: entry.key })).status,
    200,
  );
  assert.deepEqual(fs.readFileSync(dest), original);
});
test("Tłumaczenia nie nadpisują innej wersji", async () => {
  const state = await get();
  const doc = state.docs.find((d) => d.type === "blog" && d.lang === "pl");
  const copy = { ...doc, id: "content/blog/pl/inny-adres.md", revision: null };
  assert.equal((await post("document", state.token, copy)).status, 409);
});
test("Zapis tekstu z apostrofem i nowym wierszem nie zmienia pozostałych pól TS", async () => {
  const state = await get();
  const section = state.sections.find((x) => x.id === "home/en");
  const invalid = await post("section", state.token, {
    ...section,
    changes: { "en.hero.eyebrow": "${demo}" },
  });
  assert.equal(invalid.status, 400);
  const value = 'Let\'s go\n"demo" — ąę';
  assert.equal(
    (
      await post("section", state.token, {
        ...section,
        changes: { "en.hero.eyebrow": value },
      })
    ).status,
    200,
  );
  const after = (await get()).sections.find((x) => x.id === section.id);
  assert.deepEqual(
    after.fields,
    section.fields.map((f) =>
      f.key === "en.hero.eyebrow" ? { ...f, value } : f,
    ),
  );
});
test("Obrazy są przetwarzane do WebP i można je podpiąć do dokumentu", async () => {
  const { token } = await get();
  const file = fs.readFileSync(
    path.join(root, "assets/images/me/suit-05.webp"),
  );
  const send = (bytes) =>
    fetch(base + "/api/upload?name=test.png", {
      method: "POST",
      headers: { origin: base, "x-cms-token": token },
      body: bytes,
    });
  assert.equal((await send("nieobraz")).status, 400);
  const { id } = await (await send(file)).json();
  assert.match(id, /^assets\/images\/cms\/test-.+\.webp$/);
  const result = await post("document", token, {
    id: "content/blog/es/prueba.md",
    revision: null,
    body: "## Texto",
    data: {
      title: "Título",
      description: "Descripción",
      date: "2026-01-03",
      category: "news",
      translationKey: "test-image",
      cover: "../../../" + id,
    },
  });
  assert.equal(result.status, 200);
});
test("Każda strona witryny ma typ treści i nie dubluje adresu", async () => {
  const { targets, sections } = await get();
  const url = (group, address) =>
    assert.ok(
      targets.some((t) => t.group === group && t.url === address),
      address,
    );
  url("services", "/uslugi/audyt/seo");
  url("industries", "/specjalizacje/branze/medycyna");
  url("industries", "/en/expertise/business-types/ecommerce");
  url("technologies", "/es/especialidades/tecnologias/astro");
  url("locations", "/specjalizacje/lokalizacje/polska/lodz");
  url("locations", "/es/especialidades/ubicaciones/polonia/varsovia");
  url("locations", "/specjalizacje/lokalizacje/polska/wojewodztwo-mazowieckie");
  url("locations", "/en/expertise/locations/usa/new-york-state");
  for (const lang of ["pl", "en", "es"])
    assert.equal(
      targets.filter((t) => t.label === "Region" && t.lang === lang).length,
      64,
    );
  url("pages", "/kontakt");
  url("taxonomies", "/uslugi/audyt");
  url("taxonomies", "/specjalizacje/branze");
  url("taxonomies", "/blog/wiedza");
  assert.ok(
    !targets.some((t) => t.url === "/en/expertise/technologies/shoper"),
  );
  assert.equal(new Set(targets.map((t) => t.url)).size, targets.length);
  for (const t of targets.filter((t) => t.section))
    assert.ok(
      sections.some((s) => s.id === t.section),
      t.section,
    );
});
test("Stronę miasta można opisać, ale nie zapisać bez artykułu", async () => {
  const { token } = await get();
  const page = {
    id: "content/pages/pl/specjalizacje/lokalizacje/polska/lodz.md",
    revision: null,
    data: { lede: "Wprowadzenie" },
  };
  assert.equal(
    (await post("document", token, { ...page, body: "" })).status,
    400,
  );
  assert.equal(
    (await post("document", token, { ...page, body: "## SEO w Łodzi" })).status,
    200,
  );
  const doc = (await get()).docs.find((d) => d.id === page.id);
  assert.equal(doc.group, "locations");
  assert.equal(doc.title, "Łódź");
});
test("Dzielnica powstaje tylko pod miastem, z nazwą i treścią", async () => {
  const { token, targets } = await get();
  const city = targets.find((t) => t.url.endsWith("/polska/warszawa"));
  assert.equal(city.region, "Mazowieckie");
  assert.equal(
    targets.find((t) => t.id === city.parent).url,
    "/specjalizacje/lokalizacje/polska",
  );
  const dir = city.id.slice(0, -3);
  const save = async (id, title, body = "## Tekst") =>
    (
      await post("document", token, {
        id,
        revision: null,
        body,
        data: title ? { title } : { lede: "Opis" },
      })
    ).status;
  assert.equal(await save(dir + "/mokotow.md"), 400);
  assert.equal(await save(dir + "/mokotow.md", "Mokotów", ""), 400);
  assert.equal(await save(dir + "/zly--adres.md", "Mokotów"), 400);
  assert.equal(await save(dir + "/mokotow/sluzew.md", "Służew"), 400);
  assert.equal(await save(city.id, "Inna nazwa"), 400);
  assert.equal(await save(dir + "/mokotow.md", "Mokotów"), 200);
  assert.equal(await save(dir + "/mokotow.md", "Mokotów"), 409);
  const doc = (await get()).docs.find((d) => d.id === dir + "/mokotow.md");
  assert.equal(doc.label, "Dzielnica");
  assert.equal(doc.parent, city.id);
  assert.equal(doc.url, city.url + "/mokotow");
});

test("Open Graph sprawdza media, wersję i historię przypisania", async () => {
  const { token, social } = await get();
  const id = "home/pl";
  const save = (image, revision = social.revision) =>
    post("social", token, { id, image, revision });
  assert.equal((await save("assets/images/cms/missing.webp")).status, 400);
  assert.equal((await save("assets/images/cms/../bad.webp")).status, 400);
  const photo = "assets/images/cms/test-og.webp";
  fs.mkdirSync(path.dirname(local(root, photo)), { recursive: true });
  fs.copyFileSync(
    local(root, "assets/images/me/suit-05.webp"),
    local(root, photo),
  );
  assert.equal((await save(photo)).status, 200);
  assert.equal((await save(null)).status, 409);
  const { social: updated, log } = await get();
  assert.equal(updated.images["/"], photo);
  assert.equal((await post("restore", token, { key: log[0].key })).status, 200);
  assert.deepEqual((await get()).social, social);
});
