import { tasks } from "./tasks.mjs";
import { createReports } from "./report-sync.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, randomBytes } from "node:crypto";
import sharp from "sharp";
import {
  hash,
  local,
  fail,
  siteCatalog,
  listDocuments,
  mediaList,
  documentText,
  quickPost,
  ensureTranslationFree,
  replaceFields,
} from "./site.mjs";

const project = path.resolve(import.meta.dirname, "..");
const socialFile = "data/social-images.json";
const read = (file) =>
  fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
const digest = (raw) => (raw === null ? null : hash(raw));
const types = {
  ".html": "text/html; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".avif": "image/avif",
};
function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(temp, text, { flag: "wx" });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
export function createCMS(source, history, port, publicOrigin = null) {
  const root = fs.realpathSync(source);
  const token = randomBytes(32).toString("hex");
  const hosts = publicOrigin
    ? [new URL(publicOrigin).host]
    : ["localhost:" + port, "127.0.0.1:" + port];
  const histories = () =>
    fs.existsSync(history)
      ? fs
          .readdirSync(history)
          .filter((x) => /^\d+-[a-f0-9-]+\.json$/.test(x))
          .sort()
          .reverse()
      : [];
  const version = (name) => JSON.parse(read(local(history, name)));
  function recordChange(id, title, action, before, after, previousId) {
    const time = Date.now();
    const key = time + "-" + randomUUID() + ".json";
    write(
      local(history, key),
      JSON.stringify({ id, title, action, time, before, after, previousId }),
    );
    return key;
  }
  function change(id, revision, next, action, title, target = id) {
    const file = local(root, id);
    const old = read(file);
    if (digest(old) !== revision)
      fail(
        "Plik zmienił się poza edytorem. Skopiuj swoje zmiany i odśwież panel.",
        409,
      );
    const move = id !== target;
    if (!move && old === next) return { id, revision };
    const dest = local(root, target);
    if (move && (old === null || next === null || fs.existsSync(dest)))
      fail("Adres jest zajęty. Wybierz inny adres wpisu.", 409);
    const after = digest(next);
    const key = recordChange(
      target,
      title,
      action,
      old,
      after,
      move ? id : undefined,
    );
    try {
      if (move) {
        const fd = fs.openSync(dest, "wx");
        try {
          try {
            fs.writeFileSync(fd, next);
          } finally {
            fs.closeSync(fd);
          }
          fs.unlinkSync(file);
        } catch (error) {
          fs.unlinkSync(dest);
          throw error;
        }
      } else if (next === null) fs.unlinkSync(file);
      else write(file, next);
    } catch (error) {
      fs.unlinkSync(local(history, key));
      throw error;
    }
    return { id: target, revision: after };
  }
  function blogAction(input, catalog) {
    const { action, entries } = input;
    if (
      !["quick", "archive", "delete"].includes(action) ||
      !Array.isArray(entries) ||
      !entries.length ||
      (action === "quick" && entries.length !== 1) ||
      (action === "delete" && input.confirmDelete !== true)
    )
      fail("Nieprawidłowa operacja na wpisach.");
    const posts = new Map(
      listDocuments(root, catalog)
        .filter((d) => d.type === "blog")
        .map((d) => [d.id, d]),
    );
    // Validate the entire selection before changing the first file.
    const selected = entries.map((entry) => {
      const doc = posts.get(entry?.id);
      if (!doc || doc.revision !== entry.revision)
        fail("Wpis został zmieniony lub usunięty. Odśwież listę.", 409);
      posts.delete(doc.id);
      const file = local(root, doc.id);
      const raw = read(file);
      if (digest(raw) !== doc.revision) fail("Odśwież listę wpisów.", 409);
      return { doc, file, raw };
    });
    if (action === "quick") {
      const { doc, raw } = selected[0];
      const next = quickPost(root, catalog, doc, raw, input.fields);
      return change(
        doc.id,
        doc.revision,
        next.raw,
        doc.id === next.id ? "Szybka edycja" : "Zmiana adresu",
        doc.title,
        next.id,
      );
    }
    const records = [],
      removed = [];
    try {
      if (action === "archive") {
        for (const { doc, raw } of selected)
          records.push(
            recordChange(doc.id, doc.title, "Archiwizacja", raw, null),
          );
      }
      for (const post of selected) {
        if (digest(read(post.file)) !== post.doc.revision)
          fail("Odśwież listę wpisów.", 409);
        fs.unlinkSync(post.file);
        removed.push(post);
      }
    } catch (error) {
      for (const { file, raw } of removed)
        fs.writeFileSync(file, raw, { flag: "wx" });
      for (const key of records) fs.unlinkSync(local(history, key));
      throw error;
    }
    return { count: removed.length };
  }
  function api(route, input) {
    if (route === "/api/state") {
      const social = read(local(root, socialFile));
      const catalog = siteCatalog(root).catalog();
      const log = histories()
        .slice(0, 120)
        .map((key) => {
          const { id, title, action, time, after, previousId } = version(key);
          return {
            key,
            id,
            title,
            action,
            time,
            restorable:
              digest(read(local(root, id))) === after &&
              (!previousId || !fs.existsSync(local(root, previousId))),
          };
        });
      return {
        token,
        social: {
          images: JSON.parse(social || "{}"),
          revision: digest(social),
        },
        docs: listDocuments(root, catalog),
        sections: catalog.sections,
        targets: catalog.targets,
        media: mediaList(root),
        log,
      };
    }
    const { id, revision } = input;
    if (route === "/api/restore") {
      if (!histories().includes(input.key)) fail("Brak wersji");
      const { id, title, before, after, previousId } = version(input.key);
      if (
        id !== socialFile &&
        !/^content\/(blog|pages|case-studies)\/.+\.md$/.test(id) &&
        !siteCatalog(root)
          .catalog()
          .sections.some((s) => s.file === id)
      )
        fail("Nie można przywrócić pliku");
      if (id.startsWith("content/blog/") && before)
        ensureTranslationFree(root, siteCatalog(root).catalog(), before, id);
      return change(id, after, before, "Przywrócenie", title, previousId);
    }
    const repo = siteCatalog(root),
      catalog = repo.catalog();
    if (route === "/api/blog") return blogAction(input, catalog);
    if (route === "/api/social") {
      const page =
        catalog.targets.find((t) => t.id === id) ||
        listDocuments(root, catalog).find(
          (t) => t.id === id && t.type !== "blog",
        );
      if (!page?.url?.startsWith("/")) fail("Wybierz stronę witryny.");
      const images = JSON.parse(read(local(root, socialFile)) || "{}");
      const url = page.url.replace(/\/$/, "") || "/";
      if (input.image === null) delete images[url];
      else {
        if (
          typeof input.image !== "string" ||
          !/^assets\/images\/cms\/[a-z0-9-]+\.webp$/.test(input.image) ||
          !fs.existsSync(local(root, input.image))
        )
          fail("Wybierz grafikę z generatora.");
        images[url] = input.image;
      }
      return change(
        socialFile,
        revision,
        JSON.stringify(images, null, 2) + "\n",
        "Open Graph",
        page.title,
      );
    }
    if (route === "/api/section") {
      const section = catalog.sections.find((x) => x.id === id);
      if (!section) fail("Nie znaleziono sekcji");
      const raw = replaceFields(
        section,
        repo.source(section.file),
        input.changes,
      );
      return change(
        section.file,
        revision,
        raw,
        "Edycja",
        section.title + " · " + section.lang.toUpperCase(),
      );
    }
    if (route === "/api/document" || route === "/api/archive") {
      if (
        typeof id !== "string" ||
        !/^content\/(blog|pages|case-studies)\/(pl|en|es)\/[a-z\d/-]+\.md$/.test(
          id,
        )
      )
        fail("Nieprawidłowy adres pliku");
      const current = read(local(root, id));
      if (current !== null && revision === null)
        fail("Plik już istnieje. Wybierz inny adres.", 409);
      const item = catalog.targets.find((x) => x.id === id);
      if (route === "/api/archive") {
        const original = listDocuments(root, catalog).find((d) => d.id === id);
        if (!original) fail("Brak dokumentu");
        return change(id, revision, null, "Archiwizacja", original.title);
      }
      const raw = documentText(root, catalog, input, current);
      return change(
        id,
        revision,
        raw,
        current === null ? "Utworzenie" : "Edycja",
        input.data.title || item?.title || id,
      );
    }
    fail("Brak operacji", 404);
  }
  const reportFile = (id) => local(history, "reports/" + id + ".json");
  const reports = createReports(
    (id) => JSON.parse(read(reportFile(id))),
    (id, data) => write(reportFile(id), JSON.stringify(data)),
  );
  const server = http.createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self' https://vault.adamczyk.top/auth/account/card; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    const json = (data, status = 200) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    try {
      if (
        !hosts.includes(req.headers.host) ||
        req.headers["sec-fetch-site"] === "cross-site"
      )
        fail("Niedozwolony adres panelu", 403);
      const url = new URL(req.url, "http://127.0.0.1"),
        route = url.pathname;
      if (req.method === "GET") {
        if (route === "/api/state") return json(api(route));
        if (route === "/api/image") {
          const id = url.searchParams.get("id");
          if (
            !id?.startsWith("assets/images/") ||
            !/\.(webp|png|jpe?g|avif|gif|svg)$/i.test(id)
          )
            fail("Brak obrazu", 404);
          const file = local(root, id);
          if (!fs.existsSync(file)) fail("Brak obrazu", 404);
          const width = url.searchParams.get("thumb") === "1" ? 420 : 1800;
          const buf = await sharp(file, { limitInputPixels: 40000000 })
            .resize({
              width,
              height: width,
              fit: "inside",
              withoutEnlargement: true,
            })
            .webp()
            .toBuffer();
          res.writeHead(200, {
            "Content-Type": "image/webp",
            "Cache-Control": "private,max-age=600",
          });
          return res.end(buf);
        }
        const asset = route === "/" ? "index.html" : route.slice(1);
        const file = local(path.join(project, "dist"), asset);
        const mime = types[path.extname(asset)];
        if (!mime || !fs.existsSync(file)) fail("Nie znaleziono pliku", 404);
        res.writeHead(200, { "Content-Type": mime });
        return res.end(fs.readFileSync(file));
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== (publicOrigin ?? "http://" + req.headers.host) ||
        req.headers["x-cms-token"] !== token
      )
        fail("Odśwież panel i spróbuj ponownie.", 403);
      let size = 0;
      const chunks = [];
      for await (const part of req) {
        size += part.length;
        if (size > (route === "/api/upload" ? 12000000 : 2000000))
          fail("Za duży plik lub treść", 413);
        chunks.push(part);
      }
      const body = Buffer.concat(chunks);
      if (route === "/api/upload") {
        const image = sharp(body, { limitInputPixels: 30000000 });
        const info = await image.metadata().catch(() => null);
        if (
          !info ||
          !["jpeg", "webp", "png", "avif", "heif"].includes(info.format)
        )
          fail("Wybierz obraz JPG, PNG, WebP lub AVIF do 12 MB i 30 Mpx.");
        const buf = await image
          .rotate()
          .resize({
            width: 2200,
            height: 2200,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 86 })
          .toBuffer();
        const name =
          (url.searchParams.get("name") || "")
            .replace(/\.[^.]*$/, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 48) || "foto";
        const id =
          "assets/images/cms/" + name + "-" + hash(buf).slice(0, 12) + ".webp";
        const dest = local(root, id);
        if (!fs.existsSync(dest)) write(dest, buf);
        return json({ id });
      }
      const input = JSON.parse(body.toString());
      if (route === "/api/tasks") {
        const file = local(history, "tasks.json");
        return json(tasks(input, read(file), (next) => write(file, next)));
      }
      if (route === "/api/reports") return json(await reports.request(input));
      return json(api(route, input));
    } catch (e) {
      if (!e.status) console.error(e.message);
      json(
        {
          error: e.status
            ? e.message
            : "Nie udało się przetworzyć danych. Sprawdź pliki strony oraz log aplikacji Nexus.",
        },
        e.status || 500,
      );
    }
  });
  server.once("listening", () => {
    const stop = reports.start();
    if (stop) server.once("close", stop);
  });
  return server;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const envFile = path.join(project, ".env");
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const port = Number(process.env.CMS_PORT || 4310);
  const root = path.resolve(
    process.env.CMS_SOURCE || path.join(project, "../website/src"),
  );
  const history = path.join(project, ".cms", hash(root).slice(0, 16));
  createCMS(root, history, port).listen(port, "127.0.0.1", () =>
    console.log("Nexus · Adamczyk.TOP · http://127.0.0.1:" + port),
  );
}
