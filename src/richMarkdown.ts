import MarkdownIt, { type Token } from "markdown-it";
import { Schema, type Node as DocNode, type NodeSpec } from "prosemirror-model";
import {
  schema as base,
  defaultMarkdownParser,
  defaultMarkdownSerializer,
  MarkdownParser,
  MarkdownSerializer,
} from "prosemirror-markdown";
import { imageId, picture } from "./model";

export function validLink(href: string) {
  return (
    !!href &&
    !/[\s<>"\\]/.test(href) &&
    (!/^[^/?#]*:/.test(href) || /^(https?:\/\/|mailto:|tel:)/i.test(href))
  );
}

const cell: NodeSpec = {
  content: "inline*",
  isolating: true,
  attrs: { align: { default: "" } },
  parseDOM: [{ tag: "td" }, { tag: "th" }],
  toDOM: (node) => [
    "td",
    { style: node.attrs.align ? "text-align:" + node.attrs.align : "" },
    0,
  ],
};
const callouts = [
  "pma",
  "expert",
  "article-cta",
  "article-cta dark",
  "sources",
  "signature",
];
function tag(kind: string) {
  return kind === "sources"
    ? "section"
    : kind === "signature"
      ? "footer"
      : "aside";
}

export const schema = new Schema({
  nodes: base.spec.nodes
    .update("image", {
      ...base.nodes.image.spec,
      parseDOM: [
        {
          tag: "img[data-origin]",
          getAttrs(el) {
            const src = el.getAttribute("data-origin")!;
            return imageId(src).startsWith("assets/images/")
              ? {
                  src,
                  alt: el.getAttribute("alt"),
                  title: el.getAttribute("title"),
                }
              : false;
          },
        },
      ],
      toDOM(node) {
        const { src, alt, title } = node.attrs;
        const id = imageId(src);
        return id.startsWith("assets/images/")
          ? ["img", { src: picture(id, false), alt, title, "data-origin": src }]
          : ["span", { class: "externalImage" }, "Obraz · " + (alt || src)];
      },
    })
    .append({
      callout: {
        group: "block",
        content: "block+",
        defining: true,
        attrs: { kind: {} },
        parseDOM: callouts.map((kind) => ({
          tag: tag(kind) + "[data-kind='" + kind + "']",
          attrs: { kind },
        })),
        toDOM: (node) => [
          tag(node.attrs.kind),
          { class: node.attrs.kind, "data-kind": node.attrs.kind },
          0,
        ],
      },
      table: {
        group: "block",
        content: "row+",
        isolating: true,
        parseDOM: [{ tag: "table" }],
        toDOM: () => ["table", ["tbody", 0]],
      },
      row: {
        content: "cell+",
        parseDOM: [{ tag: "tr" }],
        toDOM: () => ["tr", 0],
      },
      cell,
    } satisfies Record<string, NodeSpec>),
  marks: base.spec.marks
    .addToStart("link", {
      ...base.marks.link.spec,
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs(el) {
            const href = el.getAttribute("href")!;
            return validLink(href)
              ? { href, title: el.getAttribute("title") }
              : false;
          },
        },
      ],
      toDOM: (mark) => [
        "a",
        {
          href: validLink(mark.attrs.href) ? mark.attrs.href : null,
          title: mark.attrs.title,
        },
        0,
      ],
    })
    .append({
      signatureText: {
        toDOM: () => ["span", { class: "signatureText" }, 0],
        parseDOM: [{ tag: "span.signatureText" }],
      },
      signatureName: {
        toDOM: () => ["strong", { class: "signatureName" }, 0],
        parseDOM: [{ tag: "strong.signatureName", priority: 60 }],
      },
      small: { toDOM: () => ["small", 0], parseDOM: [{ tag: "small" }] },
      strike: {
        toDOM: () => ["s", 0],
        parseDOM: [{ tag: "s" }, { tag: "del" }],
      },
    }),
});

const md = new MarkdownIt("commonmark", { html: true }).enable([
  "table",
  "strikethrough",
]);
const inlineTags: Record<string, string> = {
  span: "signatureText",
  strong: "signatureName",
  small: "small",
};
// Only known Astro wrappers become editable nodes. No raw HTML is mounted.
md.core.ruler.push("nexus", (state) => {
  const stack: string[] = [];
  const converted: Token[] = [];
  for (const token of state.tokens) {
    if (token.type === "html_block") {
      for (const line of token.content.trim().split(/\r?\n/)) {
        const open = /^<(aside|section|footer)(?: class="([^"]+)")?>$/.exec(
          line.trim(),
        );
        const kind = open?.[2] || "signature";
        if (open && callouts.includes(kind) && tag(kind) === open[1]) {
          stack.push(open[1]);
          const start = new state.Token("callout_open", open[1], 1);
          start.info = kind;
          converted.push(start);
        } else if (
          stack.length &&
          line.trim() === "</" + stack[stack.length - 1] + ">"
        ) {
          converted.push(new state.Token("callout_close", stack.pop()!, -1));
        } else throw Error("HTML");
      }
      continue;
    }
    const marks: string[] = [];
    for (const child of token.children || []) {
      if (child.type !== "html_inline") continue;
      const match = /^<(\/?)(span|strong|small)>$/.exec(child.content);
      if (!match) throw Error("HTML");
      const [, close, name] = match;
      if (close && marks.pop() !== name) throw Error("HTML");
      if (!close) marks.push(name);
      child.type = inlineTags[name] + (close ? "_close" : "_open");
    }
    if (marks.length) throw Error("HTML");
    converted.push(token);
  }
  if (stack.length) throw Error("HTML");
  state.tokens = converted;
});

