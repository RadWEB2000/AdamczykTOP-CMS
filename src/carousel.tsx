import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Download,
  Copy,
  Trash2,
  ImagePlus,
  WandSparkles,
} from "lucide-react";
import { type Action, type State, slugify } from "./model";
import { Modal, Library } from "./parts";
import { type Slide, type Deck, generate, render, themes } from "./slides";

const storage = "adamczyk.carousels.v1";
const blank = (): Deck => ({
  name: "Nowa karuzela",
  height: 1350,
  theme: 0,
  label: "Adamczyk.TOP",
  slides: [{ title: "", text: "" }],
});
function restore(): Deck[] {
  try {
    const a = JSON.parse(localStorage.getItem(storage) || "[]");
    if (a.length) return a;
  } catch {}
  return [blank()];
}
const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) =>
    canvas.toBlob(
      (b) => (b ? ok(b) : no(Error("Nie udało się utworzyć grafiki."))),
      "image/png",
    ),
  );

export function Carousel({ state, act }: { state: State; act: Action }) {
  const docs = state.docs.filter((d) => d.body.trim());
  const [decks, save] = useState(restore),
    [project, open] = useState(0),
    [index, select] = useState(0),
    [source, choose] = useState(""),
    [library, pick] = useState(false),
    [busy, wait] = useState(false),
    [error, err] = useState(""),
    [stored, status] = useState(true);
  const ref = useRef<HTMLCanvasElement>(null);
  const deck = decks[project],
    slides = deck.slides,
    s = slides[index];
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(decks));
      status(true);
    } catch {
      status(false);
    }
  }, [decks]);
  useEffect(() => {
    let current = true;
    err("");
    const preview =
      s.title || s.text
        ? deck
        : {
            ...deck,
            slides: slides.map((item, k) =>
              k === index
                ? {
                    ...item,
                    title: "Twój nagłówek",
                    text: "Dodaj tekst lub wygeneruj slajdy z treści strony.",
                  }
                : item,
            ),
          };
    render(preview, index)
      .then((c) => {
        if (current && ref.current) {
          ref.current.height = c.height;
          ref.current.getContext("2d")?.drawImage(c, 0, 0);
        }
      })
      .catch((e) => {
        if (current) err(e.message);
      });
    return () => {
      current = false;
    };
  }, [deck, index]);
  function update(v: Partial<Deck>) {
    save(decks.map((x, i) => (i === project ? { ...x, ...v } : x)));
  }
  function patch(v: Partial<Slide>) {
    update({
      slides: slides.map((x, k) => (k === index ? { ...x, ...v } : x)),
    });
  }
  function add(d: Deck) {
    const list =
      slides.length === 1 &&
      !s.title &&
      !s.text &&
      !s.photo &&
      deck.name === "Nowa karuzela"
        ? decks.filter((_, i) => i !== project)
        : decks;
    save([d, ...list]);
    open(0);
    select(0);
  }
  function insert(v: Slide) {
    const list = slides.slice();
    list.splice(index + 1, 0, v);
    update({ slides: list });
    select(index + 1);
  }
  function move(to: number) {
    const list = slides.slice();
    list.splice(index, 1);
    list.splice(to, 0, s);
    update({ slides: list });
    select(to);
  }
  async function download(all: boolean) {
    wait(true);
    err("");
    try {
      const name = slugify(deck.name) || "karuzela";
      const one = async (i: number) => {
        if (!slides[i].title.trim() && !slides[i].text.trim())
          throw Error("Uzupełnij slajd " + (i + 1) + ".");
        return png(await render(deck, i));
      };
      const anchor = document.createElement("a");
      let blob: Blob;
      if (all) {
        const { zipSync } = await import("fflate");
        const files: Record<string, Uint8Array> = {};
        for (let i = 0; i < slides.length; i++)
          files[String(i + 1).padStart(2, "0") + ".png"] = new Uint8Array(
            await (await one(i)).arrayBuffer(),
          );
        blob = new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
          type: "application/zip",
        });
        anchor.download = name + ".zip";
      } else {
        blob = await one(index);
        anchor.download = name + "-" + (index + 1) + ".png";
      }
      const url = URL.createObjectURL(blob);
      anchor.href = url;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
    } catch (e) {
      err((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="between wrap">
        <div>
          <h1>Generator karuzel</h1>
          <p>
            {stored
              ? "Automatyczny zapis w tej przeglądarce"
              : "Zapis niedostępny. Wyeksportuj projekt przed wyjściem."}
          </p>
        </div>
        <div className="tools">
          <button
            className="btn"
            disabled={busy}
            onClick={() => download(false)}
          >
            <Download />
            Slajd PNG
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => download(true)}
          >
            <Download />
            {busy ? "Eksportuję…" : "Pobierz ZIP"}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="panel pad between wrap generate">
        <select
          aria-label="Materiał źródłowy"
          value={source}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Wybierz wpis lub stronę do przekształcenia…</option>
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.lang.toUpperCase()} · {d.title}
            </option>
          ))}
        </select>
        <button
          className="btn"
          disabled={!source}
          onClick={() => {
            add(generate(docs.find((d) => d.id === source)!));
            choose("");
          }}
        >
          <WandSparkles />
          Generuj z treści
        </button>
      </div>
      <div className="studio">
        <div className="panel stage">
          <canvas
            width={1080}
            height={deck.height}
            ref={ref}
            aria-label="Podgląd slajdu"
          />
          <div className="tools">
            {slides.map((x, i) => (
              <button
                className="slideIndex"
                aria-pressed={i === index}
                key={i}
                title={x.title || "Pusty slajd"}
                onClick={() => select(i)}
              >
                {i + 1}
              </button>
            ))}
            <button
              className="icon"
              title="Dodaj slajd"
              onClick={() => insert({ title: "", text: "" })}
            >
              <Plus />
            </button>
          </div>
        </div>
        <div className="panel editMain">
          <div className="between">
            <select
              aria-label="Projekty"
              value={project}
              onChange={(e) => {
                open(Number(e.target.value));
                select(0);
              }}
            >
              {decks.map((d, i) => (
                <option value={i} key={i}>
                  {d.name || "Bez nazwy"}
                </option>
              ))}
            </select>
            <button
              className="icon"
              title="Nowy projekt"
              onClick={() => add(blank())}
            >
              <Plus />
            </button>
            <button
              className="icon"
              title="Usuń projekt"
              onClick={() => {
                if (confirm("Usunąć tę karuzelę z przeglądarki?")) {
                  save(
                    decks.length === 1
                      ? [blank()]
                      : decks.filter((_, i) => i !== project),
                  );
                  open(0);
                  select(0);
                }
              }}
            >
              <Trash2 />
            </button>
          </div>
          <div className="pair">
            <label>
              Nazwa projektu
              <input
                value={deck.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label>
              Podpis
              <input
                maxLength={32}
                value={deck.label}
                onChange={(e) => update({ label: e.target.value })}
              />
            </label>
          </div>
          <div className="pair">
            <label>
              Format
              <select
                value={deck.height}
                onChange={(e) => update({ height: Number(e.target.value) })}
              >
                <option value={1350}>4:5 · 1080 × 1350</option>
                <option value={1080}>1:1 · 1080 × 1080</option>
                <option value={1920}>9:16 · 1080 × 1920</option>
              </select>
            </label>
            <label>
              Motyw
              <select
                value={deck.theme}
                onChange={(e) => update({ theme: Number(e.target.value) })}
              >
                {themes.map((t, i) => (
                  <option key={i} value={i}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="between wrap">
            <h2>
              Slajd {index + 1} z {slides.length}
            </h2>
            <div className="tools">
              <button
                className="icon"
                title="Przenieś w lewo"
                disabled={!index}
                onClick={() => move(index - 1)}
              >
                <ArrowLeft />
              </button>
              <button
                className="icon"
                title="Przenieś w prawo"
                disabled={index === slides.length - 1}
                onClick={() => move(index + 1)}
              >
                <ArrowRight />
              </button>
              <button
                className="icon"
                title="Duplikuj slajd"
                onClick={() => insert({ ...s })}
              >
                <Copy />
              </button>
              <button
                className="icon"
                title="Usuń slajd"
                disabled={slides.length < 2}
                onClick={() => {
                  update({ slides: slides.filter((_, i) => index !== i) });
                  select(Math.max(0, index - 1));
                }}
              >
                <Trash2 />
              </button>
            </div>
          </div>
          <label>
            Nagłówek
            <textarea
              rows={2}
              maxLength={140}
              value={s.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>
          <label>
            Treść slajdu
            <textarea
              rows={4}
              maxLength={400}
              value={s.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
          </label>
          <div className="tools">
            <button className="btn" onClick={() => pick(true)}>
              <ImagePlus />
              {s.photo ? "Zmień tło" : "Dodaj zdjęcie w tle"}
            </button>
            {s.photo && (
              <button
                className="textlink"
                onClick={() => patch({ photo: undefined })}
              >
                Usuń tło
              </button>
            )}
          </div>
        </div>
      </div>
      {library && (
        <Modal title="Wybierz zdjęcie" close={() => pick(false)}>
          <Library
            {...{ state, act }}
            pick={(photo) => {
              patch({ photo });
              pick(false);
            }}
          />
        </Modal>
      )}
    </>
  );
}
