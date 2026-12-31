import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Upload, Search, ChevronRight, ChevronLeft } from "lucide-react";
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
    <button
      data-apps="Nexus"
      type="button"
      aria-label="Aplikacje Adamczyk.TOP"
      title="Aplikacje Adamczyk.TOP"
      aria-expanded="false"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect x="2" y="2" width="4" height="4" rx="1" />
        <rect x="2" y="10" width="4" height="4" rx="1" />
        <rect x="2" y="18" width="4" height="4" rx="1" />
        <rect x="10" y="2" width="4" height="4" rx="1" />
        <rect x="10" y="10" width="4" height="4" rx="1" />
        <rect x="10" y="18" width="4" height="4" rx="1" />
        <rect x="18" y="2" width="4" height="4" rx="1" />
        <rect x="18" y="10" width="4" height="4" rx="1" />
        <rect x="18" y="18" width="4" height="4" rx="1" />
      </svg>
    </button>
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
type LangTab = {
  /** Dopisek w podpowiedzi, np. „brak bio”. */
  note?: string;
  missing?: boolean;
  disabled?: boolean;
};
/** Zakładki PL / EN / ES. Z `manual` strzałki przenoszą tylko fokus. */
export function LangTabs({
  id,
  label,
  value,
  change,
  tab = () => ({}),
  disabled = false,
  manual = false,
}: {
  id: string;
  label: string;
  value: Lang;
  change: (lang: Lang) => void;
  tab?: (lang: Lang) => LangTab;
  disabled?: boolean;
  manual?: boolean;
}) {
  const enabled = langs.filter((l) => !tab(l).disabled);
  return (
    <div className="langTabs" role="tablist" aria-label={label}>
      {langs.map((lang) => {
        const { note, missing, disabled: off } = tab(lang);
        const name = languages[lang] + (note ? " · " + note : "");
        return (
          <button
            type="button"
            role="tab"
            key={lang}
            id={id + "-tab-" + lang}
            aria-label={name}
            aria-selected={lang === value}
            aria-controls={id + "-panel"}
            tabIndex={lang === value ? 0 : -1}
            title={name}
            disabled={disabled || off}
            onClick={() => lang !== value && change(lang)}
            onKeyDown={(e) => {
              const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
              if (!step) return;
              e.preventDefault();
              const next =
                enabled[
                  (enabled.indexOf(lang) + step + enabled.length) %
                    enabled.length
                ];
              if (!manual) change(next);
              document.getElementById(id + "-tab-" + next)?.focus();
            }}
          >
            <Flag lang={lang} />
            {missing && <i className="langMissing" />}
          </button>
        );
      })}
    </div>
  );
}
export function Language({
  value,
  change,
}: {
  value: string;
  change: (v: Lang | "") => void;
}) {
  return (
    <select
      aria-label="Język"
      value={value}
      onChange={(e) => change(e.target.value as Lang | "")}
    >
      <option value="">Wszystkie języki</option>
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
export const folderName = (folder: string) => folders[folder] || folder;

export function FolderSelect({
  media,
  value,
  change,
}: {
  media: Media[];
  value: string;
  change: (folder: string) => void;
}) {
  return (
    <select
      aria-label="Folder"
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">Wszystkie foldery</option>
      {[...new Set(media.map((m) => m.folder))].map((f) => (
        <option key={f} value={f}>
          {folderName(f)}
        </option>
      ))}
    </select>
  );
}
export function UploadImage({
  act,
  fail,
  done,
}: {
  act: Action;
  fail: (message: string) => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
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
          fail("");
          try {
            await act(
              "upload?name=" + encodeURIComponent(f.name),
              f,
              "Dodano obraz do biblioteki",
            );
            done();
          } catch (ex) {
            fail((ex as Error).message);
          } finally {
            setBusy(false);
            e.target.value = "";
          }
        }}
      />
    </label>
  );
}
/** Wybór obrazu z biblioteki. Porządki w plikach są w MediaManager. */
export function Library({
  state,
  act,
  pick,
  picked,
}: {
  state: State;
  act: Action;
  pick: (v: string) => void;
  /** Selected images when more than one can be chosen. */
  picked?: string[];
}) {
  const [folder, setFolder] = useState(""),
    [query, setQuery] = useState(""),
    [error, setError] = useState("");
  const rows = state.media.filter(
    (m) =>
      (!folder || m.folder === folder) &&
      m.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="library">
      <div className="tools">
        <Filter value={query} change={setQuery} placeholder="Szukaj pliku…" />
        <FolderSelect media={state.media} value={folder} change={setFolder} />
        <UploadImage
          act={act}
          fail={setError}
          done={() => {
            setQuery("");
            setFolder("cms");
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      <Paginate items={rows} size={8} key={folder + query}>
        {(slice) => (
          <div className="gallery">
            {slice.map((m) => (
              <button
                key={m.id}
                title={m.name}
                aria-pressed={picked?.includes(m.id)}
                onClick={() => pick(m.id)}
              >
                <img alt="" loading="lazy" src={picture(m.id)} />
                <b>{m.name}</b>
                <small>
                  {folderName(m.folder)} · {Math.ceil(m.size / 1024)} KB
                </small>
              </button>
            ))}
          </div>
        )}
      </Paginate>
    </div>
  );
}
