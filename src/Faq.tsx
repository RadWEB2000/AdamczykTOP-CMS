import { useDeferredValue, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookmarkPlus,
  ChevronDown,
  Lightbulb,
  PenLine,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import {
  type Action,
  type Doc,
  type FaqEntry,
  type FaqItem,
  type Lang,
  type State,
  langs,
  languages,
} from "./model";
import {
  type Question,
  plain,
  questionUse,
  questions,
  searchQuestions,
  suggestQuestions,
} from "./faqSearch";
import { Filter, LangTabs, Modal, Paginate } from "./parts";
import {
  BulkBar,
  BulkButtons,
  BulkConfirm,
  toggled,
  type Operation,
} from "./bulk";
import { useProtection } from "./protection";
import "./library.css";

type Common = { state: State; act: Action };
const empty = { pl: "", en: "", es: "" };
const same = (a: string, b: string) => plain(a).trim() === plain(b).trim();
const uses = (n: number) => (n ? "Używane w treściach: " + n : "Nieużywane");

function Uses({ docs, open }: { docs: Doc[]; open: (d: Doc) => void }) {
  return (
    <div className="usedIn">
      <b>Używane w treściach</b>
      {docs.map((d) => (
        <button
          type="button"
          className="sectionRow"
          key={d.id}
          onClick={() => open(d)}
        >
          <PenLine />
          {d.title}
          <small>{d.lang.toUpperCase()}</small>
        </button>
      ))}
    </div>
  );
}

/** Pytanie w bazie: nowe, przeniesione z treści albo edytowane. */
export function QuestionForm({
  state,
  act,
  entry,
  start,
  lang: initialLang,
  except,
  open,
  close,
  saved,
}: Common & {
  entry?: FaqEntry;
  start?: { q: string; a: string };
  lang: Lang;
  /** Otwarty dokument: podmienia pytanie sam, żeby nie zmienić swojego pliku. */
  except?: string;
  open?: (doc: Doc) => void;
  close: () => void;
  saved?: (id: string) => void;
}) {
  const [initial] = useState(() => ({
    q: { ...empty, ...entry?.q, ...(start && { [initialLang]: start.q }) },
    a: { ...empty, ...entry?.a, ...(start && { [initialLang]: start.a }) },
  }));
  const [data, set] = useState(initial),
    [lang, setLang] = useState(initialLang),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  const [revision] = useState(state.faq.revision);
  const dirty = JSON.stringify(data) !== JSON.stringify(initial);
  useProtection(dirty);
  const docs = entry ? questionUse(state, entry.id) : [];
  const leave = () => {
    if (!busy && (!dirty || confirm("Odrzucić niezapisane zmiany?"))) close();
  };
  async function send(action: "save" | "delete") {
    wait(true);
    err("");
    try {
      const result = await act(
        "faq",
        {
          action,
          revision,
          except,
          question: { id: entry?.id ?? null, data },
        },
        action === "delete" ? "Usunięto pytanie" : "Zapisano pytanie w bazie",
      );
      if (action === "save") saved?.(result.entry);
      close();
    } catch (e) {
      err((e as Error).message);
      wait(false);
    }
  }
  return createPortal(
    <Modal
      title={entry ? "Edytuj pytanie z bazy" : "Dodaj pytanie do bazy"}
      close={leave}
    >
      <form
        className="questionForm editMain"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          send("save");
        }}
      >
        <LangTabs
          id="question"
          label="Język pytania"
          value={lang}
          change={setLang}
          tab={(l) =>
            data.q[l].trim() && data.a[l].trim()
              ? {}
              : { note: "brak wersji", missing: true }
          }
        />
        <div
          role="tabpanel"
          id="question-panel"
          aria-labelledby={"question-tab-" + lang}
        >
          <label>
            Pytanie
            <input
              aria-label={"Pytanie · " + languages[lang]}
              maxLength={300}
              value={data.q[lang]}
              onChange={(e) =>
                set({ ...data, q: { ...data.q, [lang]: e.target.value } })
              }
            />
          </label>
          <label>
            Odpowiedź
            <textarea
              aria-label={"Odpowiedź · " + languages[lang]}
              rows={5}
              maxLength={5000}
              value={data.a[lang]}
              onChange={(e) =>
                set({ ...data, a: { ...data.a, [lang]: e.target.value } })
              }
            />
          </label>
        </div>
        {docs.length > 0 && (
          <small>
            Zmiana pojawi się we wszystkich treściach z tym pytaniem (
            {docs.length}).
          </small>
        )}
        {open && docs.length > 0 && <Uses docs={docs} open={open} />}
        {error && <p role="alert">{error}</p>}
        <div className="between wrap">
          {entry && !docs.length ? (
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() => {
                if (confirm("Usunąć pytanie z bazy?")) send("delete");
              }}
            >
              <Trash2 />
              Usuń
            </button>
          ) : (
            <span />
          )}
          <button
            className="btn primary"
            type="submit"
            disabled={busy || (!dirty && !start)}
          >
            <Save />
            {busy ? "Zapisywanie…" : "Zapisz w bazie"}
          </button>
        </div>
      </form>
    </Modal>,
    document.body,
  );
}

