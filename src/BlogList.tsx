import { useState, type ReactNode } from "react";
import { Archive, Trash2, X, Save, Globe2, AlertTriangle } from "lucide-react";
import { Modal, Paginate } from "./parts";
import { type Action, type Doc, type Versions, languages } from "./model";
import "./blogList.css";

type Row = { doc: Doc; versions: Versions };
type Operation = "archive" | "delete";
export type RowControls = {
  checked: boolean;
  toggle: () => void;
  edit: () => void;
};
const entry = ({ id, revision }: Doc) => ({ id, revision });

export function BlogList({
  rows,
  act,
  render,
}: {
  rows: Row[];
  act: Action;
  render: (row: Row, controls: RowControls) => ReactNode;
}) {
  const [selected, setSelected] = useState(new Set<string>());
  const [quick, setQuick] = useState<Row>();
  const [bulk, setBulk] = useState<Operation>();
  const chosen = rows.filter((r) => selected.has(r.doc.id));
  function mark(items: Row[], checked: boolean) {
    const next = new Set(selected);
    for (const { doc } of items) {
      if (checked) next.add(doc.id);
      else next.delete(doc.id);
    }
    setSelected(next);
  }
  function done() {
    setSelected(new Set());
    setQuick(undefined);
    setBulk(undefined);
  }
  return (
    <>
      <Paginate items={rows}>
        {(slice) => {
          const count = slice.filter(({ doc }) => selected.has(doc.id)).length;
          return (
            <>
              <div
                className={"bulkBar" + (chosen.length ? " hasSelection" : "")}
              >
                <label>
                  <input
                    type="checkbox"
                    ref={(el) => {
                      if (el)
                        el.indeterminate = count > 0 && count < slice.length;
                    }}
                    checked={count === slice.length}
                    onChange={(e) => mark(slice, e.target.checked)}
                  />
                  Zaznacz stronę
                </label>
                {chosen.length > 0 ? (
                  <>
                    <b>Wybrano {chosen.length}</b>
                    {rows.length > slice.length &&
                      chosen.length < rows.length && (
                        <button
                          className="textlink"
                          onClick={() => mark(rows, true)}
                        >
                          Zaznacz wszystkie ({rows.length})
                        </button>
                      )}
                    <button
                      className="icon clearPosts"
                      title="Wyczyść zaznaczenie"
                      onClick={() => setSelected(new Set())}
                    >
                      <X />
                    </button>
                    <div className="bulkButtons">
                      <button
                        className="btn"
                        onClick={() => setBulk("archive")}
                      >
                        <Archive />
                        Archiwizuj
                      </button>
                      <button
                        className="btn danger"
                        onClick={() => setBulk("delete")}
                      >
                        <Trash2 />
                        Usuń
                      </button>
                    </div>
                  </>
                ) : (
                  <span>Dotyczy wersji językowej przy tytule</span>
                )}
              </div>
              {slice.map((row) =>
                render(row, {
                  checked: selected.has(row.doc.id),
                  toggle: () => mark([row], !selected.has(row.doc.id)),
                  edit: () => setQuick(row),
                }),
              )}
            </>
          );
        }}
      </Paginate>
      {quick && (
        <QuickPost
          row={quick}
          act={act}
          done={done}
          close={() => setQuick(undefined)}
        />
      )}
      {bulk && (
        <BulkPosts
          rows={chosen}
          action={bulk}
          act={act}
          done={done}
          close={() => setBulk(undefined)}
        />
      )}
    </>
  );
}

type DialogProps = { act: Action; done: () => void; close: () => void };

