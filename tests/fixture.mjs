import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createCMS } from "../server/index.mjs";
export function fixture(port) {
  const dir = path.resolve(".cms", "tests", randomUUID());
  const root = path.join(dir, "src");
  for (const part of [
    "content",
    "data/static/pages",
    "data/static/locations",
    "data/static/navigation.ts",
    "data/static/testimonials.ts",
    "data/static/case-studies.ts",
    "lib/configs/contact.js",
  ]) {
    fs.cpSync(path.resolve("../website/src", part), path.join(root, part), {
      recursive: true,
    });
  }
  fs.mkdirSync(path.join(root, "assets/images"), { recursive: true });
  for (const folder of fs.readdirSync("../website/src/assets/images")) {
    const src = path.resolve("../website/src/assets/images", folder);
    if (!fs.statSync(src).isDirectory()) continue;
    for (const file of fs.readdirSync(src)) {
      const dest = path.join(root, "assets/images", folder, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(src, file), dest);
    }
  }
  const server = createCMS(root, path.join(dir, "history"), port);
  server.listen(port, "127.0.0.1");
  return { dir, root, server };
}
