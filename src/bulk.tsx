import { useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import { Modal } from "./parts";
import type { Action, Doc, Versions } from "./model";
import "./blogList.css";

/** Pasek zaznaczania nad listą. Nieaktywne elementy nie trafiają do `all`. */
export function BulkBar({
  slice,
  all,
  selected,
  select,
  label = "Zaznacz stronę",
  hint,
  children,
}: {
  slice: string[];
  all: string[];
  selected: Set<string>;
  select: (keys: Set<string>) => void;
  label?: string;
  hint: string;
  children: ReactNode;
}) {
  const count = slice.filter((key) => selected.has(key)).length;
  const total = all.filter((key) => selected.has(key)).length;
  return (
    <div className={"bulkBar" + (total ? " hasSelection" : "")}>
      <label>
        <input
          type="checkbox"
          ref={(el) => {
            if (el) el.indeterminate = count > 0 && count < slice.length;
          }}
          disabled={!slice.length}
          checked={slice.length > 0 && count === slice.length}
          onChange={(e) => {
            const next = new Set(selected);
            for (const key of slice)
              if (e.target.checked) next.add(key);
              else next.delete(key);
            select(next);
          }}
        />
        {label}
      </label>
      {total > 0 ? (
        <>
          <b>Wybrano {total}</b>
          {all.length > slice.length && total < all.length && (
            <button
              type="button"
              className="textlink"
              onClick={() => select(new Set(all))}
            >
              Zaznacz wszystkie ({all.length})
            </button>
          )}
          <button
            type="button"
            className="icon clearPosts"
            title="Wyczyść zaznaczenie"
            onClick={() => select(new Set())}
          >
            <X />
          </button>
          <div className="bulkButtons">{children}</div>
        </>
      ) : (
        <span>{hint}</span>
      )}
    </div>
  );
}
export const toggled = (keys: Set<string>, key: string) => {
  const next = new Set(keys);
  if (!next.delete(key)) next.add(key);
  return next;
};

export type Operation = "archive" | "restore" | "delete";
const operations = {
  archive: { label: "Archiwizuj", Icon: Archive },
  restore: { label: "Przywróć", Icon: ArchiveRestore },
  delete: { label: "Usuń", Icon: Trash2 },
};
export function BulkButtons({
  actions,
  run,
}: {
  actions: Operation[];
  run: (action: Operation) => void;
}) {
  return actions.map((action) => {
    const { label, Icon } = operations[action];
    return (
      <button
        type="button"
        key={action}
        className={"btn" + (action === "delete" ? " danger" : "")}
        onClick={() => run(action)}
      >
        <Icon />
        {label}
      </button>
    );
  });
}

export type BulkItem = {
  key: string;
  tag?: string;
  title: string;
  note?: string;
};
/** Potwierdzenie z listą wybranych elementów. */
export function BulkConfirm({
  action,
  title,
  note,
  items,
  permanent = action === "delete",
  children,
  submit,
  close,
}: {
  action: Operation;
  title: string;
  note: string;
  items: BulkItem[];
  permanent?: boolean;
  children?: (busy: boolean) => ReactNode;
  submit: () => Promise<unknown>;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { label, Icon } = operations[action];
  const remove = action === "delete";
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="bulkConfirm">
        <small className={remove ? "deleteNote" : ""}>{note}</small>
        {children?.(busy)}
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              {item.tag && <b>{item.tag}</b>}
              <span>
                {item.title}
                {item.note && <small>{item.note}</small>}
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
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await submit();
              } catch (e) {
                setError((e as Error).message);
                setBusy(false);
              }
            }}
          >
            <Icon />
            {permanent ? "Usuń trwale" : label} ({items.length})
          </button>
        </div>
      </div>
    </Modal>
  );
}

export type DocRow = { doc: Doc; versions: Versions };
/** Strona bez własnego pliku ma tylko szablon, więc nie ma czego usuwać. */
export const ownDoc = ({ doc, versions }: DocRow) =>
  doc.revision ? doc : Object.values(versions).find((d) => d.revision);

export function BulkDocs({
  rows,
  posts,
  action,
  act,
  done,
  close,
}: {
  rows: DocRow[];
  posts: boolean;
  action: Operation;
  act: Action;
  done: () => void;
  close: () => void;
}) {
  const [include, all] = useState(false);
  const remove = action === "delete";
  const chosen = rows.map((row) => ownDoc(row)!);
  const versions = rows.flatMap((row) =>
    Object.values(row.versions).filter((d) => d.revision),
  );
  const docs = include ? versions : chosen;
  const what = posts ? "wpisy" : "treści stron";
  const kept = posts
    ? ""
    : " Strony wrócą do treści z szablonu, a dzielnice znikną z witryny.";
  return (
    <BulkConfirm
      action={action}
      title={(remove ? "Usunąć" : "Archiwizować") + " wybrane " + what + "?"}
      note={
        (remove
          ? "Nexus usunie pliki bez tworzenia kopii w historii. Tej operacji nie można cofnąć."
          : (posts ? "Wpisy znikną z listy." : "Pliki trafią do historii.") +
            " Możesz je przywrócić w Historii zmian.") + kept
      }
      items={docs.map((d) => ({
        key: d.id,
        tag: d.lang.toUpperCase(),
        title: d.title,
        note: d.url,
      }))}
      submit={async () => {
        await act(
          "blog",
          {
            action,
            entries: docs.map(({ id, revision }) => ({ id, revision })),
            confirmDelete: remove,
          },
          (remove ? "Usunięto " : "Zarchiwizowano ") +
            what +
            " (" +
            docs.length +
            ")",
        );
        done();
      }}
      close={close}
    >
      {(busy) =>
        versions.length > rows.length && (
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
        )
      }
    </BulkConfirm>
  );
}
