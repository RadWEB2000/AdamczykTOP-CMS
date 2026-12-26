import test from "node:test";
import assert from "node:assert/strict";
import { tasks } from "../server/tasks.mjs";
const task = {
  title: "Tekst",
  description: "",
  important: false,
  status: "todo",
  due: "",
};
test("Kolejność zadań, przenoszenie między kolumnami i konflikt wersji", () => {
  let raw = null;
  const send = (input) => tasks(input, raw, (next) => (raw = next));
  const first = send({ op: "create", task, revision: null });
  const second = send({
    op: "create",
    task: { ...task, title: "Korekta" },
    revision: first.revision,
  });
  const [a, b] = second.items;
  assert.throws(
    () => send({ op: "delete", id: a.id, revision: first.revision }),
    { status: 409 },
  );
  const third = send({
    op: "move",
    id: b.id,
    status: "todo",
    before: a.id,
    revision: second.revision,
  });
  assert.deepEqual(third.items, [b, a]);
  const fourth = send({
    op: "move",
    id: b.id,
    status: "done",
    revision: third.revision,
  });
  assert.deepEqual(send({ op: "read" }).items, [a, { ...b, status: "done" }]);
  assert.throws(() =>
    send({
      op: "move",
      id: b.id,
      status: "done",
      before: a.id,
      revision: fourth.revision,
    }),
  );
  assert.deepEqual(send({ op: "read" }), fourth);
});
test("Nieprawidłowy tytuł, termin i status nie zmieniają tablicy", () => {
  for (const bad of [
    { title: "   " },
    { status: "other" },
    { due: "2026-02-31" },
  ]) {
    assert.throws(
      () =>
        tasks(
          { op: "create", task: { ...task, ...bad }, revision: null },
          null,
          () => assert.fail(),
        ),
      { status: 400 },
    );
  }
});
