import fs from "node:fs";
import { createCMS } from "./index.mjs";

// Only the authenticated reverse proxy can reach this socket.
const socket = "/run/cms/editor.sock";
process.umask(0o077);
if (fs.lstatSync(socket, { throwIfNoEntry: false })?.isSocket())
  fs.unlinkSync(socket);
createCMS("/site/src", "/history", null, "https://nexus.adamczyk.top")
  .listen(socket);
