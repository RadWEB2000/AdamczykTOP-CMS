import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { type Action, type State, imageId, picture } from "./model";
import { Library, Modal } from "./parts";
import { type Embed, readEmbed, shapes } from "./embeds";
import type { GalleryImage } from "./richMarkdown";

export type Gallery = { images: GalleryImage[]; columns: number };

export function GalleryDialog({
  initial,
  editing,
  state,
  act,
  relative,
  save,
  close,
}: {
  initial: Gallery;
  editing: boolean;
  state: State;
  act: Action;
  relative: (id: string) => string;
  save: (gallery: Gallery) => void;
  close: () => void;
}) {
  const [images, set] = useState(initial.images);
  const [columns, setColumns] = useState(initial.columns);
  function move(from: number, to: number) {
    const next = images.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    set(next);
  }
  return (
    <Modal
      large
      title={editing ? "Edytuj galerię" : "Dodaj galerię"}
      close={close}
    >
      <div className="galleryForm">
        <div className="between wrap">
          <label>
            Kolumny
            <select
              value={columns}
              onChange={(e) => setColumns(Number(e.target.value))}
            >
              {[2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <button
            className="btn primary"
            disabled={!images.length}
            onClick={() => save({ images, columns })}
          >
            {editing ? "Zapisz galerię" : "Wstaw galerię"} ({images.length})
          </button>
        </div>
        {images.length > 0 && (
          <ol className="galleryPicked">
            {images.map((image, i) => (
              <li key={image.src}>
                <img src={picture(imageId(image.src))} alt="" />
                <input
                  aria-label={"Opis zdjęcia " + (i + 1)}
                  placeholder="Opis zdjęcia (alt)"
                  value={image.alt}
                  onChange={(e) =>
                    set(
                      images.map((x, k) =>
                        k === i ? { ...x, alt: e.target.value } : x,
                      ),
                    )
                  }
                />
                <button
                  className="icon"
                  title="Przesuń wcześniej"
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  className="icon"
                  title="Przesuń dalej"
                  disabled={i === images.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  className="icon"
                  title="Usuń z galerii"
                  onClick={() => set(images.filter((_, k) => k !== i))}
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ol>
        )}
        <small>Kliknij zdjęcie, aby dodać je do galerii lub usunąć.</small>
        <Library
          state={state}
          act={act}
          picked={images.map((image) => imageId(image.src))}
          pick={(id) =>
            set((list) =>
              list.some((x) => imageId(x.src) === id)
                ? list.filter((x) => imageId(x.src) !== id)
                : [...list, { src: relative(id), alt: "", title: null }],
            )
          }
        />
      </div>
    </Modal>
  );
}

export function EmbedDialog({
  initial,
  save,
  close,
}: {
  initial?: Embed;
  save: (embed: Embed) => void;
  close: () => void;
}) {
  const [address, setAddress] = useState(initial?.src || "");
  const [title, setTitle] = useState(initial?.title || "");
  const [shape, setShape] = useState(initial?.shape || "");
  const same = !!initial && address.trim() === initial.src;
  const found = same ? initial : readEmbed(address);
  return (
    <Modal
      title={initial ? "Edytuj osadzenie" : "Osadź film lub stronę"}
      close={close}
    >
      <form
        className="linkForm"
        onSubmit={(e) => {
          e.preventDefault();
          if (found && title.trim())
            save({ ...found, title: title.trim(), shape });
        }}
      >
        <label>
          Adres lub kod iframe
          <textarea
            autoFocus
            required
            rows={3}
            placeholder="https://www.youtube.com/watch?v=…"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              const next = readEmbed(e.target.value);
              if (!next) return;
              setShape(next.shape);
              if (!title) setTitle(next.title);
            }}
          />
        </label>
        {address.trim() && !found && (
          <small role="alert">
            Wklej adres filmu YouTube lub Vimeo, inny adres https:// albo cały
            kod iframe.
          </small>
        )}
        <label>
          Tytuł
          <input
            required
            placeholder="O czym jest film?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Format
          <select value={shape} onChange={(e) => setShape(e.target.value)}>
            {Object.entries(shapes).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <small>
          Na stronie widać kartę z tytułem. Zewnętrzna treść wczytuje się
          dopiero po kliknięciu. Niektóre witryny blokują osadzanie.
        </small>
        <button
          type="submit"
          className="btn primary"
          disabled={!found || !title.trim()}
        >
          {initial ? "Zapisz" : "Osadź"}
        </button>
      </form>
    </Modal>
  );
}
