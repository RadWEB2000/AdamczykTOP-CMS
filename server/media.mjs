import fs from "node:fs";
import path from "node:path";
import { fail, hash, local, mediaList, unlocked } from "./site.mjs";

const folder = "assets/images/";
const source = /\.(md|mdx|json|ts|tsx|js|mjs|astro|css)$/;
// Open Graph images are matched by their address in social-images.json,
// so the pattern over the whole folder is not a use of every file.
const addressed = new Set(["cms"]);

function sources(root) {
  const found = [];
  (function walk(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, f.name);
      if (f.isDirectory()) walk(file);
      else if (f.isFile() && source.test(f.name))
        found.push({
          file: path.relative(root, file).split(path.sep).join("/"),
          text: fs.readFileSync(file, "utf8"),
        });
    }
  })(root);
  return found;
}

/** Media with the files that refer to them, so nothing in use is removed. */
export function mediaWithUse(root) {
  const files = sources(root);
  const globs = new Map();
  for (const { file, text } of files)
    if (!file.startsWith("content/"))
      for (const [, dir] of text.matchAll(
        /(?:assets\/images|@img)\/([\w/-]+)\/\*/g,
      ))
        if (!addressed.has(dir)) globs.set(dir, file);
  return mediaList(root).map((media) => {
    const name = media.id.slice(folder.length);
    const names = [...new Set([name, encodeURI(name)])];
    const usedIn = files
      .filter(({ text }) => names.some((n) => text.includes(n)))
      .map(({ file }) => file);
    for (const [dir, file] of globs)
      if (name.startsWith(dir + "/") && !usedIn.includes(file))
        usedIn.push(file);
    return usedIn.length ? { ...media, usedIn } : media;
  });
}

/** Archived files keep their folders inside the history directory. */
export const mediaArchive = (history) =>
  fs.existsSync(path.join(history, "assets")) ? mediaList(history) : [];

// The site and the history can be on different volumes, so a rename may fail.
function move(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
  unlocked(() => fs.unlinkSync(from));
}
const digest = (file) => hash(fs.readFileSync(file));

function freeName(history, id) {
  const { dir, name, ext } = path.posix.parse(id);
  for (let n = 2; ; n++) {
    const next = dir + "/" + name + "-" + n + ext;
    if (!fs.existsSync(local(history, next))) return next;
  }
}

export function mediaAction(root, history, input) {
  const { action, ids, archived } = input;
  if (
    !["archive", "restore", "delete"].includes(action) ||
    !Array.isArray(ids) ||
    !ids.length ||
    new Set(ids).size !== ids.length ||
    (action === "delete" && input.confirmDelete !== true)
  )
    fail("Nieprawidłowa operacja na mediach.");
  const inArchive = action === "restore" || (action === "delete" && archived);
  const known = new Map(
    (inArchive ? mediaArchive(history) : mediaWithUse(root)).map((m) => [
      m.id,
      m,
    ]),
  );
  // Validate the entire selection before touching the first file.
  for (const id of ids) {
    const media = known.get(id);
    if (!media) fail("Nie znaleziono pliku. Odśwież panel.", 409);
    if (media.usedIn)
      fail(
        "Obraz " + media.name + " jest używany w: " + media.usedIn[0] + ".",
        409,
      );
    if (action === "restore" && fs.existsSync(local(root, id)))
      fail("W bibliotece jest już plik " + media.name + ".", 409);
  }
  for (const id of ids) {
    const file = local(inArchive ? history : root, id);
    if (action === "delete") unlocked(() => fs.unlinkSync(file));
    else if (action === "restore") move(file, local(root, id));
    else {
      const target = local(history, id);
      if (!fs.existsSync(target)) move(file, target);
      else if (digest(file) === digest(target))
        unlocked(() => fs.unlinkSync(file));
      else move(file, local(history, freeName(history, id)));
    }
  }
  return { count: ids.length };
}

/** A restored version must not point to images that are gone. */
export function checkImages(root, text) {
  for (const [match] of text.matchAll(
    /assets\/images\/[^"'()<>\r\n]+?\.(?:webp|png|jpe?g|avif|gif|svg)/gi,
  )) {
    let id = match;
    try {
      id = decodeURI(match);
    } catch {
      // The name contains a literal percent sign.
    }
    if (![id, match].some((name) => fs.existsSync(path.join(root, name))))
      fail(
        "Ta wersja używa obrazu, którego nie ma w bibliotece: " +
          id.slice(folder.length) +
          ". Przywróć go w Media → Archiwum.",
        409,
      );
  }
}
