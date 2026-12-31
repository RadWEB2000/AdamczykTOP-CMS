import {
  useState,
  useRef,
  useLayoutEffect,
  useImperativeHandle,
  type Ref,
} from "react";
import {
  Bold,
  Italic,
  Strikethrough,
  Quote,
  Link2,
  Unlink,
  ImagePlus,
  WandSparkles,
  List,
  ListOrdered,
  Undo2,
  Redo2,
  CodeXml,
  PenLine,
  CornerDownLeft,
  Trash2,
} from "lucide-react";
import DOMPurify from "dompurify";
import {
  EditorState,
  NodeSelection,
  Plugin,
  TextSelection,
  type Command,
} from "prosemirror-state";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import {
  baseKeymap,
  lift,
  setBlockType,
  toggleMark,
  wrapIn,
} from "prosemirror-commands";
import {
  closeHistory,
  undo,
  redo,
  history,
  undoDepth,
  redoDepth,
} from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import {
  liftListItem,
  sinkListItem,
  splitListItem,
  wrapInList,
} from "prosemirror-schema-list";
import {
  inputRules,
  wrappingInputRule,
  textblockTypeInputRule,
  undoInputRule,
} from "prosemirror-inputrules";
import type { Node as DocNode } from "prosemirror-model";
import { schema, readMarkdown, writeMarkdown, validLink } from "./richMarkdown";
import { Modal } from "./parts";
import type { Action, State } from "./model";
import type { Embed } from "./embeds";
import { type Gallery, EmbedDialog, GalleryDialog } from "./BlockDialogs";
import {
  type CodeRange,
  codeLabel,
  codeLanguage,
  codeLanguages,
  codeRanges,
} from "./codeHighlight";
import { createPortal } from "react-dom";
import {
  Plus,
  Heading2,
  Pilcrow,
  Table2,
  MessageSquareQuote,
  Megaphone,
  Library,
  ArrowUp,
  ArrowDown,
  Copy,
  ChevronRight,
  Images,
  MonitorPlay,
  SquareCode,
  ExternalLink,
} from "lucide-react";
import "prosemirror-view/style/prosemirror.css";
import "./bodyEditor.css";

const snippets: Record<string, string> = {
  Akapit: "",
  Nagłówek: "## Nagłówek",
  "Lista punktowana": "- Element",
  Cytat: "> Cytat",
  Kod: "```html\n\n```",
  "Link PMA":
    '<aside class="pma">\n\nZobacz [powiązany artykuł](/blog).\n\n</aside>',
  "Komentarz eksperta":
    '<aside class="expert">\n\nKomentarz\n\n<footer>\n\n<span><strong>Imię i nazwisko</strong>Stanowisko</span>\n\n</footer>\n</aside>',
  "Wezwanie do działania":
    '<aside class="article-cta">\n\n**Nagłówek**\n\nOpis\n\n[Skontaktuj się](/kontakt)\n\n</aside>',
  Tabela: "| Nazwa | Opis |\n| --- | --- |\n| Przykład | Treść |",
  Źródła:
    '<section class="sources">\n\n## Źródła\n\n1. [*Wydawca* Tytuł](https://example.org)\n\n</section>',
};

const { nodes, marks } = schema;

/** Selects a block without text, or puts the caret inside the block. */
function caret(doc: DocNode, pos: number) {
  return doc.nodeAt(pos)?.isAtom
    ? NodeSelection.create(doc, pos)
    : TextSelection.near(doc.resolve(pos + 1));
}

function ancestor(state: EditorState, name: string) {
  const { $from } = state.selection;
  for (let i = $from.depth; i > 0; i--)
    if ($from.node(i).type.name === name) return i;
  return 0;
}

// Unchanged blocks keep the same node, so typing re-colors only the edited one.
const colored = new WeakMap<DocNode, CodeRange[]>();
const codeColors = new Plugin<DecorationSet>({
  state: {
    init: (_, state) => colorCode(state.doc),
    apply: (tr, set) => (tr.docChanged ? colorCode(tr.doc) : set),
  },
  props: {
    decorations(state) {
      return this.getState(state);
    },
  },
});
function colorCode(doc: DocNode) {
  const list: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type !== nodes.code_block) return !node.isTextblock;
    let ranges = colored.get(node);
    if (!ranges) {
      ranges = codeRanges(node.textContent, node.attrs.params);
      colored.set(node, ranges);
    }
    list.push(
      Decoration.node(pos, pos + node.nodeSize, {
        "data-language": codeLabel(node.attrs.params),
      }),
      ...ranges.map((r) =>
        Decoration.inline(pos + 1 + r.from, pos + 1 + r.to, { class: r.class }),
      ),
    );
    return false;
  });
  return DecorationSet.create(doc, list);
}

