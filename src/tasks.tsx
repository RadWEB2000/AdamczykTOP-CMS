import { useEffect, useState, type DragEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Circle,
  CircleCheck,
  Clock3,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import { request, today, date } from "./model";
import { Filter, Modal } from "./parts";
import "./tasks.css";

const lanes = [
  { id: "todo", title: "Do zrobienia", icon: Circle },
  { id: "doing", title: "W toku", icon: Clock3 },
  { id: "done", title: "Gotowe", icon: CircleCheck },
] as const;
type Status = (typeof lanes)[number]["id"];
type Draft = {
  title: string;
  description: string;
  status: Status;
  due: string;
  important: boolean;
};
type Task = Draft & { id: string };
type Board = { revision: string | null; items: Task[] };
type Position = { status: Status; before?: string };

export function Tasks({ token }: { token: string }) {
  const [board, setBoard] = useState<Board>();
  const [busy, wait] = useState(true),
    [error, fail] = useState("");
  const [query, search] = useState(""),
    [filter, limit] = useState("all");
  const [draft, edit] = useState<Task>();
  const [drag, grab] = useState(""),
    [drop, mark] = useState<Position>();
  const items = board?.items || [],
    done = items.filter((t) => t.status === "done").length;
  const now = today();
  const overdue = (t: Task) => t.status !== "done" && t.due && t.due < now;
  const visible = items.filter(
    (t) =>
      (filter === "all" ||
        (filter === "important" ? t.important : overdue(t))) &&
      (t.title + " " + t.description)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function reset() {
    limit("all");
    search("");
  }
  async function send(command: { op: string; [key: string]: unknown }) {
    wait(true);
    fail("");
    try {
      const next: Board = await request("tasks", token, {
        revision: board?.revision,
        ...command,
      });
      setBoard(next);
      edit(undefined);
      if (command.op === "create") reset();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    send({ op: "read" });
  }, [token]);
  function create(status: Status) {
    edit({
      id: "",
      title: "",
      status,
      description: "",
      important: false,
      due: "",
    });
  }
  function move(id: string, position: Position) {
    if (!busy) send({ op: "move", id, ...position });
  }
  function target(e: DragEvent<HTMLElement>, status: Status): Position {
    const cards = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>("[data-task]"),
    );
    const before = cards.find((card) => {
      const box = card.getBoundingClientRect();
      return card.dataset.task !== drag && e.clientY < box.top + box.height / 2;
    });
    return { status, before: before?.dataset.task };
  }
  function release() {
    grab("");
    mark(undefined);
  }
  function close() {
    if (!busy) {
      edit(undefined);
      fail("");
    }
  }
  const alert = error && <p role="alert">{error}</p>;
  return (
    <>
      <div className="between wrap boardHeading">
        <div>
          <h1>Zadania</h1>
          {items.length ? (
            <div className="row">
              <progress value={done} max={items.length} />
              <small>
                Ukończono {done} z {items.length}
              </small>
            </div>
          ) : (
            <small>Tablica Kanban</small>
          )}
        </div>
        <button
          className="btn primary"
          disabled={!board || busy}
          onClick={() => create("todo")}
        >
          <Plus />
          Nowe zadanie
        </button>
      </div>
      <div className="tools boardTools">
        <Filter value={query} change={search} placeholder="Szukaj zadań…" />
        <select
          aria-label="Filtr zadań"
          value={filter}
          onChange={(e) => limit(e.target.value)}
        >
          <option value="all">Wszystkie zadania</option>
          <option value="important">Ważne</option>
          <option value="late">Po terminie</option>
        </select>
        <button
          className="icon"
          title="Odśwież tablicę"
          disabled={busy}
          onClick={() => send({ op: "read" })}
        >
          <RefreshCw />
        </button>
      </div>
      {!draft && alert}
      {!board && busy && <p>Wczytywanie zadań…</p>}
      {board && (
        <div className="board" aria-busy={busy}>
          {lanes.map(({ id, title, icon: Icon }, i) => {
            const cards = visible.filter((t) => t.status === id),
              active = drop?.status === id;
            return (
              <section
                key={id}
                className={"lane " + id + (active ? " over" : "")}
                aria-label={title}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  mark(target(e, id));
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                    mark(undefined);
                }}
                onDrop={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  move(drag, target(e, id));
                  release();
                }}
              >
                <div className="between">
                  <h2>
                    <Icon size={18} />
                    {title}
                    <span>{cards.length}</span>
                  </h2>
                  <button
                    className="icon"
                    disabled={busy}
                    title={"Dodaj zadanie · " + title}
                    onClick={() => create(id)}
                  >
                    <Plus />
                  </button>
                </div>
                {cards.map((t) => (
                  <article
                    key={t.id}
                    data-task={t.id}
                    draggable={!busy}
                    className={
                      "panel taskCard" +
                      (drag === t.id ? " moving" : "") +
                      (active && drop.before === t.id ? " insertion" : "")
                    }
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", t.id);
                      grab(t.id);
                    }}
                    onDragEnd={release}
                  >
                    <button
                      className="taskTitle"
                      disabled={busy}
                      onClick={() => edit(t)}
                    >
                      <strong>
                        {t.important && (
                          <Star
                            size={15}
                            fill="currentColor"
                            aria-label="Ważne"
                          />
                        )}
                        {t.title}
                      </strong>
                      {t.description && <span>{t.description}</span>}
                    </button>
                    <div className="between wrap taskFoot">
                      {t.due ? (
                        <small className={overdue(t) ? "late" : ""}>
                          <CalendarDays size={14} />
                          {overdue(t) ? "Po terminie · " : ""}
                          {t.due === now ? "Dzisiaj" : date(t.due)}
                        </small>
                      ) : (
                        <span />
                      )}
                      <div>
                        {[lanes[i - 1], lanes[i + 1]].map(
                          (l) =>
                            l && (
                              <button
                                key={l.id}
                                disabled={busy}
                                className="icon"
                                title={"Przenieś do „" + l.title + "”"}
                                onClick={() => move(t.id, { status: l.id })}
                              >
                                {l.id === "done" ? (
                                  <Check />
                                ) : l === lanes[i - 1] ? (
                                  <ArrowLeft />
                                ) : (
                                  <ArrowRight />
                                )}
                              </button>
                            ),
                        )}
                      </div>
                    </div>
                  </article>
                ))}
                {!cards.length && (
                  <small className="laneEmpty">
                    {query || filter !== "all"
                      ? "Brak pasujących zadań"
                      : i === 0
                        ? "Zacznij od pierwszego zadania"
                        : i === 1
                          ? "Przenieś tutaj rozpoczęte zadania"
                          : "Tutaj trafią ukończone zadania"}
                  </small>
                )}
                <button
                  className={
                    "laneAdd" + (active && !drop.before ? " insertion" : "")
                  }
                  disabled={busy}
                  onClick={() => create(id)}
                >
                  <Plus size={16} />
                  Dodaj zadanie
                </button>
              </section>
            );
          })}
        </div>
      )}
      {draft && (
        <Modal
          title={draft.id ? "Edytuj zadanie" : "Nowe zadanie"}
          close={close}
        >
          <form
            className="taskForm"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              const { id, ...task } = draft;
              send({ op: id ? "edit" : "create", id, task });
            }}
          >
            <label>
              Tytuł zadania
              <input
                required
                autoFocus
                maxLength={160}
                value={draft.title}
                placeholder="Co jest do zrobienia?"
                onChange={(e) => edit({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Opis
              <textarea
                rows={4}
                maxLength={6000}
                value={draft.description}
                placeholder="Szczegóły, notatki lub linki"
                onChange={(e) =>
                  edit({ ...draft, description: e.target.value })
                }
              />
            </label>
            <div className="pair">
              <label>
                Status
                <select
                  value={draft.status}
                  onChange={(e) =>
                    edit({ ...draft, status: e.target.value as Status })
                  }
                >
                  {lanes.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Termin
                <input
                  type="date"
                  value={draft.due}
                  onChange={(e) => edit({ ...draft, due: e.target.value })}
                />
              </label>
            </div>
            <label className="priority">
              <input
                type="checkbox"
                checked={draft.important}
                onChange={(e) =>
                  edit({ ...draft, important: e.target.checked })
                }
              />
              Oznacz jako ważne
            </label>
            {alert}
            <div className="between wrap">
              {draft.id ? (
                <button
                  className="danger"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Usunąć zadanie „" + draft.title + "”?"))
                      send({ op: "delete", id: draft.id });
                  }}
                >
                  <Trash2 size={16} />
                  Usuń
                </button>
              ) : (
                <span />
              )}
              <div className="tools">
                <button
                  className="btn"
                  type="button"
                  disabled={busy}
                  onClick={close}
                >
                  Anuluj
                </button>
                <button
                  className="btn primary"
                  disabled={busy || !draft.title.trim()}
                >
                  {draft.id ? "Zapisz zmiany" : "Dodaj zadanie"}
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