/** Treści → Pytania FAQ */
export function FaqBase({
  state,
  act,
  open,
}: Common & { open: (doc: Doc) => void }) {
  const [lang, setLang] = useState<Lang>("pl"),
    [q, search] = useState(""),
    [source, filter] = useState(""),
    [form, edit] = useState<{
      entry?: FaqEntry;
      start?: { q: string; a: string };
    }>();
  const all = useMemo(() => questions(state, lang, true), [state, lang]);
  const list = searchQuestions(
    all.filter((x) =>
      source === "archive"
        ? x.entry?.archived
        : !x.entry?.archived && (!source || (source === "base") === !!x.entry),
    ),
    q,
  );
  return (
    <>
      <div className="between wrap heading">
        <h1>Pytania FAQ</h1>
        <button className="btn primary" onClick={() => edit({})}>
          <Plus />
          Nowe pytanie
        </button>
      </div>
      <section className="panel pad">
        <LangTabs id="faq" label="Język pytań" value={lang} change={setLang} />
        <div role="tabpanel" id="faq-panel" aria-labelledby={"faq-tab-" + lang}>
          <div className="tools">
            <Filter
              value={q}
              change={search}
              placeholder="Szukaj pytań i odpowiedzi…"
            />
            <select
              aria-label="Źródło pytań"
              value={source}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">Wszystkie pytania</option>
              <option value="base">Wspólna baza</option>
              <option value="own">Tylko w treściach</option>
              <option value="archive">Archiwum</option>
            </select>
          </div>
          <p className="libraryNote">
            Pytanie z bazy możesz dodać do wielu wpisów i stron, a poprawka
            zmieni je wszędzie. Pytanie wpisane w treści trafi do bazy, gdy je
            otworzysz i zapiszesz.
          </p>
          <QuestionList
            key={JSON.stringify([lang, q, source])}
            {...{ state, act, lang, list, edit }}
            archive={source === "archive"}
          />
        </div>
      </section>
      {form && (
        <QuestionForm
          {...{ state, act, lang, open }}
          {...form}
          close={() => edit(undefined)}
        />
      )}
    </>
  );
}
function QuestionList({
  state,
  act,
  lang,
  list,
  archive,
  edit,
}: Common & {
  lang: Lang;
  list: Question[];
  archive: boolean;
  edit: (form: { entry?: FaqEntry; start?: { q: string; a: string } }) => void;
}) {
  const [selected, select] = useState(new Set<string>()),
    [bulk, setBulk] = useState<Operation>();
  const chosen = list.filter((x) => selected.has(x.key));
  const used = new Set(chosen.flatMap((x) => x.docs.map((d) => d.id))).size;
  return (
    <>
      <Paginate items={list}>
        {(slice) => (
          <>
            <BulkBar
              slice={slice.map((x) => x.key)}
              all={list.map((x) => x.key)}
              {...{ selected, select }}
              hint="Dotyczy pytania we wszystkich językach"
            >
              <BulkButtons
                actions={[archive ? "restore" : "archive", "delete"]}
                run={setBulk}
              />
            </BulkBar>
            {slice.map((item) => (
              <div className="questionRow" key={item.key}>
                <input
                  type="checkbox"
                  className="postCheck"
                  aria-label={"Zaznacz: " + item.q}
                  checked={selected.has(item.key)}
                  onChange={() => select(toggled(selected, item.key))}
                />
                <button
                  className="questionOpen"
                  onClick={() =>
                    edit(
                      item.entry
                        ? { entry: item.entry }
                        : { start: { q: item.q, a: item.a } },
                    )
                  }
                >
                  <span>
                    <b>{item.q}</b>
                    <small>{item.a}</small>
                  </span>
                  <span className="questionInfo">
                    <Badge item={item} lang={lang} />
                    <small>
                      {item.entry ? uses(item.docs.length) : item.docs[0].title}
                    </small>
                  </span>
                </button>
              </div>
            ))}
          </>
        )}
      </Paginate>
      {bulk && (
        <BulkConfirm
          action={bulk}
          permanent={false}
          title={
            {
              archive: "Archiwizować wybrane pytania?",
              restore: "Przywrócić wybrane pytania?",
              delete: "Usunąć wybrane pytania?",
            }[bulk]
          }
          note={
            {
              archive:
                "Pytania znikną ze stron i z wyszukiwarki pytań. Przywrócisz je z filtra „Archiwum”.",
              restore:
                "Pytania wrócą do bazy i na strony, w których były używane.",
              delete:
                "Pytania znikną z bazy" +
                (used ? " i z treści (" + used + ")" : "") +
                ". Poprzednie wersje plików będą w Historii zmian. Strona bez własnych pytań pokaże FAQ z szablonu, jeśli go ma.",
            }[bulk]
          }
          items={chosen.map((x) => ({
            key: x.key,
            title: x.q,
            note: uses(x.docs.length),
          }))}
          submit={async () => {
            await act(
              "faq",
              {
                action: bulk,
                revision: state.faq.revision,
                questions: chosen.map((x) =>
                  x.entry ? { id: x.entry.id } : { lang, q: x.q },
                ),
              },
              {
                archive: "Zarchiwizowano pytania",
                restore: "Przywrócono pytania",
                delete: "Usunięto pytania",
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

function Badge({ item, lang }: { item: Question; lang: Lang }) {
  if (item.missing)
    return <span className="badge warn">Brak wersji {lang.toUpperCase()}</span>;
  return item.entry ? (
    <span className="badge">Z bazy</span>
  ) : (
    <span className="badge plain">Z treści</span>
  );
}

/** Pytania i odpowiedzi w edytorze wpisu lub strony. */
export function DocumentFaq({
  state,
  act,
  doc,
  title,
  template,
  change,
}: Common & {
  doc: Doc;
  title: string;
  template: { q: string; a: string }[];
  change: (update: (list: FaqItem[]) => FaqItem[]) => void;
}) {
  const { lang } = doc;
  const { faq } = doc.data;
  const items = useMemo(() => faq || [], [faq]);
  const [picker, showPicker] = useState(false),
    [form, edit] = useState<{
      entry?: FaqEntry;
      start?: { q: string; a: string };
      /** Pozycja własnego pytania, które przechodzi do bazy. */
      index?: number;
    }>(),
    [opened, setOpened] = useState<number>(),
    [error, err] = useState("");
  const available = useMemo(() => {
    const used = items.flatMap((x) => (x.id === undefined ? [x.q] : []));
    return questions(state, lang).filter(
      (x) =>
        !items.some((i) => i.id !== undefined && i.id === x.entry?.id) &&
        !used.some((q) => same(q, x.q)) &&
        (x.entry || x.docs.some((d) => d.id !== doc.id)),
    );
  }, [state, lang, items, doc.id]);
  const deferred = useDeferredValue(doc);
  const hints = useMemo(
    () =>
      suggestQuestions(available, {
        title,
        data: deferred.data,
        body: deferred.body,
      }),
    [available, title, deferred],
  );
  const patch = (index: number, value: FaqItem) =>
    change((list) => list.map((x, i) => (i === index ? value : x)));
  const append = (item: FaqItem) => change((list) => [...list, item]);

  async function pick(item: Question) {
    err("");
    if (item.entry) return append({ id: item.entry.id });
    // Pytanie z innej treści staje się wspólne, więc jest tylko jedna wersja.
    try {
      const result = await act(
        "faq",
        {
          action: "save",
          revision: state.faq.revision,
          except: doc.id,
          question: {
            id: null,
            data: {
              q: { ...empty, [lang]: item.q },
              a: { ...empty, [lang]: item.a },
            },
          },
        },
        "Dodano pytanie do wspólnej bazy",
      );
      append({ id: result.entry });
    } catch (e) {
      err((e as Error).message);
    }
  }
  return (
    <details className="docGroup" open>
      <summary>
        <span>
          Pytania i odpowiedzi
          {items.length > 0 && <small> ({items.length})</small>}
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="editMain documentFaq">
        <div className="faqActions">
          <button className="textlink" onClick={() => showPicker(true)}>
            <Search />
            Wybierz z bazy
          </button>
          <button
            className="textlink"
            onClick={() => {
              append({ q: "", a: "" });
              setOpened(items.length);
            }}
          >
            <Plus />
            Dodaj FAQ
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {!items.length && template.length > 0 && (
          <div className="inherited">
            <small>
              Strona korzysta z FAQ szablonu. Własna lista zastąpi je na tej
              stronie.
            </small>
            {template.map(({ q, a }, i) => (
              <details key={i}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
            <button className="textlink" onClick={() => change(() => template)}>
              Skopiuj FAQ do edycji
            </button>
          </div>
        )}
        {items.map((item, i) => {
          const entry = state.faq.list.find((x) => x.id === item.id);
          const missing = item.id !== undefined && !entry?.q[lang];
          const other = entry && langs.find((l) => entry.q[l]);
          const question =
            item.id === undefined
              ? item.q
              : entry?.q[lang] || (other && entry.q[other]) || item.id;
          const remove = (
            <button
              className="icon"
              title="Usuń pytanie"
              onClick={() => {
                setOpened(undefined);
                change((list) => list.filter((_, k) => k !== i));
              }}
            >
              <Trash2 />
            </button>
          );
          return (
            <details
              className="faqItem"
              key={item.id ?? i}
              open={opened === i}
              onToggle={(e) => {
                if (e.currentTarget.open) setOpened(i);
                else setOpened((now) => (now === i ? undefined : now));
              }}
            >
              <summary>
                <span>{question || "Nowe pytanie"}</span>
                {entry?.archived ? (
                  <span className="badge warn">W archiwum</span>
                ) : missing ? (
                  <span className="badge warn">
                    Brak wersji {lang.toUpperCase()}
                  </span>
                ) : (
                  entry && <span className="badge">Z bazy</span>
                )}
                <ChevronDown size={16} />
              </summary>
              {item.id !== undefined ? (
                <div className="faqShared">
                  <p>
                    {entry?.archived
                      ? "To pytanie nie wyświetla się na stronie. Przywrócisz je w Pytania FAQ → Archiwum."
                      : missing
                        ? "To pytanie nie wyświetli się na stronie, dopóki nie dodasz wersji w tym języku."
                        : entry!.a[lang]}
                  </p>
                  <div className="faqActions">
                    {entry && (
                      <button
                        className="textlink"
                        onClick={() => edit({ entry })}
                      >
                        <PenLine />
                        {missing ? "Dodaj tłumaczenie" : "Edytuj w bazie"}
                      </button>
                    )}
                    {entry && !missing && (
                      <button
                        className="textlink"
                        title="Pytanie przestanie korzystać ze wspólnej bazy"
                        onClick={() =>
                          patch(i, { q: entry.q[lang], a: entry.a[lang] })
                        }
                      >
                        Zmień tylko tutaj
                      </button>
                    )}
                    {remove}
                  </div>
                </div>
              ) : (
                <div className="faq">
                  <div className="between">
                    <input
                      autoFocus={!item.q && opened === i}
                      placeholder="Pytanie"
                      aria-label={"Pytanie " + (i + 1)}
                      value={item.q}
                      onChange={(e) => patch(i, { ...item, q: e.target.value })}
                    />
                    {remove}
                  </div>
                  <textarea
                    aria-label={"Odpowiedź " + (i + 1)}
                    placeholder="Odpowiedź"
                    value={item.a}
                    onChange={(e) => patch(i, { ...item, a: e.target.value })}
                  />
                  <div className="faqActions">
                    <button
                      className="textlink"
                      disabled={!item.q.trim() || !item.a.trim()}
                      onClick={() =>
                        edit({ start: { q: item.q, a: item.a }, index: i })
                      }
                    >
                      <BookmarkPlus />
                      Dodaj do bazy
                    </button>
                    <small>Teraz tylko w tej treści</small>
                  </div>
                </div>
              )}
            </details>
          );
        })}
        {hints.length > 0 && (
          <div className="faqHints">
            <b>
              <Lightbulb size={16} />
              Pasują do treści
            </b>
            {hints.map((item) => (
              <PickRow key={item.key} item={item} pick={() => pick(item)} />
            ))}
          </div>
        )}
        {picker && (
          <QuestionPicker
            list={available}
            hints={hints}
            lang={lang}
            error={error}
            pick={pick}
            create={(q) => {
              showPicker(false);
              edit({ start: { q, a: "" } });
            }}
            close={() => showPicker(false)}
          />
        )}
        {form && (
          <QuestionForm
            {...{ state, act, lang }}
            entry={form.entry}
            start={form.start}
            except={doc.id}
            close={() => edit(undefined)}
            saved={(id) => {
              if (form.entry) return;
              if (form.index === undefined) append({ id });
              else patch(form.index, { id });
            }}
          />
        )}
      </div>
    </details>
  );
}

function PickRow({ item, pick }: { item: Question; pick: () => void }) {
  return (
    <div className="pickRow">
      <details>
        <summary>{item.q}</summary>
        <p>{item.a}</p>
        {!item.entry && <small>Z treści: {item.docs[0].title}</small>}
      </details>
      <button
        type="button"
        className="btn"
        aria-label={"Dodaj pytanie: " + item.q}
        onClick={pick}
      >
        <Plus />
        Dodaj
      </button>
    </div>
  );
}

function QuestionPicker({
  list,
  hints,
  lang,
  error,
  pick,
  create,
  close,
}: {
  list: Question[];
  hints: Question[];
  lang: Lang;
  error: string;
  pick: (item: Question) => void;
  create: (q: string) => void;
  close: () => void;
}) {
  const [q, search] = useState("");
  const found = q.trim()
    ? searchQuestions(list, q)
    : [...hints, ...list.filter((x) => !hints.includes(x))];
  const shown = found.slice(0, 30);
  return createPortal(
    <Modal title={"Pytania FAQ · " + languages[lang]} close={close} large>
      <div className="tools">
        <Filter
          value={q}
          change={search}
          placeholder="Szukaj pytań i odpowiedzi…"
        />
        <button className="btn" onClick={() => create(q.trim())}>
          <Plus />
          Nowe pytanie
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="pickList">
        {shown.map((item, i) => (
          <div key={item.key}>
            {!q.trim() &&
              hints.length > 0 &&
              (i === 0 || i === hints.length) && (
                <h3>{i ? "Pozostałe pytania" : "Pasują do treści"}</h3>
              )}
            <PickRow item={item} pick={() => pick(item)} />
          </div>
        ))}
        {!found.length && (
          <p className="empty">
            Nie ma takiego pytania. Możesz dodać je przyciskiem „Nowe pytanie”.
          </p>
        )}
        {found.length > shown.length && (
          <small>
            Widać 30 z {found.length} pytań. Wpisz słowo, aby zawęzić listę.
          </small>
        )}
      </div>
    </Modal>,
    document.body,
  );
}