function plugins(link: Command) {
  return [
    codeColors,
    history(),
    inputRules({
      rules: [
        textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading, (m) => ({
          level: m[1].length,
        })),
        wrappingInputRule(/^[-*]\s$/, nodes.bullet_list, { tight: true }),
        wrappingInputRule(/^1\.\s$/, nodes.ordered_list, { tight: true }),
        wrappingInputRule(/^>\s$/, nodes.blockquote),
      ],
    }),
    keymap({
      "Mod-z": undo,
      "Mod-Shift-z": redo,
      "Mod-y": redo,
      "Mod-b": toggleMark(marks.strong),
      "Mod-i": toggleMark(marks.em),
      "Mod-k": link,
      "Mod-Alt-2": setBlockType(nodes.heading, { level: 2 }),
      "Mod-Alt-3": setBlockType(nodes.heading, { level: 3 }),
      "Mod-Alt-0": setBlockType(nodes.paragraph),
      Backspace: undoInputRule,
      Enter: splitListItem(nodes.list_item),
      Tab: sinkListItem(nodes.list_item),
      "Shift-Tab": liftListItem(nodes.list_item),
      "Shift-Enter": (state, dispatch) => {
        if (state.selection.$from.parent.type !== nodes.paragraph) return false;
        dispatch?.(
          state.tr
            .replaceSelectionWith(nodes.hard_break.create())
            .scrollIntoView(),
        );
        return true;
      },
    }),
    keymap(baseKeymap),
  ];
}

function selectedLink(state: EditorState) {
  const { $from, empty } = state.selection;
  let { from, to } = state.selection;
  const link =
    marks.link.isInSet($from.marks()) ||
    marks.link.isInSet($from.nodeAfter?.marks || []);
  if (link && empty) {
    const first = $from.start();
    const parent = $from.parent;
    let left = from - first,
      right = left;
    while (left > 0 && link.isInSet(parent.childBefore(left).node!.marks))
      left = parent.childBefore(left).offset;
    while (right < parent.content.size) {
      const after = parent.childAfter(right);
      if (!after.node || !link.isInSet(after.node.marks)) break;
      right = after.offset + after.node.nodeSize;
    }
    from = first + left;
    to = first + right;
  }
  return {
    from,
    to,
    href: String(link?.attrs.href || ""),
    text: state.doc.textBetween(from, to),
    exists: !!link,
  };
}

export type BodyHandle = { image: (src: string, alt: string) => void };
type Props = {
  ref: Ref<BodyHandle>;
  value: string;
  change: (value: string) => void;
  pick: () => void;
  generate: () => void;
  slots: Record<
    "toolbar" | "inspector" | "footer" | "stats",
    HTMLDivElement | null
  >;
  selectBlock: () => void;
  openBlock: () => void;
  state: State;
  act: Action;
  relative: (id: string) => string;
};

