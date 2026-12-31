import { useState } from "react";
import { Check, ImagePlus } from "lucide-react";
import {
  BulkBar,
  BulkButtons,
  BulkConfirm,
  toggled,
  type Operation,
} from "./bulk";
import { type Action, type Media, type State, picture } from "./model";
import {
  Filter,
  FolderSelect,
  Modal,
  Paginate,
  UploadImage,
  folderName,
} from "./parts";
import "./library.css";

const kilobytes = (m: Media) => Math.ceil(m.size / 1024) + " KB";

/** Treści → Media */
export function MediaManager({ state, act }: { state: State; act: Action }) {
  const [folder, setFolder] = useState(""),
    [query, setQuery] = useState(""),
    [show, setShow] = useState(""),
    [error, setError] = useState("");
  const archive = show === "archive";
  const source = archive ? state.archivedMedia : state.media;
  const rows = source.filter(
    (m) =>
      (!folder || m.folder === folder) &&
      (show !== "free" || !m.usedIn) &&
      m.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="library">
      <div className="tools">
        <Filter value={query} change={setQuery} placeholder="Szukaj pliku…" />
        <FolderSelect media={source} value={folder} change={setFolder} />
        <select
          aria-label="Które obrazy"
          value={show}
          onChange={(e) => {
            setShow(e.target.value);
            setFolder("");
          }}
        >
          <option value="">Wszystkie obrazy</option>
          <option value="free">Nieużywane</option>
          <option value="archive">
            Archiwum ({state.archivedMedia.length})
          </option>
        </select>
        <UploadImage
          act={act}
          fail={setError}
          done={() => {
            setQuery("");
            setShow("");
            setFolder("cms");
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      <Images
        key={JSON.stringify([folder, query, show])}
        {...{ rows, archive, act }}
      />
    </div>
  );
}

function Images({
  rows,
  archive,
  act,
}: {
  rows: Media[];
  archive: boolean;
  act: Action;
}) {
  const [selected, select] = useState(new Set<string>()),
    [bulk, setBulk] = useState<Operation>(),
    [preview, open] = useState<Media>(),
    [copied, copy] = useState(false);
  const free = rows.filter((m) => !m.usedIn);
  const chosen = free.filter((m) => selected.has(m.id));
  const ids = (list: Media[]) => list.filter((m) => !m.usedIn).map((m) => m.id);
  return (
    <>
      <Paginate items={rows} size={16}>
        {(slice) => (
          <>
            <BulkBar
              slice={ids(slice)}
              all={ids(rows)}
              {...{ selected, select }}
              hint={
                archive
                  ? "Obrazy z archiwum nie są częścią witryny"
                  : "Obrazów używanych na stronie nie można zaznaczyć"
              }
            >
              <BulkButtons
                actions={[archive ? "restore" : "archive", "delete"]}
                run={setBulk}
              />
            </BulkBar>
            <div className="gallery">
              {slice.map((m) => (
                <div
                  key={m.id}
                  className={
                    "mediaTile" + (selected.has(m.id) ? " selected" : "")
                  }
                >
                  {!m.usedIn && (
                    <input
                      type="checkbox"
                      className="postCheck"
                      aria-label={"Zaznacz " + m.name}
                      checked={selected.has(m.id)}
                      onChange={() => select(toggled(selected, m.id))}
                    />
                  )}
                  <button
                    title={m.name}
                    onClick={() => {
                      open(m);
                      copy(false);
                    }}
                  >
                    <img
                      alt=""
                      loading="lazy"
                      src={picture(m.id, true, archive)}
                    />
                    <b>{m.name}</b>
                    <small>
                      {folderName(m.folder)} · {kilobytes(m)}
                      {m.usedIn && " · używany"}
                    </small>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </Paginate>
      {preview && (
        <Modal close={() => open(undefined)} title="Podgląd obrazu">
          <img
            className="previewImage"
            src={picture(preview.id, false, archive)}
            alt={preview.name}
          />
          <p className="path">src/{preview.id}</p>
          {!archive && (
            <p className="usedMedia">
              {preview.usedIn
                ? "Używany w: " +
                  preview.usedIn.slice(0, 5).join(", ") +
                  (preview.usedIn.length > 5
                    ? " i " + (preview.usedIn.length - 5) + " innych"
                    : "")
                : "Nieużywany na stronie"}
            </p>
          )}
          {!archive && (
            <button
              className="btn"
              onClick={async () => {
                await navigator.clipboard.writeText("src/" + preview.id);
                copy(true);
              }}
            >
              {copied ? <Check /> : <ImagePlus />}
              {copied ? "Skopiowano" : "Kopiuj ścieżkę"}
            </button>
          )}
        </Modal>
      )}
      {bulk && (
        <BulkConfirm
          action={bulk}
          title={
            {
              archive: "Archiwizować wybrane obrazy?",
              restore: "Przywrócić wybrane obrazy?",
              delete: "Usunąć wybrane obrazy?",
            }[bulk]
          }
          note={
            {
              archive:
                "Obrazy znikną z biblioteki i z plików witryny. Przywrócisz je z filtra „Archiwum”.",
              restore: "Obrazy wrócą do swoich folderów w bibliotece.",
              delete:
                "Nexus usunie pliki bez kopii w archiwum. Tej operacji nie można cofnąć.",
            }[bulk]
          }
          items={chosen.map((m) => ({
            key: m.id,
            title: m.name,
            note: folderName(m.folder) + " · " + kilobytes(m),
          }))}
          submit={async () => {
            await act(
              "media",
              {
                action: bulk,
                ids: chosen.map((m) => m.id),
                archived: archive,
                confirmDelete: bulk === "delete",
              },
              {
                archive: "Zarchiwizowano obrazy",
                restore: "Przywrócono obrazy",
                delete: "Usunięto obrazy",
              }[bulk] +
                " (" +
                chosen.length +
                ")",
            );
            select(new Set());
            setBulk(undefined);
          }}
          close={() => setBulk(undefined)}
        />
      )}
    </>
  );
}
