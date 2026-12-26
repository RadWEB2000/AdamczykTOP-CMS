import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fail, hash } from "./site.mjs";

const status = z.enum(["todo", "doing", "done"]);
const task = z.strictObject({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(6000),
  status,
  due: z.union([z.literal(""), z.iso.date()]),
  important: z.boolean(),
});
const id = z.uuid();
const command = z.discriminatedUnion("op", [
  z.object({ op: z.literal("create"), task }),
  z.object({ op: z.literal("edit"), id, task }),
  z.object({ op: z.literal("move"), id, status, before: id.optional() }),
  z.object({ op: z.literal("delete"), id }),
]);

// Each update reads and writes synchronously. A stale tab cannot overwrite a newer board.
export function tasks(input, raw, write) {
  const revision = raw === null ? null : hash(raw);
  const items =
    raw === null ? [] : z.array(task.extend({ id })).parse(JSON.parse(raw));
  if (input?.op === "read") return { revision, items };
  const parsed = command.safeParse(input);
  if (!parsed.success) fail("Sprawdź tytuł, termin i status zadania.");
  if (input.revision !== revision)
    fail(
      "Tablica zmieniła się w innej karcie. Odśwież ją przed kolejnym zapisem.",
      409,
    );
  const cmd = parsed.data;
  if (cmd.op === "create") {
    items.push({ ...cmd.task, id: randomUUID() });
  } else {
    const index = items.findIndex((t) => t.id === cmd.id);
    if (index < 0) fail("Nie znaleziono zadania.", 404);
    const [previous] = items.splice(index, 1);
    if (cmd.op === "edit") {
      items.splice(
        previous.status === cmd.task.status ? index : items.length,
        0,
        { ...cmd.task, id: cmd.id },
      );
    } else if (cmd.op === "move") {
      const position = cmd.before
        ? items.findIndex((t) => t.id === cmd.before && t.status === cmd.status)
        : items.length;
      if (position < 0) fail("Nieprawidłowa pozycja zadania.");
      items.splice(position, 0, { ...previous, status: cmd.status });
    }
  }
  const next = JSON.stringify(items);
  if (next !== raw) write(next);
  return { revision: hash(next), items };
}