export default function BodyEditor({
  ref,
  value,
  change,
  pick,
  generate,
  slots,
  selectBlock,
  openBlock,
  state: cms,
  act,
  relative,
}: Props) {
  const [gallery, editGallery] = useState<{ value: Gallery; edit: boolean }>();
  const [embed, editEmbed] = useState<{ value?: Embed }>();
  const insertion = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const view = useRef<EditorView | null>(null);
  const [snapshot, update] = useState<EditorState>();
  const [source, setSource] = useState(false);
  const [unsupported, warn] = useState(false);
  const [link, editLink] = useState<ReturnType<typeof selectedLink>>();
  const last = useRef(value);

  useLayoutEffect(() => {
    // Keep the live selection and undo history when React receives our own changes.
    if (source || !host.current || (view.current && last.current === value))
      return;
    let doc;
    try {
      doc = readMarkdown(value);
    } catch {
      warn(true);
      setSource(true);
      return;
    }
    const original = doc;
    last.current = value;
    const state = EditorState.create({
      doc,
      plugins: plugins((state) => {
        editLink(selectedLink(state));
        return true;
      }),
    });
    view.current?.destroy();
    view.current = new EditorView(host.current, {
      state,
      attributes: {
        role: "textbox",
        "aria-label": "Treść wizualna",
        "aria-multiline": "true",
        spellcheck: "true",
      },
      scrollThreshold: { top: 70, bottom: 30, left: 0, right: 0 },
      scrollMargin: { top: 90, bottom: 50, left: 0, right: 0 },
      decorations(state) {
        const { $from, $to } = state.selection;
        if (!$from.depth || $from.index(0) !== $to.index(0)) return null;
        return DecorationSet.create(state.doc, [
          Decoration.node($from.before(1), $from.after(1), {
            class: "activeBlock",
          }),
        ]);
      },
      transformPastedHTML: (html) =>
        DOMPurify.sanitize(html, {
          USE_PROFILES: { html: true },
          FORBID_TAGS: ["style", "form", "input", "button"],
          FORBID_ATTR: ["style"],
        }),
      dispatchTransaction(this: EditorView, tr) {
        const next = this.state.apply(tr);
        this.updateState(next);
        update(next);
        if (tr.docChanged) {
          last.current = next.doc.eq(original)
            ? value
            : writeMarkdown(next.doc);
          change(last.current);
        }
      },
    });
    update(state);
    warn(false);
  }, [source, value]);

  useLayoutEffect(
    () => () => {
      view.current?.destroy();
      view.current = null;
    },
    [],
  );

  function insert(before: string, after = "", text = "") {
    const area = input.current;
    if (!area) return;
    const { selectionStart: start, selectionEnd: end } = area;
    const selected = value.slice(start, end) || text;
    change(
      value.slice(0, start) + before + selected + after + value.slice(end),
    );
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  }

  useImperativeHandle(ref, () => ({
    image(src, alt) {
      if (source) {
        insert("![", "](<" + src + ">)", alt.replace(/[\[\]\\\r\n]/g, ""));
        return;
      }
      const editor = view.current!;
      const { selection } = editor.state;
      if (
        selection.$from.parent.type === nodes.code_block ||
        (selection instanceof NodeSelection && selection.node.isBlock)
      ) {
        block("");
      }
      const tr = editor.state.tr.replaceSelectionWith(
        nodes.image.create({ src, alt }),
      );
      editor.dispatch(
        tr
          .setSelection(NodeSelection.create(tr.doc, tr.selection.from - 1))
          .scrollIntoView(),
      );
      editor.focus();
    },
  }));

  const state = snapshot;
  function run(command: Command) {
    const editor = view.current!;
    command(editor.state, editor.dispatch, editor);
    editor.focus();
  }
  function block(name: string) {
    if (source) return insert("\n\n" + snippets[name] + "\n\n");
    place(
      name && name !== "Akapit"
        ? name === "Nagłówek"
          ? nodes.heading.create({ level: 2 })
          : readMarkdown(snippets[name]).firstChild!
        : nodes.paragraph.create(),
    );
  }
  function place(newBlock: DocNode) {
    const editor = view.current!;
    const { tr, selection } = editor.state;
    const { $from } = selection;
    const empty =
      $from.depth === 1 &&
      $from.parent.type === nodes.paragraph &&
      !$from.parent.content.size;
    const end = $from.depth ? $from.after(1) : selection.to;
    const start = empty ? $from.before(1) : end;
    closeHistory(tr).replaceWith(start, end, newBlock);
    editor.dispatch(tr.setSelection(caret(tr.doc, start)).scrollIntoView());
    editor.focus();
  }
  /** Inserts a gallery or an embed, or updates the selected one. */
  function applyBlock(type: "gallery" | "embed", attrs: Gallery | Embed) {
    const node = nodes[type].create(attrs);
    editGallery(undefined);
    editEmbed(undefined);
    if (source)
      return insert(
        "\n\n" + writeMarkdown(nodes.doc.create(null, node)).trim() + "\n\n",
      );
    if (media?.type !== nodes[type]) return place(node);
    const editor = view.current!;
    const { from, to } = editor.state.selection;
    const tr = closeHistory(editor.state.tr).replaceWith(from, to, node);
    editor.dispatch(tr.setSelection(caret(tr.doc, from)).scrollIntoView());
    editor.focus();
  }
  function applyLink(remove = false) {
    if (!link) return;
    const { from, to, text } = link,
      href = link.href.trim();
    const editor = view.current!;
    const tr = editor.state.tr.removeMark(from, to, marks.link);
    if (!remove) {
      const label = text.trim() || href;
      if (label !== tr.doc.textBetween(from, to))
        tr.insertText(label, from, to);
      tr.addMark(from, from + label.length, marks.link.create({ href }));
    }
    editor.dispatch(tr.scrollIntoView());
    editLink(undefined);
    editor.focus();
  }
  const parent = state?.selection.$from.parent;
  const format =
    parent?.type === nodes.heading
      ? String(parent.attrs.level)
      : parent?.type === nodes.code_block
        ? "code"
        : "p";
  const active = (name: string) =>
    !!state &&
    (state.selection.empty
      ? !!marks[name].isInSet(
          state.storedMarks || state.selection.$from.marks(),
        )
      : state.doc.rangeHasMark(
          state.selection.from,
          state.selection.to,
          marks[name],
        ));
  const inside = (name: string) => !!state && !!ancestor(state, name);
  function list(name: string) {
    if (inside(name)) return run(liftListItem(nodes.list_item));
    const other = ancestor(
      state!,
      name === "ordered_list" ? "bullet_list" : "ordered_list",
    );
    if (other)
      return run((s, dispatch) => {
        dispatch?.(
          s.tr.setNodeMarkup(s.selection.$from.before(other), nodes[name], {
            tight: true,
          }),
        );
        return true;
      });
    run(wrapInList(nodes[name], { tight: true }));
  }
  const image =
    state?.selection instanceof NodeSelection &&
    state.selection.node.type === nodes.image
      ? state.selection.node
      : null;
  const controls = [
    {
      label: "Pogrubienie",
      icon: Bold,
      pressed: active("strong"),
      click: () =>
        source ? insert("**", "**", "tekst") : run(toggleMark(marks.strong)),
    },
    {
      label: "Kursywa",
      icon: Italic,
      pressed: active("em"),
      click: () =>
        source ? insert("*", "*", "tekst") : run(toggleMark(marks.em)),
    },
    {
      label: "Przekreślenie",
      icon: Strikethrough,
      pressed: active("strike"),
      click: () =>
        source ? insert("~~", "~~", "tekst") : run(toggleMark(marks.strike)),
    },
    {
      label: "Dodaj link",
      icon: Link2,
      pressed: active("link"),
      click: () =>
        source
          ? insert("[", "](https://)", "tekst linku")
          : editLink(selectedLink(state!)),
    },
    {
      label: "Lista punktowana",
      icon: List,
      pressed: inside("bullet_list"),
      click: () => (source ? insert("- ", "", "Element") : list("bullet_list")),
    },
    {
      label: "Lista numerowana",
      icon: ListOrdered,
      pressed: inside("ordered_list"),
      click: () =>
        source ? insert("1. ", "", "Element") : list("ordered_list"),
    },
    {
      label: "Cytat",
      icon: Quote,
      pressed: inside("blockquote"),
      click: () =>
        source
          ? insert("> ", "", "Cytat")
          : run(inside("blockquote") ? lift : wrapIn(nodes.blockquote)),
    },
    { label: "Wstaw zdjęcie", icon: ImagePlus, click: pick },
    { label: "Generuj ilustrację", icon: WandSparkles, click: generate },
  ];
  const media =
    state?.selection instanceof NodeSelection &&
    [nodes.gallery, nodes.embed].includes(state.selection.node.type)
      ? state.selection.node
      : null;
  const language =
    parent?.type === nodes.code_block
      ? codeLanguage(parent.attrs.params)
      : null;
  const languagePicker = !source && state && language !== null && (
    <select
      aria-label="Język kodu"
      title="Język kodu"
      value={language}
      onChange={(e) => {
        const { $from } = state.selection;
        // Keep anything written after the language name.
        const rest = $from.parent.attrs.params.trim().split(/\s+/).slice(1);
        view.current!.dispatch(
          state.tr.setNodeAttribute(
            $from.before(),
            "params",
            e.target.value ? [e.target.value, ...rest].join(" ") : "",
          ),
        );
        view.current!.focus();
      }}
    >
      {!codeLanguages.some(([id]) => id === language) && (
        <option value={language}>{language}</option>
      )}
      {codeLanguages.map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </select>
  );
  const blockName = source
    ? "Markdown"
    : media
      ? media.type === nodes.gallery
        ? "Galeria"
        : "Osadzenie"
      : image
        ? "Zdjęcie"
        : inside("table")
          ? "Tabela"
          : inside("callout")
            ? "Ramka"
            : inside("blockquote")
              ? "Cytat"
              : inside("list_item")
                ? "Lista"
                : format === "p"
                  ? "Akapit"
                  : format === "code"
                    ? "Kod"
                    : "Nagłówek " + format;
  const blockIndex = state?.selection.$from.index(0) ?? 0;
  function arrange(action: "up" | "down" | "copy") {
    const editor = view.current!;
    const { doc, selection, tr } = editor.state;
    const node = doc.child(blockIndex);
    const start = selection.$from.depth
      ? selection.$from.before(1)
      : selection.from;
    let target = start + node.nodeSize;
    if (action !== "copy") {
      tr.delete(start, start + node.nodeSize);
      target =
        action === "up"
          ? start - doc.child(blockIndex - 1).nodeSize
          : start + doc.child(blockIndex + 1).nodeSize;
    }
    closeHistory(tr).insert(target, node);
    editor.dispatch(tr.setSelection(caret(tr.doc, target)).scrollIntoView());
    editor.focus();
  }
  const insertOptions = [
    ["Akapit", Pilcrow],
    ["Nagłówek", Heading2],
    ["Lista punktowana", List],
    ["Cytat", Quote],
    ["Zdjęcie", ImagePlus],
    ["Galeria", Images],
    ["Film / iframe", MonitorPlay],
    ["Ilustracja", WandSparkles],
    ["Kod", SquareCode],
    ["Tabela", Table2],
    ["Link PMA", Link2],
    ["Komentarz eksperta", MessageSquareQuote],
    ["Wezwanie do działania", Megaphone],
    ["Źródła", Library],
  ] as const;
  const words = (
    source
      ? value
      : state?.doc.textBetween(0, state.doc.content.size, " ") || ""
  )
    .split(/\s+/)
    .filter(Boolean).length;

  return (
    <div className="markdown bodyEditor">
      {slots.toolbar &&
        createPortal(
          <>
            <button
              className="addContent"
              title="Dodaj blok"
              aria-label="Dodaj blok"
              popoverTarget="insertContent"
              onClick={(event) => {
                const menu = insertion.current;
                if (!menu) return;
                const { left, bottom } =
                  event.currentTarget.getBoundingClientRect();
                menu.style.left =
                  Math.max(12, Math.min(left, window.innerWidth - 356)) + "px";
                menu.style.top = bottom + 8 + "px";
              }}
            >
              <Plus size={19} />
            </button>
            <div
              popover="auto"
              ref={insertion}
              id="insertContent"
              className="insertMenu"
            >
              <strong>Dodaj blok</strong>
              <div>
                {insertOptions.map(([name, Icon]) => (
                  <button
                    key={name}
                    onClick={() => {
                      insertion.current?.hidePopover();
                      if (name === "Zdjęcie") pick();
                      else if (name === "Ilustracja") generate();
                      else if (name === "Galeria")
                        editGallery({
                          value: { images: [], columns: 3 },
                          edit: false,
                        });
                      else if (name === "Film / iframe") editEmbed({});
                      else block(name);
                    }}
                  >
                    <Icon size={20} />
                    {name}
                  </button>
                ))}
              </div>
            </div>
            {!source && state && (
              <>
                <button
                  className="icon"
                  title="Cofnij zmianę"
                  disabled={!undoDepth(state)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => run(undo)}
                >
                  <Undo2 />
                </button>
                <button
                  className="icon"
                  title="Ponów zmianę"
                  disabled={!redoDepth(state)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => run(redo)}
                >
                  <Redo2 />
                </button>
              </>
            )}
            <div
              className="bodyTools"
              role="group"
              aria-label="Formatowanie tekstu"
            >
              <select
                aria-label="Styl akapitu"
                value={source ? "p" : format}
                onChange={(e) => {
                  const type = e.target.value;
                  if (source)
                    insert("#".repeat(Number(type)) + " ", "", "Nagłówek");
                  else
                    run(
                      type === "p"
                        ? setBlockType(nodes.paragraph)
                        : type === "code"
                          ? setBlockType(nodes.code_block)
                          : setBlockType(nodes.heading, {
                              level: Number(type),
                            }),
                    );
                }}
              >
                <option value="p" disabled={source}>
                  {source ? "Nagłówek" : "Akapit"}
                </option>
                {[1, 2, 3, 4, 5, 6].map((level) => (
                  <option key={level} value={level}>
                    Nagłówek {level}
                  </option>
                ))}
                {!source && <option value="code">Blok kodu</option>}
              </select>
              {languagePicker}
              {controls.map(({ label, icon: Icon, click, pressed }) => (
                <button
                  key={label}
                  title={label}
                  aria-label={label}
                  aria-pressed={source ? undefined : pressed}
                  className="icon"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={click}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </>,
          slots.toolbar,
        )}
      {slots.stats &&
        createPortal(
          <small>
            {words}{" "}
            {words === 1
              ? "słowo"
              : words % 10 >= 2 &&
                  words % 10 <= 4 &&
                  !(words % 100 >= 12 && words % 100 <= 14)
                ? "słowa"
                : "słów"}{" "}
            · {Math.ceil(words / 200)} min czytania
          </small>,
          slots.stats,
        )}
      {slots.footer &&
        createPortal(
          <div className="bodyModes">
            <button className="currentBlock" onClick={openBlock}>
              Blok <ChevronRight size={13} /> {blockName}
            </button>
            <div>
              <button aria-pressed={!source} onClick={() => setSource(false)}>
                <PenLine size={15} />
                Wizualny
              </button>
              <button aria-pressed={source} onClick={() => setSource(true)}>
                <CodeXml size={16} />
                Markdown
              </button>
            </div>
          </div>,
          slots.footer,
        )}
      {unsupported && (
        <p role="alert">
          Ten tekst zawiera niestandardowy kod. Możesz go edytować w Markdown,
          zachowując oryginalny zapis.
        </p>
      )}
      {slots.inspector &&
        createPortal(
          <div className="blockPanel">
            <div className="docCaption">
              <Pilcrow size={18} />
              <b>{blockName}</b>
            </div>
            <div className="editMain">
              {source && (
                <small>
                  W trybie Markdown edytujesz bezpośrednio kod wpisu.
                </small>
              )}
              {!source && state && (inside("callout") || inside("table")) && (
                <div className="bodyContext">
                  {inside("table") && (
                    <button
                      className="textlink"
                      onClick={() => {
                        const { $from } = state.selection;
                        const row = ancestor(state, "row");
                        const next = nodes.row.create(
                          null,
                          Array.from(
                            { length: $from.node(row).childCount },
                            () => nodes.cell.create(),
                          ),
                        );
                        const start = $from.after(row);
                        const tr = state.tr.insert(start, next);
                        view.current!.dispatch(
                          tr.setSelection(
                            TextSelection.near(tr.doc.resolve(start + 1)),
                          ),
                        );
                        view.current!.focus();
                      }}
                    >
                      + Wiersz tabeli
                    </button>
                  )}
                  <button className="textlink" onClick={() => block("")}>
                    <CornerDownLeft />
                    Pisz pod blokiem
                  </button>
                  <button
                    className="textlink"
                    onClick={() => {
                      const { $from } = state.selection;
                      const depth =
                        ancestor(state, "table") || ancestor(state, "callout");
                      view.current!.dispatch(
                        state.tr.delete(
                          $from.before(depth),
                          $from.after(depth),
                        ),
                      );
                      view.current!.focus();
                    }}
                  >
                    <Trash2 />
                    Usuń blok
                  </button>
                </div>
              )}
              {languagePicker && (
                <div className="bodyContext">
                  <button className="textlink" onClick={() => block("")}>
                    <CornerDownLeft />
                    Pisz pod blokiem
                  </button>
                </div>
              )}
              {!source && state && media && (
                <div className="bodyContext">
                  {media.type === nodes.gallery ? (
                    <button
                      className="textlink"
                      onClick={() =>
                        editGallery({
                          value: media.attrs as Gallery,
                          edit: true,
                        })
                      }
                    >
                      <Images />
                      Edytuj galerię ({media.attrs.images.length})
                    </button>
                  ) : (
                    <>
                      <button
                        className="textlink"
                        onClick={() =>
                          editEmbed({ value: media.attrs as Embed })
                        }
                      >
                        <MonitorPlay />
                        Edytuj osadzenie
                      </button>
                      <a
                        className="textlink"
                        href={media.attrs.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink />
                        Otwórz w nowej karcie
                      </a>
                    </>
                  )}
                  <button className="textlink" onClick={() => block("")}>
                    <CornerDownLeft />
                    Pisz pod blokiem
                  </button>
                  <button
                    className="textlink"
                    onClick={() => {
                      view.current!.dispatch(state.tr.deleteSelection());
                      view.current!.focus();
                    }}
                  >
                    <Trash2 />
                    Usuń blok
                  </button>
                </div>
              )}
              {!source && state && image && (
                <div className="bodyContext">
                  <label>
                    Opis zdjęcia
                    <input
                      value={image.attrs.alt || ""}
                      onChange={(e) => {
                        const pos = state.selection.from;
                        const tr = state.tr.setNodeMarkup(pos, undefined, {
                          ...image.attrs,
                          alt: e.target.value,
                        });
                        view.current!.dispatch(
                          tr.setSelection(NodeSelection.create(tr.doc, pos)),
                        );
                      }}
                    />
                  </label>
                  <button
                    className="textlink"
                    onClick={() =>
                      view.current!.dispatch(state.tr.deleteSelection())
                    }
                  >
                    <Trash2 />
                    Usuń zdjęcie
                  </button>
                </div>
              )}
            </div>
            {!source && state && state.doc.maybeChild(blockIndex) && (
              <div className="arrangeBlock">
                <strong>Opcje bloku</strong>
                <div className="row">
                  <button
                    className="blockAction"
                    title="Przenieś w górę"
                    disabled={!blockIndex}
                    onClick={() => arrange("up")}
                  >
                    <ArrowUp size={16} /> Przenieś w górę
                  </button>
                  <button
                    className="blockAction"
                    title="Przenieś w dół"
                    disabled={blockIndex >= state.doc.childCount - 1}
                    onClick={() => arrange("down")}
                  >
                    <ArrowDown size={16} /> Przenieś w dół
                  </button>
                  <button
                    className="blockAction"
                    title="Powiel blok"
                    onClick={() => arrange("copy")}
                  >
                    <Copy size={16} /> Powiel blok
                  </button>
                </div>
              </div>
            )}
          </div>,
          slots.inspector,
        )}
      {source && (
        <textarea
          ref={input}
          aria-label="Treść Markdown"
          value={value}
          placeholder="Zacznij pisać w Markdown…"
          onChange={(e) => {
            warn(false);
            change(e.target.value);
          }}
        />
      )}
      <div
        className="visualBody"
        hidden={source}
        ref={host}
        onFocus={selectBlock}
        onClick={selectBlock}
      />
      {/* Outside the document, whose form styles would change the library. */}
      {gallery &&
        createPortal(
          <GalleryDialog
            initial={gallery.value}
            editing={gallery.edit}
            state={cms}
            act={act}
            relative={relative}
            save={(value) => applyBlock("gallery", value)}
            close={() => editGallery(undefined)}
          />,
          document.body,
        )}
      {embed &&
        createPortal(
          <EmbedDialog
            initial={embed.value}
            save={(value) => applyBlock("embed", value)}
            close={() => editEmbed(undefined)}
          />,
          document.body,
        )}
      {link && (
        <Modal
          title={link.exists ? "Edytuj link" : "Dodaj link"}
          close={() => {
            editLink(undefined);
            view.current?.focus();
          }}
        >
          <form
            className="linkForm"
            onSubmit={(e) => {
              e.preventDefault();
              if (validLink(link.href.trim())) applyLink();
            }}
          >
            <label>
              Tekst linku
              <input
                value={link.text}
                onChange={(e) => editLink({ ...link, text: e.target.value })}
              />
            </label>
            <label>
              Adres linku
              <input
                autoFocus
                required
                placeholder="https:// lub /kontakt"
                value={link.href}
                onChange={(e) => editLink({ ...link, href: e.target.value })}
              />
            </label>
            {link.href && !validLink(link.href.trim()) && (
              <small>
                Wpisz poprawny adres strony, e-mail lub numer telefonu.
              </small>
            )}
            <div className="row">
              <button
                type="submit"
                className="btn primary"
                disabled={!validLink(link.href.trim())}
              >
                Zastosuj
              </button>
              {link.exists && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => applyLink(true)}
                >
                  <Unlink size={16} />
                  Usuń link
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
