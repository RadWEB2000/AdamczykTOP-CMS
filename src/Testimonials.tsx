import { useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  ImagePlus,
  ListChecks,
  Plus,
  Save,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  type Action,
  type Lang,
  type State,
  type Testimonial,
  allPages,
  imageId,
  langs,
  languages,
  picture,
  versionsOf,
} from "./model";
import { LangTabs, Library, Modal } from "./parts";
import { useProtection } from "./protection";
import "./users.css";
import "./library.css";

const empty = { pl: "", en: "", es: "" };
const blank: Testimonial = {
  id: "",
  relationship: "client",
  name: "",
  company: "",
  text: empty,
  excerpt: empty,
};
const kinds = { client: "Klient", colleague: "Współpracownik" };
const nameOf = (t: Testimonial) =>
  t.anonymous ? "Opinia anonimowa" : t.name || "Bez nazwy";
const address = (url: string) => url.replace(/\/$/, "") || "/";

function Portrait({ item }: { item: Testimonial }) {
  return item.photo ? (
    <img className="avatar" src={picture(imageId(item.photo))} alt="" />
  ) : (
    <span className="avatar">
      <UserRound />
    </span>
  );
}
const excerptOf = (t: Testimonial, lang?: Lang) => {
  const l = lang && t.text[lang] ? lang : langs.find((x) => t.text[x])!;
  return t.excerpt[l] || t.text[l];
};

