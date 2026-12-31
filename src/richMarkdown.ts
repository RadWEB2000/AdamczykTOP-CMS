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
import { type Embed, embedHTML, parseEmbed, secureURL } from "./embeds";

export type GalleryImage = { src: string; alt: string; title: string | null };
const isLocal = (src: string) => imageId(src).startsWith("assets/images/");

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
function readData(el: HTMLElement, name: string) {
  try {
    return JSON.parse(el.getAttribute(name) || "");
  } catch {
    return null;
  }
}
const blocks: Record<string, NodeSpec> = {
  gallery: {
    group: "block",
    atom: true,
    attrs: { images: {}, columns: { default: 3 } },
    parseDOM: [
      {
        tag: "div[data-gallery]",
        getAttrs(el) {
          const data = readData(el, "data-gallery");
          return Array.isArray(data?.images) &&
            data.images.length &&
            data.images.every(
              (x: GalleryImage) =>
                typeof x?.src === "string" &&
                typeof x.alt === "string" &&
                isLocal(x.src),
            ) &&
            [2, 3, 4].includes(data.columns)
            ? { images: data.images, columns: data.columns }
            : false;
        },
      },
    ],
    toDOM(node) {
      const { images, columns } = node.attrs;
      return [
        "div",
        {
          class: "bodyGallery",
          "data-gallery": JSON.stringify({ images, columns }),
          style: "--columns:" + columns,
        },
        ...images.map(({ src, alt }: GalleryImage) =>
          isLocal(src)
            ? ["img", { src: picture(imageId(src)), alt }]
            : ["span", { class: "externalImage" }, "Obraz · " + (alt || src)],
        ),
      ];
    },
  },
  embed: {
    group: "block",
    atom: true,
    attrs: { src: {}, href: {}, title: {}, shape: { default: "" } },
    parseDOM: [
      {
        tag: "div[data-embed]",
        getAttrs(el) {
          const d = readData(el, "data-embed");
          return typeof d?.title === "string" &&
            secureURL(d.src) &&
            secureURL(d.href) &&
            ["", "square", "vertical"].includes(d.shape)
            ? { src: d.src, href: d.href, title: d.title, shape: d.shape }
            : false;
        },
      },
    ],
    toDOM(node) {
      const { src, title, shape } = node.attrs as Embed;
      return [
        "div",
        {
          class: "bodyEmbed " + shape,
          "data-embed": JSON.stringify(node.attrs),
        },
        ["strong", title || "Bez tytułu"],
        ["small", secureURL(src)?.hostname || src],
      ];
    },
  },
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
      gallery: blocks.gallery,
      embed: blocks.embed,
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
// Plain description, without the escapes used in Markdown.
const altText = (token: Token) =>
  md.renderer.renderInlineAsText(token.children || [], md.options, {});
const inlineTags: Record<string, string> = {
  span: "signatureText",
  strong: "signatureName",
  small: "small",
};
// Only known Astro wrappers become editable nodes. No raw HTML is mounted.
md.core.ruler.push("nexus", (state) => {
  const stack: string[] = [];
  const converted: Token[] = [];
  for (let i = 0; i < state.tokens.length; i++) {
    const token = state.tokens[i];
    if (token.type === "html_block") {
      const embed = parseEmbed(token.content);
      if (embed) {
        const node = new state.Token("embed", "figure", 0);
        node.meta = embed;
        converted.push(node);
        continue;
      }
      const gallery = /^<div class="photo-gallery(?: columns-([234]))?">$/.exec(
        token.content.trim(),
      );
      if (gallery) {
        const images: GalleryImage[] = [];
        for (i++; state.tokens[i]?.type !== "html_block"; i++) {
          const item = state.tokens[i];
          if (!item) throw Error("HTML");
          if (/^paragraph_/.test(item.type)) continue;
          if (item.type !== "inline") throw Error("HTML");
          for (const child of item.children || []) {
            if (child.type === "image")
              images.push({
                src: String(child.attrGet("src")),
                alt: altText(child),
                title: child.attrGet("title") as string | null,
              });
            else if (child.type !== "softbreak" && child.content.trim())
              throw Error("HTML");
          }
        }
        if (state.tokens[i].content.trim() !== "</div>" || !images.length)
          throw Error("HTML");
        const node = new state.Token("gallery", "div", 0);
        node.meta = { images, columns: Number(gallery[1] || 3) };
        converted.push(node);
        continue;
      }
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
  gallery: { node: "gallery", getAttrs: (t) => t.meta },
  embed: { node: "embed", getAttrs: (t) => t.meta },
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
      alt: altText(t),
      title: t.attrGet("title"),
    }),
  },
});

function writeImage(
  state: { esc: (text: string) => string },
  { src, alt, title }: GalleryImage,
) {
  return (
    "![" +
    state.esc((alt || "").replace(/\s+/g, " ")) +
    "](" +
    src.replace(/\s/g, encodeURIComponent).replace(/[()]/g, "\\$&") +
    (title ? ' "' + title.replace(/"/g, '\\"') + '"' : "") +
    ")"
  );
}

const serializer: MarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list(state, node) {
      state.renderList(node, "  ", () => "- ");
    },
    image(state, node) {
      state.write(writeImage(state, node.attrs as GalleryImage));
    },
    gallery(state, node) {
      const images = node.attrs.images as GalleryImage[];
      state.write(
        '<div class="photo-gallery columns-' + node.attrs.columns + '">',
      );
      state.closeBlock(node);
      // Separate writes keep the prefix of a quote or list on every line.
      images.forEach((x, i) =>
        state.write(
          writeImage(state, x) + (i < images.length - 1 ? "\n" : ""),
        ),
      );
      state.closeBlock(node);
      state.write("</div>");
      state.closeBlock(node);
    },
    embed(state, node) {
      embedHTML(node.attrs as Embed).forEach((line, i) => {
        state.write(line + (i < 2 ? "\n" : ""));
      });
      state.closeBlock(node);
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
