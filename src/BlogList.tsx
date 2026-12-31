import { useState, type ReactNode } from "react";
import { Save, Globe2, AlertTriangle } from "lucide-react";
import { Modal, Paginate } from "./parts";
import {
  BulkBar,
  BulkButtons,
  BulkDocs,
  ownDoc,
  toggled,
  type DocRow,
  type Operation,
} from "./bulk";
import { type Action, type Doc, languages } from "./model";
import "./blogList.css";

export type RowControls = {
  checked: boolean;
  /** Powód, dla którego wiersza nie można zaznaczyć. */
  locked?: string;
  toggle: () => void;
  edit?: () => void;
};
const entry = ({ id, revision }: Doc) => ({ id, revision });

/** Lista treści z zaznaczaniem; wpisy mają też szybką edycję. */
export function BlogList({
  rows,
  posts,
  act,
  render,
}: {
  rows: DocRow[];
  posts: boolean;
  act: Action;
  render: (row: DocRow, controls: RowControls) => ReactNode;
}) {
  const [selected, setSelected] = useState(new Set<string>());
  const [quick, setQuick] = useState<DocRow>();
  const [bulk, setBulk] = useState<Operation>();
  const free = rows.filter(ownDoc);
  const chosen = free.filter((r) => selected.has(r.doc.id));
  function done() {
    setSelected(new Set());
    setQuick(undefined);
    setBulk(undefined);
  }
  return (
    <>
      <Paginate items={rows}>
        {(slice) => (
          <>
            <BulkBar
              slice={slice.filter(ownDoc).map((r) => r.doc.id)}
              all={free.map((r) => r.doc.id)}
              selected={selected}
              select={setSelected}
              hint={
                posts
                  ? "Dotyczy wersji językowej przy tytule"
                  : free.length
                    ? "Możesz zaznaczyć strony z własną treścią"
                    : "Te strony korzystają tylko z szablonu lub Tekstów strony, więc nie ma tu treści do usunięcia"
              }
            >
              <BulkButtons actions={["archive", "delete"]} run={setBulk} />
            </BulkBar>
            {slice.map((row) =>
              render(row, {
                checked: selected.has(row.doc.id),
                locked: ownDoc(row)
                  ? undefined
                  : row.doc.section
                    ? "Stała strona witryny. Zmienisz jej teksty, ale nie można jej usunąć"
                    : "Strona korzysta tylko z szablonu",
                toggle: () => setSelected(toggled(selected, row.doc.id)),
                edit: posts ? () => setQuick(row) : undefined,
              }),
            )}
          </>
        )}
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
        <BulkDocs
          rows={chosen}
          posts={posts}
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

function fieldsOf(doc: Doc) {
  return {
    date: doc.data.date || "",
    draft: !!doc.data.draft,
    slug: doc.slug,
    metaTitle: doc.data.metaTitle || "",
    description: doc.data.description || "",
  };
}
function QuickPost({ row, act, close, done }: DialogProps & { row: DocRow }) {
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