function BulkPosts({
  rows,
  action,
  act,
  close,
  done,
}: DialogProps & { rows: Row[]; action: Operation }) {
  const [include, all] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = action === "delete";
  const versions = rows.flatMap((row) => Object.values(row.versions));
  const posts = include ? versions : rows.map((r) => r.doc);
  async function submit() {
    setBusy(true);
    try {
      await act(
        "blog",
        { action, entries: posts.map(entry), confirmDelete: remove },
        (remove ? "Usunięto wpisy" : "Zarchiwizowano wpisy") +
          " (" +
          posts.length +
          ")",
      );
      done();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={remove ? "Usunąć wybrane wpisy?" : "Archiwizować wybrane wpisy?"}
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="bulkConfirm">
        <small className={remove ? "deleteNote" : ""}>
          {remove
            ? "Nexus usunie pliki bez tworzenia kopii w historii. Tej operacji nie można cofnąć."
            : "Wpisy znikną z listy. Możesz je przywrócić w Historii zmian."}
        </small>
        {versions.length > rows.length && (
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={include}
              onChange={(e) => all(e.target.checked)}
            />
            Uwzględnij też pozostałe tłumaczenia (+
            {versions.length - rows.length})
          </label>
        )}
        <ul>
          {posts.map((p) => (
            <li key={p.id}>
              <b>{p.lang.toUpperCase()}</b>
              <span>
                {p.title}
                <small>{p.url}</small>
              </span>
            </li>
          ))}
        </ul>
        {error && <div role="alert">{error}</div>}
        <div className="postActions">
          <button className="btn" disabled={busy} onClick={close}>
            Anuluj
          </button>
          <button
            className={"btn " + (remove ? "removePosts" : "primary")}
            disabled={busy}
            onClick={submit}
          >
            {remove ? <Trash2 /> : <Archive />}
            {remove ? "Usuń trwale" : "Archiwizuj"} ({posts.length})
          </button>
        </div>
      </div>
    </Modal>
  );
}

function fieldsOf(doc: Doc) {
  return {
    date: doc.data.date || "",
    draft: !!doc.data.draft,
    slug: doc.slug,
    metaTitle: doc.data.metaTitle || "",
    description: doc.data.description || "",
  };
}
function QuickPost({ row, act, close, done }: DialogProps & { row: Row }) {
  const [doc, choose] = useState(row.doc);
  const [fields, setFields] = useState(() => fieldsOf(doc));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(fields) !== JSON.stringify(fieldsOf(doc));
  const prefix = doc.url.slice(0, -doc.slug.length);
  const fallback = doc.title + " | Adamczyk.TOP";
  function canLeave() {
    return !busy && (!dirty || confirm("Odrzucić niezapisane zmiany?"));
  }
  function change(patch: Partial<typeof fields>) {
    setFields({ ...fields, ...patch });
    setError("");
  }
  async function submit() {
    setBusy(true);
    try {
      await act(
        "blog",
        { action: "quick", entries: [entry(doc)], fields },
        "Zapisano zmiany wpisu",
      );
      done();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Szybka edycja"
      close={() => {
        if (canLeave()) close();
      }}
    >
      <form
        className="quickPost"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && dirty) submit();
        }}
      >
        <div className="quickTitle">
          <b>{doc.title}</b>
          <div>
            {Object.values(row.versions).map((version) => (
              <button
                type="button"
                key={version.id}
                title={languages[version.lang]}
                aria-pressed={version.id === doc.id}
                onClick={() => {
                  if (version.id !== doc.id && canLeave()) {
                    choose(version);
                    setFields(fieldsOf(version));
                    setError("");
                  }
                }}
              >
                {version.lang.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <fieldset disabled={busy}>
          <div className="quickPair">
            <label>
              Data publikacji
              <input
                type="date"
                required
                value={fields.date}
                max={doc.data.updated}
                onChange={(e) => change({ date: e.target.value })}
              />
            </label>
            <label>
              Status
              <select
                value={fields.draft ? "draft" : "live"}
                onChange={(e) => change({ draft: e.target.value === "draft" })}
              >
                <option value="draft">Szkic</option>
                <option value="live">Opublikowany</option>
              </select>
            </label>
          </div>
          <label>
            Adres URL
            <span className="quickSlug">
              <Globe2 size={15} />
              {prefix}
              <input
                aria-label="Adres URL"
                value={fields.slug}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                maxLength={140}
                title="Małe litery bez polskich znaków, cyfry i myślniki"
                onChange={(e) => change({ slug: e.target.value })}
              />
            </span>
          </label>
          {fields.slug !== doc.slug && (
            <small className="urlWarning">
              <AlertTriangle size={15} />
              Zmiana adresu nie tworzy przekierowania ze starego URL.
            </small>
          )}
          <label>
            Tytuł SEO
            <input
              value={fields.metaTitle}
              placeholder={fallback}
              onChange={(e) => change({ metaTitle: e.target.value })}
            />
            <small>
              {(fields.metaTitle.trim() || fallback).length} / 65 znaków · Puste
              pole używa tytułu wpisu z nazwą witryny
            </small>
          </label>
          <label>
            Opis meta
            <textarea
              required
              rows={3}
              value={fields.description}
              onChange={(e) => change({ description: e.target.value })}
            />
            <small>{fields.description.trim().length} / 160 znaków</small>
          </label>
        </fieldset>
        <small>
          Zmiany będą widoczne na stronie po wdrożeniu. Data nie planuje
          automatycznej publikacji.
        </small>
        {error && <div role="alert">{error}</div>}
        <div className="postActions">
          <button type="button" className="btn" disabled={busy} onClick={close}>
            Anuluj
          </button>
          <button className="btn primary" disabled={!dirty || busy}>
            <Save /> {busy ? "Zapisywanie…" : "Zapisz zmiany"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
