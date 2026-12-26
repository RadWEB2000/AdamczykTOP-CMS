import { tasks } from "./tasks.mjs";
import { report } from "./reports.mjs";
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
  replaceFields,
} from "./site.mjs";

const project = path.resolve(import.meta.dirname, "..");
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
export function createCMS(source, history, port) {
  const root = fs.realpathSync(source);
  const token = randomBytes(32).toString("hex");
  const hosts = ["localhost:" + port, "127.0.0.1:" + port];
  const histories = () =>
    fs.existsSync(history)
      ? fs
          .readdirSync(history)
          .filter((x) => /^\d+-[a-f0-9-]+\.json$/.test(x))
          .sort()
          .reverse()
      : [];
  const version = (name) => JSON.parse(read(local(history, name)));
  function change(id, revision, next, action, title) {
    const file = local(root, id);
    const old = read(file);
    if (digest(old) !== revision)
      fail(
        "Plik zmienił się poza edytorem. Skopiuj swoje zmiany i odśwież panel.",
        409,
      );
    if (old === next) return { id, revision };
    const time = Date.now(),
      key = time + "-" + randomUUID() + ".json";
    const record = {
      id,
      title,
      action,
      time,
      before: old,
      after: digest(next),
    };
    write(local(history, key), JSON.stringify(record));
    if (next === null) fs.unlinkSync(file);
    else write(file, next);
    return { id, revision: record.after };
  }
  function api(route, input) {
    if (route === "/api/state") {
      const catalog = siteCatalog(root).catalog();
      const log = histories()
        .slice(0, 120)
        .map((key) => {
          const { id, title, action, time, after } = version(key);
          return {
            key,
            id,
            title,
            action,
            time,
            restorable: digest(read(local(root, id))) === after,
          };
        });
      return {
        token,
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
      const { id, title, before, after } = version(input.key);
      if (
        !/^content\/(blog|pages|case-studies)\/.+\.md$/.test(id) &&
        !siteCatalog(root)
          .catalog()
          .sections.some((s) => s.file === id)
      )
        fail("Nie można przywrócić pliku");
      return change(id, after, before, "Przywrócenie", title);
    }
    const repo = siteCatalog(root),
      catalog = repo.catalog();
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
  return http.createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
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
        fail("Tylko dostęp lokalny", 403);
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
        req.headers.origin !== "http://" + req.headers.host ||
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
      if (route === "/api/reports") {
        const file = (id) => local(history, "reports/" + id + ".json");
        return json(
          await report(
            input,
            (id) => JSON.parse(read(file(id))),
            (id, data) => write(file(id), JSON.stringify(data)),
          ),
        );
      }
      return json(api(route, input));
    } catch (e) {
      if (!e.status) console.error(e.message);
      json(
        {
          error: e.status
            ? e.message
            : "Nie udało się przetworzyć danych. Sprawdź pliki strony oraz log CMS.",
        },
        e.status || 500,
      );
    }
  });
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
    console.log("Adamczyk.TOP CMS · http://127.0.0.1:" + port),
  );
}