/** Treści → Opinie */
export function Testimonials({ state, act }: { state: State; act: Action }) {
  const [selected, select] = useState<Testimonial>();
  const { list, pages } = state.testimonials;
  const show = (item?: Testimonial) => {
    select(item);
    window.scrollTo(0, 0);
  };
  const places = state.targets.filter((t) => t.testimonials);
  if (selected)
    return (
      <TestimonialForm
        key={selected.id}
        initial={selected}
        close={() => show()}
        {...{ state, act }}
      />
    );
  return (
    <>
      <div className="between wrap heading">
        <h1>Opinie</h1>
        <button className="btn primary" onClick={() => show(blank)}>
          <Plus />
          Dodaj opinię
        </button>
      </div>
      <section className="panel pad">
        <p className="libraryNote">
          Opinie na stronie głównej, „O mnie” i stronach usług wybierzesz w
          edycji danej strony. Strona bez wyboru pokazuje wszystkie.
        </p>
        {list.map((item) => {
          const count = places.filter((t) => {
            const chosen = pages[address(t.url)];
            return item.text[t.lang] && (!chosen || chosen.includes(item.id));
          }).length;
          return (
            <button
              className="userRow"
              key={item.id}
              onClick={() => show(item)}
            >
              <Portrait item={item} />
              <span className="userName">
                <b>{nameOf(item)}</b>
                <small>
                  {[kinds[item.relationship], item.company]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                <span className="testimonialText">{excerptOf(item)}</span>
              </span>
              <span className="userBios">
                {langs.map((l) => (
                  <span
                    key={l}
                    className={item.text[l] ? "" : "missing"}
                    title={
                      languages[l] + (item.text[l] ? "" : " · brak treści")
                    }
                  >
                    {l.toUpperCase()}
                  </span>
                ))}
              </span>
              <small className="userPosts">Strony: {count}</small>
              <ChevronRight size={17} />
            </button>
          );
        })}
        {!list.length && <p className="empty">Nie ma jeszcze opinii.</p>}
      </section>
    </>
  );
}

function TestimonialForm({
  initial,
  state,
  act,
  close,
}: {
  initial: Testimonial;
  state: State;
  act: Action;
  close: () => void;
}) {
  const [item, set] = useState(initial),
    [lang, setLang] = useState<Lang>("pl"),
    [library, pick] = useState(false),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  const [revision] = useState(state.testimonials.revision);
  const isNew = !initial.id;
  const dirty = JSON.stringify(item) !== JSON.stringify(initial);
  useProtection(dirty);
  const patch = (data: Partial<Testimonial>) => set({ ...item, ...data });
  async function send(action: "save" | "delete", message: string) {
    wait(true);
    err("");
    const { id, ...data } = item;
    try {
      await act(
        "testimonial",
        { action, revision, testimonial: { id: id || null, data } },
        message,
      );
      close();
    } catch (e) {
      err((e as Error).message);
      window.scrollTo(0, 0);
      wait(false);
    }
  }
  return (
    <form
      className="userForm"
      onSubmit={(e) => {
        e.preventDefault();
        send("save", isNew ? "Dodano opinię" : "Zapisano opinię");
      }}
    >
      <div className="between wrap heading">
        <div>
          <button
            type="button"
            className="textlink"
            disabled={busy}
            onClick={() => {
              if (!dirty || confirm("Odrzucić niezapisane zmiany?")) close();
            }}
          >
            <ArrowLeft />
            Wszystkie opinie
          </button>
          <h1>{isNew ? "Nowa opinia" : nameOf(initial)}</h1>
        </div>
        <button className="btn primary" type="submit" disabled={busy || !dirty}>
          <Save />
          {busy ? "Zapisywanie…" : "Zapisz opinię"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <section className="panel editMain">
        <h2>Autor opinii</h2>
        <div className="userPhoto">
          <Portrait item={item} />
          <div>
            <button type="button" className="btn" onClick={() => pick(true)}>
              <ImagePlus />
              {item.photo ? "Zmień zdjęcie" : "Wybierz zdjęcie"}
            </button>
            {item.photo && (
              <button
                type="button"
                className="textlink"
                onClick={() => patch({ photo: undefined })}
              >
                Usuń zdjęcie
              </button>
            )}
            <small>
              Karta kadruje zdjęcie do pionu 4:5. Bez zdjęcia pokaże ikonę.
            </small>
          </div>
        </div>
        <div className="pair">
          <label>
            Kto wystawia opinię
            <select
              value={item.relationship}
              onChange={(e) =>
                patch({
                  relationship: e.target.value as Testimonial["relationship"],
                })
              }
            >
              {Object.entries(kinds).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Data opinii
            <input
              type="date"
              value={item.date || ""}
              onChange={(e) => patch({ date: e.target.value || undefined })}
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={!!item.anonymous}
            onChange={(e) =>
              patch({ anonymous: e.target.checked || undefined })
            }
          />
          Anonimowe streszczenie (strona nie pokaże nazwiska ani cudzysłowu)
        </label>
        {!item.anonymous && (
          <div className="pair">
            <label>
              Imię i nazwisko
              <input
                required
                maxLength={100}
                value={item.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              Firma
              <input
                maxLength={120}
                value={item.company}
                onChange={(e) => patch({ company: e.target.value })}
              />
            </label>
          </div>
        )}
      </section>
      <section className="panel editMain">
        <div>
          <h2>Treść</h2>
          <p>Opinia pojawi się tylko w językach, w których ma treść.</p>
        </div>
        <LangTabs
          id="testimonial"
          label="Język opinii"
          value={lang}
          change={setLang}
          tab={(l) =>
            item.text[l].trim() ? {} : { note: "brak treści", missing: true }
          }
        />
        <div
          className="bioPanel"
          role="tabpanel"
          id="testimonial-panel"
          aria-labelledby={"testimonial-tab-" + lang}
        >
          <label>
            Pełna opinia
            <textarea
              aria-label={"Pełna opinia · " + languages[lang]}
              rows={6}
              maxLength={5000}
              value={item.text[lang]}
              onChange={(e) =>
                patch({ text: { ...item.text, [lang]: e.target.value } })
              }
            />
            <small>Widoczna na stronie „O mnie”.</small>
          </label>
          <label>
            Fragment na karty
            <textarea
              aria-label={"Fragment · " + languages[lang]}
              rows={2}
              maxLength={400}
              placeholder="Puste pole pokaże całą opinię."
              value={item.excerpt[lang]}
              onChange={(e) =>
                patch({ excerpt: { ...item.excerpt, [lang]: e.target.value } })
              }
            />
            <small>
              Widoczny na stronie głównej i stronach usług. Wklej jedno lub dwa
              zdania z opinii.
            </small>
          </label>
        </div>
      </section>
      {!isNew && (
        <div className="userDelete">
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Usunąć tę opinię? Zniknie też ze stron, na których jest wybrana.",
                )
              )
                send("delete", "Usunięto opinię");
            }}
          >
            <Trash2 />
            Usuń opinię
          </button>
        </div>
      )}
      {library && (
        <Modal title="Wybierz zdjęcie" large close={() => pick(false)}>
          <Library
            {...{ state, act }}
            pick={(id) => {
              patch({ photo: "../" + id });
              pick(false);
            }}
          />
        </Modal>
      )}
    </form>
  );
}

