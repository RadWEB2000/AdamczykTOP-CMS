import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Globe2,
  Users,
  ArrowUpRight,
  X,
  Upload,
  ImagePlus,
  Check,
  Search,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import {
  type Lang,
  type Media,
  type State,
  type Action,
  picture,
  languages,
  langs,
} from "./model";
export function ExternalLinks() {
  return (
    <div className="externalLinks">
      <a
        className="siteLink"
        title="Otwórz Adamczyk.TOP"
        aria-label="Otwórz Adamczyk.TOP"
        href="https://adamczyk.top"
        target="_blank"
        rel="noreferrer"
      >
        <Globe2 size={17} />
        <span>adamczyk.top</span>
        <ArrowUpRight size={16} />
      </a>
      <a
        className="siteLink"
        title="Otwórz CRM"
        aria-label="Otwórz CRM"
        href="http://127.0.0.1:8000/"
        target="_blank"
        rel="noreferrer"
      >
        <Users size={17} />
        <span>CRM</span>
        <ArrowUpRight size={16} />
      </a>
    </div>
  );
}
export function Modal({
  close,
  title,
  children,
  large = false,
}: {
  close: () => void;
  title: string;
  children: ReactNode;
  large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={large ? "large" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Zamknij" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Flag({ lang, label = false }: { lang: Lang; label?: boolean }) {
  return (
    <span className="flagWrap">
      <i className={"flag " + lang} />
      {label ? languages[lang] : lang.toUpperCase()}
    </span>
  );
}
export function Language({
  value,
  change,
  all = true,
}: {
  value: string;
  change: (v: Lang | "") => void;
  all?: boolean;
}) {
  return (
    <select
      aria-label="Język"
      value={value}
      onChange={(e) => change(e.target.value as Lang | "")}
    >
      {all && <option value="">Wszystkie języki</option>}
      {langs.map((l) => (
        <option key={l} value={l}>
          {languages[l]}
        </option>
      ))}
    </select>
  );
}
export function Filter({
  value,
  change,
  placeholder = "Szukaj…",
}: {
  value: string;
  change: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="filter">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function Paginate<T>({
  items,
  children,
  size = 12,
}: {
  items: T[];
  size?: number;
  children: (slice: T[]) => ReactNode;
}) {
  const [n, setN] = useState(0),
    last = Math.max(0, Math.ceil(items.length / size) - 1),
    index = Math.min(n, last);
  if (!items.length) return <p className="empty">Brak wyników w tym widoku.</p>;
  return (
    <>
      {children(items.slice(index * size, index * size + size))}
      {last > 0 && (
        <div className="pager">
          <span>
            {index * size + 1}–{Math.min(items.length, (index + 1) * size)} z{" "}
            {items.length}
          </span>
          <button
            aria-label="Poprzednia strona"
            className="icon"
            disabled={!index}
            onClick={() => setN(index - 1)}
          >
            <ChevronLeft />
          </button>
          {index + 1} / {last + 1}
          <button
            aria-label="Następna strona"
            className="icon"
            disabled={index >= last}
            onClick={() => setN(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
const folders: Record<string, string> = {
  cms: "Przesłane",
  cities: "Miasta",
  companies: "Firmy",
  me: "Portrety",
  others: "Pozostałe",
  projects: "Projekty",
  testimonials: "Opinie",
};
export function Library({
  state,
  act,
  pick,
}: {
  state: State;
  act: Action;
  pick?: (v: string) => void;
}) {
  const [folder, setFolder] = useState(""),
    [query, setQuery] = useState(""),
    [selected, select] = useState<Media>(),
    [copied, copy] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const rows = state.media.filter(
    (m) =>
      (!folder || m.folder === folder) &&
      m.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="library">
      <div className="tools">
        <Filter value={query} change={setQuery} placeholder="Szukaj pliku…" />
        <select
          aria-label="Folder"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
        >
          <option value="">Wszystkie foldery</option>
          {[...new Set(state.media.map((m) => m.folder))].map((f) => (
            <option key={f} value={f}>
              {folders[f] || f}
            </option>
          ))}
        </select>
        <label className="btn primary upload">
          <Upload />
          {busy ? "Wysyłanie…" : "Dodaj obraz"}
          <input
            aria-label="Dodaj obraz"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.avif"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              setError("");
              try {
                await act(
                  "upload?name=" + encodeURIComponent(f.name),
                  f,
                  "Dodano obraz do biblioteki",
                );
                setQuery("");
                setFolder("cms");
              } catch (ex) {
                setError((ex as Error).message);
              } finally {
                setBusy(false);
                e.target.value = "";
              }
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <Paginate items={rows} size={pick ? 8 : 16} key={folder + query}>
        {(slice) => (
          <div className="gallery">
            {slice.map((m) => (
              <button
                key={m.id}
                title={m.name}
                onClick={() => {
                  if (pick) pick(m.id);
                  else {
                    select(m);
                    copy(false);
                  }
                }}
              >
                <img alt="" loading="lazy" src={picture(m.id)} />
                <b>{m.name}</b>
                <small>
                  {folders[m.folder] || m.folder} · {Math.ceil(m.size / 1024)}{" "}
                  KB
                </small>
              </button>
            ))}
          </div>
        )}
      </Paginate>
      {selected && (
        <Modal close={() => select(undefined)} title="Podgląd obrazu">
          <img
            className="previewImage"
            src={picture(selected.id, false)}
            alt={selected.name}
          />
          <p className="path">src/{selected.id}</p>
          <button
            className="btn"
            onClick={async () => {
              await navigator.clipboard.writeText("src/" + selected.id);
              copy(true);
            }}
          >
            {copied ? <Check /> : <ImagePlus />}
            {copied ? "Skopiowano" : "Kopiuj ścieżkę"}
          </button>
        </Modal>
      )}
    </div>
  );
}
