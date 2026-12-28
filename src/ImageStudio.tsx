import { useState, useRef, useEffect } from "react";
import {
  Check,
  Download,
  Images,
  WandSparkles,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  formats,
  styles,
  renderArt,
  artworkFile,
  type Art,
  type Format,
} from "./artwork";
import { type State, type Action, request, picture } from "./model";
import { Library, Modal } from "./parts";
type Props = {
  state: State;
  act: Action;
  reload: () => Promise<void>;
  title?: string;
  tag?: string;
  initial?: Format;
  photo?: string;
  blog?: boolean;
  pageId?: string;
  apply?: (images: Partial<Record<Format, string>>, alt: string) => void;
};
const colors = [
  "#3848ed",
  "#0b9485",
  "#b12461",
  "#7238d6",
  "#d45020",
  "#172645",
];
export function ImageStudio({
  state,
  act,
  reload,
  title,
  tag,
  photo,
  initial = "cover",
  blog,
  pageId,
  apply,
}: Props) {
  const [format, setFormat] = useState<Format>(initial);
  const [library, pick] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [status, notify] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [art, setArt] = useState<Art>(() => ({
    title: title?.slice(0, 160) || "Jak zwiększyć widoczność firmy w Google?",
    tag: tag || "Poradnik SEO",
    brand: true,
    color: colors[0],
    focus: photo ? 50 : 20,
    style: "split",
    photo:
      photo ||
      state.media.find((m) => m.name === "adamczyk-planowanie-marynarka.webp")
        ?.id ||
      state.media[0]?.id ||
      "",
  }));
  function patch(data: Partial<Art>) {
    setArt({ ...art, ...data });
  }
  useEffect(() => {
    let active = true;
    setReady(false);
    fail("");
    notify("");
    const timer = setTimeout(
      () =>
        renderArt(art, format)
          .then((canvas) => {
            if (!active || !ref.current) return;
            const out = ref.current;
            out.width = canvas.width;
            out.height = canvas.height;
            out.getContext("2d")!.drawImage(canvas, 0, 0);
            setReady(true);
          })
          .catch((e) => {
            if (active) fail(e.message);
          }),
      80,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [art, format]);
  async function save(mode: "download" | "media" | "apply" | "pair") {
    wait(true);
    fail("");
    notify("");
    try {
      const ids: Partial<Record<Format, string>> = {};
      const targets: Format[] = mode === "pair" ? ["cover", "og"] : [format];
      for (const key of targets) {
        const file = await artworkFile(art, key);
        if (mode === "download") {
          const url = URL.createObjectURL(file),
            link = document.createElement("a");
          link.href = url;
          link.download = file.name;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          return;
        }
        ids[key] = (
          await request(
            "upload?name=" + encodeURIComponent(file.name),
            state.token,
            file,
          )
        ).id;
      }
      if (!mounted.current) return;
      if (mode === "apply" && pageId && ids.og) {
        await act(
          "social",
          { id: pageId, revision: state.social.revision, image: ids.og },
          "Zapisano grafikę Open Graph",
        );
      } else await reload();
      if (mode === "media") notify("Zapisano w bibliotece mediów.");
      else if (mounted.current) apply?.(ids, art.title);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const action =
    format === "og"
      ? pageId
        ? "Zapisz Open Graph"
        : "Ustaw Open Graph"
      : format === "cover"
        ? "Ustaw okładkę"
        : "Wstaw do treści";
  const canApply =
    apply &&
    (blog ||
      (format === "og" ? pageId : format === "body" && initial === "body"));
  return (
    <div className="studio">
      <div className="studioDisplay">
        <div className="studioSwitch">
          {(Object.keys(formats) as Format[]).map((k) => (
            <button
              key={k}
              aria-pressed={format === k}
              disabled={busy}
              onClick={() => setFormat(k)}
            >
              {formats[k][0]}
            </button>
          ))}
        </div>
        <canvas
          ref={ref}
          aria-label="Podgląd grafiki"
          style={{
            opacity: ready ? 1 : 0.4,
            aspectRatio: formats[format][1] + "/" + formats[format][2],
          }}
        />
        <div className="between wrap">
          <small>
            {formats[format][1]} × {formats[format][2]} px · WebP
          </small>
          <button
            className="textlink"
            disabled={!ready || busy}
            onClick={() => save("download")}
          >
            <Download />
            Pobierz plik
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
      </div>
      <fieldset disabled={busy} className="studioControls">
        <label>
          Szablon
          <select
            value={art.style}
            onChange={(e) => patch({ style: e.target.value as Art["style"] })}
          >
            {Object.entries(styles).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {art.style !== "photo" && (
          <>
            <label>
              Tytuł na grafice
              <textarea
                rows={2}
                maxLength={160}
                value={art.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>
            <label>
              Podpis
              <input
                maxLength={48}
                value={art.tag}
                onChange={(e) => patch({ tag: e.target.value })}
              />
            </label>
            <div className="row wrap">
              {colors.map((color) => (
                <button
                  key={color}
                  className="artColor"
                  title={color}
                  aria-pressed={art.color === color}
                  style={{ background: color }}
                  onClick={() => patch({ color })}
                >
                  {art.color === color && <Check size={16} />}
                </button>
              ))}
              <input
                aria-label="Własny kolor"
                type="color"
                value={art.color}
                onChange={(e) => patch({ color: e.target.value })}
              />
            </div>
            <label className="brandCheck">
              <input
                type="checkbox"
                checked={art.brand}
                onChange={(e) => patch({ brand: e.target.checked })}
              />
              Pokaż Adamczyk.TOP
            </label>
          </>
        )}
        {art.style !== "lines" && (
          <>
            <button className="btn" onClick={() => pick(true)}>
              <Images />
              Zmień zdjęcie
            </button>
            <label>
              Położenie zdjęcia
              <input
                type="range"
                min="0"
                max="100"
                value={art.focus}
                onChange={(e) => patch({ focus: +e.target.value })}
              />
            </label>
          </>
        )}
        <button
          className="btn primary"
          disabled={!ready}
          onClick={() => save(canApply ? "apply" : "media")}
        >
          {busy ? <RefreshCw /> : <WandSparkles />}
          {busy ? "Zapisywanie…" : canApply ? action : "Zapisz w mediach"}
        </button>
        {blog && format !== "body" && (
          <button
            className="btn"
            disabled={!ready}
            onClick={() => save("pair")}
          >
            Ustaw okładkę i Open Graph
          </button>
        )}
        {apply && (
          <small>
            {pageId && format === "og"
              ? "Open Graph zapiszesz niezależnie od treści strony."
              : canApply
                ? "Zapisz dokument, aby zachować przypisanie grafiki."
                : "Plik będzie dostępny w bibliotece mediów."}
          </small>
        )}
      </fieldset>
      {library && (
        <Modal large title="Zdjęcie do grafiki" close={() => pick(false)}>
          <Library
            {...{ state, act }}
            pick={(photo) => {
              patch({ photo, focus: 50 });
              pick(false);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
export function PageImage({ pageId, ...props }: Props) {
  const [open, show] = useState(false),
    [error, fail] = useState("");
  const { state, act } = props;
  const target =
    state.targets.find((t) => t.id === pageId) ||
    state.docs.find((d) => d.id === pageId);
  if (!target?.url) return null;
  const image = state.social.images[target.url.replace(/\/$/, "") || "/"];
  return (
    <div className="pageImage">
      {image && <img src={picture(image)} alt="Grafika Open Graph" />}
      <button className="btn" onClick={() => show(true)}>
        <WandSparkles />
        {image ? "Zmień Open Graph" : "Generuj Open Graph"}
      </button>
      {image && (
        <button
          className="textlink"
          onClick={async () => {
            if (!confirm("Usunąć przypisanie Open Graph z tej strony?")) return;
            try {
              await act(
                "social",
                { id: pageId, revision: state.social.revision, image: null },
                "Usunięto Open Graph",
              );
              fail("");
            } catch (e) {
              fail((e as Error).message);
            }
          }}
        >
          <Trash2 />
          Usuń Open Graph
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {open && (
        <Modal large title="Generator grafik" close={() => show(false)}>
          <ImageStudio
            {...props}
            pageId={pageId}
            initial="og"
            apply={() => show(false)}
          />
        </Modal>
      )}
    </div>
  );
}