/** Wybór opinii w edycji strony, na której się pojawiają. */
export function PageTestimonials({
  pageId,
  state,
  act,
}: {
  pageId: string;
  state: State;
  act: Action;
}) {
  const [open, show] = useState(false);
  const page = state.targets.find((t) => t.id === pageId);
  if (!page?.testimonials) return null;
  const { list, pages } = state.testimonials;
  const chosen = pages[address(page.url)];
  return (
    <div className="pageTestimonials">
      <p>
        {!chosen
          ? "Wszystkie opinie (" + list.length + ")"
          : chosen.length
            ? "Wybrane opinie (" + chosen.length + ")"
            : "Sekcja opinii jest ukryta"}
      </p>
      {!!chosen?.length && (
        <ol>
          {chosen.map((id) => (
            <li key={id}>{nameOf(list.find((x) => x.id === id)!)}</li>
          ))}
        </ol>
      )}
      <button type="button" className="btn" onClick={() => show(true)}>
        <ListChecks />
        Wybierz opinie
      </button>
      {open &&
        createPortal(
          <Chooser {...{ page, state, act }} close={() => show(false)} />,
          document.body,
        )}
    </div>
  );
}

function Chooser({
  page,
  state,
  act,
  close,
}: {
  page: State["targets"][number];
  state: State;
  act: Action;
  close: () => void;
}) {
  const { list, pages, revision: current } = state.testimonials;
  const saved = pages[address(page.url)];
  const [chosen, choose] = useState<string[] | undefined>(saved),
    [every, setEvery] = useState(true),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  const [revision] = useState(current);
  const doc = allPages(state).find((d) => d.id === page.id)!;
  const others = Object.values(versionsOf(state, doc)).filter(
    (d) => d.id !== page.id,
  );
  const picked = (chosen || []).map((id) => list.find((x) => x.id === id)!);
  const rest = list.filter((x) => !chosen?.includes(x.id));
  const move = (i: number, step: number) => {
    const next = [...chosen!];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    choose(next);
  };
  const row = (item: Testimonial, i: number) => (
    <div className="chooseRow" key={item.id}>
      <label className="check">
        <input
          type="checkbox"
          checked={i >= 0}
          onChange={() =>
            choose(
              i >= 0
                ? chosen!.filter((x) => x !== item.id)
                : [...chosen!, item.id],
            )
          }
        />
        <Portrait item={item} />
        <span>
          <b>{nameOf(item)}</b>
          <small>
            {item.text[page.lang]
              ? excerptOf(item, page.lang)
              : "Brak treści w tym języku, więc strona jej nie pokaże"}
          </small>
        </span>
      </label>
      {i >= 0 && (
        <span className="chooseMove">
          <button
            type="button"
            className="icon"
            title="Przesuń wyżej"
            disabled={!i}
            onClick={() => move(i, -1)}
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            className="icon"
            title="Przesuń niżej"
            disabled={i === chosen!.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown />
          </button>
        </span>
      )}
    </div>
  );
  return (
    <Modal title={"Opinie na stronie · " + page.title} close={close}>
      <div className="chooser">
        <select
          aria-label="Które opinie"
          value={chosen ? "some" : "all"}
          onChange={(e) =>
            choose(
              e.target.value === "all"
                ? undefined
                : saved || list.map((x) => x.id),
            )
          }
        >
          <option value="all">Wszystkie opinie, także dodane później</option>
          <option value="some">Tylko wybrane opinie</option>
        </select>
        {chosen && (
          <div>
            {picked.map(row)}
            {rest.map((x) => row(x, -1))}
          </div>
        )}
        {chosen && !chosen.length && (
          <p>Bez wybranych opinii strona ukryje całą sekcję.</p>
        )}
        {others.length > 0 && (
          <label className="check">
            <input
              type="checkbox"
              checked={every}
              onChange={(e) => setEvery(e.target.checked)}
            />
            Ustaw to samo w wersjach{" "}
            {others.map((d) => d.lang.toUpperCase()).join(" i ")}
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="between">
          <span />
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              wait(true);
              err("");
              try {
                await act(
                  "testimonial",
                  {
                    action: "choose",
                    revision,
                    pages: [page.id, ...(every ? others.map((d) => d.id) : [])],
                    chosen: chosen ?? null,
                  },
                  "Zapisano wybór opinii",
                );
                close();
              } catch (e) {
                err((e as Error).message);
                wait(false);
              }
            }}
          >
            <Save />
            {busy ? "Zapisywanie…" : "Zapisz wybór"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