const parseCell = {
  block: "cell",
  getAttrs: (token: Token) => ({
    align: String(token.attrGet("style") || "").split(":")[1] || "",
  }),
};
const parser = new MarkdownParser(schema, md, {
  ...defaultMarkdownParser.tokens,
  callout: { block: "callout", getAttrs: (t) => ({ kind: t.info }) },
  table: { block: "table" },
  thead: { ignore: true },
  tbody: { ignore: true },
  tr: { block: "row" },
  th: parseCell,
  td: parseCell,
  s: { mark: "strike" },
  small: { mark: "small" },
  signatureText: { mark: "signatureText" },
  signatureName: { mark: "signatureName" },
  image: {
    node: "image",
    getAttrs: (t) => ({
      src: t.attrGet("src"),
      alt: t.content,
      title: t.attrGet("title"),
    }),
  },
});

const serializer: MarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list(state, node) {
      state.renderList(node, "  ", () => "- ");
    },
    callout(state, node) {
      const kind = node.attrs.kind,
        name = tag(kind);
      state.write(
        kind === "signature"
          ? "<footer>"
          : "<" + name + ' class="' + kind + '">',
      );
      state.closeBlock(node);
      state.renderContent(node);
      state.write("</" + name + ">");
      state.closeBlock(node);
    },
    table(state, node) {
      const rows: string[] = [];
      node.forEach((row, _, index) => {
        const cells: string[] = [],
          rules: string[] = [];
        row.forEach((cell) => {
          const text = serializer.serialize(
            schema.nodes.doc.create(
              null,
              schema.nodes.paragraph.create(null, cell.content),
            ),
          );
          cells.push(text.replace(/\|/g, "\\|").replace(/\r?\n/g, " "));
          rules.push(
            cell.attrs.align === "left"
              ? ":---"
              : cell.attrs.align === "right"
                ? "---:"
                : cell.attrs.align === "center"
                  ? ":---:"
                  : "---",
          );
        });
        rows.push("| " + cells.join(" | ") + " |");
        if (!index) rows.push("| " + rules.join(" | ") + " |");
      });
      state.write(rows.join("\n"));
      state.closeBlock(node);
    },
  },
  {
    ...defaultMarkdownSerializer.marks,
    strike: { open: "~~", close: "~~", expelEnclosingWhitespace: true },
    small: { open: "<small>", close: "</small>" },
    signatureText: { open: "<span>", close: "</span>" },
    signatureName: { open: "<strong>", close: "</strong>" },
  },
  { escapeExtraCharacters: /[<~]/g },
);

export function readMarkdown(source: string) {
  const doc = parser.parse(source);
  doc.check();
  return doc;
}

export function writeMarkdown(doc: DocNode) {
  return serializer.serialize(doc);
}
