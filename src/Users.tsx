import { useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  ImagePlus,
  PenLine,
  Plus,
  Save,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  type Action,
  type Author,
  type Doc,
  type Lang,
  type State,
  authorLinks,
  authorName,
  findAuthor,
  imageId,
  langs,
  languages,
  picture,
} from "./model";
import { LangTabs, Library, Modal } from "./parts";
import { useProtection } from "./protection";
import "./users.css";

const empty = { pl: "", en: "", es: "" };
const blank: Author = {
  id: "",
  firstName: "",
  lastName: "",
  role: empty,
  bio: empty,
  links: {
    website: "",
    facebook: "",
    youtube: "",
    instagram: "",
    linkedin: "",
  },
};

function Avatar({ author }: { author: Author }) {
  return author.photo ? (
    <img className="avatar" src={picture(imageId(author.photo))} alt="" />
  ) : (
    <span className="avatar">
      <UserRound />
    </span>
  );
}

export function Users({
  state,
  act,
  open,
}: {
  state: State;
  act: Action;
  open: (doc: Doc) => void;
}) {
  const [selected, select] = useState<Author>();
  const { list } = state.authors;
  const posts = state.docs.filter((d) => d.type === "blog");
  const postsOf = (author: Author) =>
    posts.filter((d) => findAuthor(state, d.data.author)?.id === author.id);
  if (selected)
    return (
      <UserForm
        key={selected.id}
        initial={selected}
        posts={selected.id ? postsOf(selected) : []}
        close={() => {
          select(undefined);
          window.scrollTo(0, 0);
        }}
        {...{ state, act, open }}
      />
    );
  return (
    <>
      <div className="between wrap heading">
        <h1>Użytkownicy</h1>
        <button className="btn primary" onClick={() => select(blank)}>
          <Plus />
          Dodaj użytkownika
        </button>
      </div>
      <section className="panel pad">
        <p className="usersNote">
          Autorzy treści na stronie. Profil nie daje dostępu do logowania w
          Nexusie.
        </p>
        {list.map((author) => {
          const count = postsOf(author).length;
          return (
            <button
              className="userRow"
              key={author.id}
              onClick={() => {
                select(author);
                window.scrollTo(0, 0);
              }}
            >
              <Avatar author={author} />
              <span className="userName">
                <b>{authorName(author)}</b>
                <small>
                  {[author.owner && "Właściciel strony", author.role.pl]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <span className="userBios">
                {langs.map((lang) => (
                  <span
                    key={lang}
                    className={author.bio[lang] ? "" : "missing"}
                    title={
                      languages[lang] +
                      (author.bio[lang] ? " · bio uzupełnione" : " · brak bio")
                    }
                  >
                    {lang.toUpperCase()}
                  </span>
                ))}
              </span>
              <small className="userPosts">Wpisy: {count}</small>
              <ChevronRight size={17} />
            </button>
          );
        })}
        {!list.length && (
          <p className="empty">
            Nie ma jeszcze profili. Pierwszy dodany użytkownik będzie
            właścicielem strony.
          </p>
        )}
      </section>
    </>
  );
}

function UserForm({
  initial,
  posts,
  state,
  act,
  open,
  close,
}: {
  initial: Author;
  posts: Doc[];
  state: State;
  act: Action;
  open: (doc: Doc) => void;
  close: () => void;
}) {
  const [author, set] = useState(initial);
  const [lang, setLang] = useState<Lang>("pl");
  const [library, pick] = useState(false);
  const [busy, wait] = useState(false);
  const [error, err] = useState("");
  // A conflict must be detected against the file seen when editing started.
  const [revision] = useState(state.authors.revision);
  const isNew = !initial.id;
  const dirty = JSON.stringify(author) !== JSON.stringify(initial);
  useProtection(dirty);
  const patch = (data: Partial<Author>) => set({ ...author, ...data });
  const custom = posts.filter((d) => d.data.authorBio?.trim());

  async function send(action: "save" | "delete", message: string) {
    wait(true);
    err("");
    const { id, owner, ...data } = author;
    try {
      await act(
        "author",
        { action, revision, author: { id: id || null, data } },
        message,
      );
      close();
    } catch (e) {
      err((e as Error).message);
      window.scrollTo(0, 0);
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="userForm"
      onSubmit={(e) => {
        e.preventDefault();
        send("save", isNew ? "Dodano użytkownika" : "Zapisano profil");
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
            Wszyscy użytkownicy
          </button>
          <h1>{isNew ? "Nowy użytkownik" : authorName(initial)}</h1>
        </div>
        <button className="btn primary" type="submit" disabled={busy || !dirty}>
          <Save />
          {busy ? "Zapisywanie…" : "Zapisz profil"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <section className="panel editMain">
        <h2>Dane</h2>
        <div className="userPhoto">
          <Avatar author={author} />
          <div>
            <button type="button" className="btn" onClick={() => pick(true)}>
              <ImagePlus />
              {author.photo ? "Zmień zdjęcie" : "Wybierz zdjęcie"}
            </button>
            {author.photo && (
              <button
                type="button"
                className="textlink"
                onClick={() => patch({ photo: undefined })}
              >
                Usuń zdjęcie
              </button>
            )}
            {author.owner && (
              <small>
                W ramce autora najlepiej wygląda postać wycięta z tła.
              </small>
            )}
          </div>
        </div>
        <div className="pair">
          <label>
            Imię
            <input
              required
              maxLength={60}
              value={author.firstName}
              onChange={(e) => patch({ firstName: e.target.value })}
            />
          </label>
          <label>
            Nazwisko
            <input
              required={author.owner}
              maxLength={60}
              value={author.lastName}
              onChange={(e) => patch({ lastName: e.target.value })}
            />
          </label>
        </div>
      </section>
      <section className="panel editMain">
        <div>
          <h2>Bio autora</h2>
          <p>
            Widoczne przy wszystkich wpisach tej osoby. Inne bio dla
            pojedynczego wpisu ustawisz w jego edycji, w sekcji „Bio autora”.
          </p>
        </div>
        <LangTabs
          id="bio"
          label="Język bio"
          value={lang}
          change={setLang}
          tab={(l) =>
            author.bio[l].trim() ? {} : { note: "brak bio", missing: true }
          }
        />
        <div
          className="bioPanel"
          role="tabpanel"
          id="bio-panel"
          aria-labelledby={"bio-tab-" + lang}
        >
          <label>
            Funkcja
            <input
              aria-label={"Funkcja · " + languages[lang]}
              maxLength={120}
              placeholder="Np. Konsultant SEO"
              value={author.role[lang]}
              onChange={(e) =>
                patch({ role: { ...author.role, [lang]: e.target.value } })
              }
            />
          </label>
          <label>
            Bio
            <textarea
              aria-label={"Bio · " + languages[lang]}
              rows={3}
              maxLength={1500}
              placeholder="Bez bio w tym języku ramka pokaże tylko dane autora."
              value={author.bio[lang]}
              onChange={(e) =>
                patch({ bio: { ...author.bio, [lang]: e.target.value } })
              }
            />
            <small>{author.bio[lang].length} znaków</small>
          </label>
        </div>
      </section>
      <section className="panel editMain">
        <div>
          <h2>Linki</h2>
          {author.owner && (
            <p>Z tych profili korzysta też strona „O mnie” i opinie.</p>
          )}
        </div>
        <div className="pair">
          {Object.entries(authorLinks).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="url"
                pattern="https://.+"
                title="Adres zaczynający się od https://"
                placeholder="https://"
                required={author.owner && key === "linkedin"}
                value={author.links[key as keyof typeof authorLinks]}
                onChange={(e) =>
                  patch({ links: { ...author.links, [key]: e.target.value } })
                }
              />
            </label>
          ))}
        </div>
      </section>
      {custom.length > 0 && (
        <section className="panel editMain">
          <h2>Wpisy z własnym bio</h2>
          <div>
            {custom.map((doc) => (
              <button
                type="button"
                className="sectionRow"
                key={doc.id}
                onClick={() => open(doc)}
              >
                <PenLine />
                {doc.title}
                <small>{doc.lang.toUpperCase()}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {!isNew && !author.owner && (
        <div className="userDelete">
          <button
            type="button"
            className="btn danger"
            disabled={busy || posts.length > 0}
            onClick={() => {
              if (confirm("Usunąć profil „" + authorName(initial) + "”?"))
                send("delete", "Usunięto użytkownika");
            }}
          >
            <Trash2 />
            Usuń użytkownika
          </button>
          {posts.length > 0 && (
            <small>
              Najpierw zmień autora w przypisanych wpisach ({posts.length}).
            </small>
          )}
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
