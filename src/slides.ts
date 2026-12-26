import { marked } from "marked";
import { type Doc, picture, imageId } from "./model";
export type Slide = { title: string; text: string; photo?: string };
export type Deck = {
  name: string;
  slides: Slide[];
  theme: number;
  height: number;
  label: string;
};
export const themes = [
  { name: "Kobalt", bg: "#3444e8", fg: "#fff", accent: "#caff71" },
  { name: "Papier", bg: "#f2f1e9", fg: "#161c37", accent: "#3a46eb" },
  { name: "Grafit", bg: "#13192e", fg: "#fff", accent: "#99b5ff" },
];
const trim = (text: string, n: number) =>
  text.length > n ? text.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : text;
const plain = (text: string) =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>|[*_\x60~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
export function generate(d: Doc): Deck {
  const title = trim(d.title, 110);
  const slides: Slide[] = [
    {
      title,
      text: trim(d.data.description || d.data.lede || "", 230),
      photo: d.data.cover ? imageId(d.data.cover) : undefined,
    },
  ];
  const paragraphs: string[] = [];
  for (const token of marked.lexer(d.body)) {
    if (slides.length >= 10) break;
    if (token.type === "heading" && token.depth <= 3)
      slides.push({ title: trim(plain(token.text), 110), text: "" });
    else if (token.type === "paragraph" || token.type === "list") {
      const s = plain(token.raw);
      if (!s) continue;
      paragraphs.push(s);
      if (slides.length > 1 && !slides.at(-1)!.text)
        slides.at(-1)!.text = trim(s, 230);
    }
  }
  if (slides.length === 1)
    for (const p of paragraphs.slice(0, 8)) {
      const lead = p.split(/[.?!] /)[0];
      slides.push(
        lead.length < 90 && p.length > lead.length
          ? { title: lead, text: trim(p.slice(lead.length + 1).trim(), 230) }
          : { title, text: trim(p, 230) },
      );
    }
  slides.push({
    title: { pl: "Czytaj dalej", en: "Read more", es: "Sigue leyendo" }[d.lang],
    text: "adamczyk.top" + d.url,
  });
  return { name: title, slides, height: 1350, theme: 0, label: "Adamczyk.TOP" };
}
export async function render(deck: Deck, index: number) {
  const canvas = document.createElement("canvas");
  const h = (canvas.height = deck.height);
  canvas.width = 1080;
  const c = canvas.getContext("2d")!;
  await Promise.all([
    document.fonts.load("750 90px Bricolage"),
    document.fonts.load("500 42px Inter"),
  ]);
  const { fg, bg, accent } = themes[deck.theme],
    s = deck.slides[index];
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, h);
  c.strokeStyle = fg;
  c.globalAlpha = 0.13;
  c.lineWidth = 2;
  for (let r = 200; r <= 700; r += 28) {
    c.beginPath();
    c.arc(1080, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;
  if (s.photo) {
    const img = new Image();
    img.src = picture(s.photo, false);
    try {
      await img.decode();
    } catch {
      throw Error("Nie mogę wczytać zdjęcia na slajdzie " + (index + 1));
    }
    const scale = Math.max(1080 / img.width, h / img.height);
    c.drawImage(
      img,
      (1080 - img.width * scale) / 2,
      0,
      img.width * scale,
      img.height * scale,
    );
    c.fillStyle = bg;
    c.globalAlpha = 0.73;
    c.fillRect(0, 0, 1080, h);
    c.globalAlpha = 1;
  }
  const mark = (n: number) => String(n).padStart(2, "0");
  c.fillStyle = accent;
  c.beginPath();
  c.arc(94, 103, 16, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = fg;
  c.font = "700 40px Bricolage";
  c.fillText(deck.label, 132, 117, 660);
  c.font = "500 32px Inter";
  c.textAlign = "right";
  c.fillText(mark(index + 1) + " / " + mark(deck.slides.length), 1000, 115);
  c.textAlign = "left";
  function lines(text: string, font: string) {
    c.font = font;
    const result: string[] = [];
    for (const part of text.trim().split("\n")) {
      let line = "";
      for (const word of part.split(/\s+/)) {
        const candidate = line ? line + " " + word : word;
        if (c.measureText(candidate).width <= 920) {
          line = candidate;
          continue;
        }
        if (line) result.push(line);
        line = "";
        for (const char of word) {
          if (c.measureText(line + char).width > 920) {
            result.push(line);
            line = "";
          }
          line += char;
        }
      }
      if (text) result.push(line);
    }
    return result;
  }
  let size = 110;
  for (; size >= 34; size -= 2) {
    const tf = "750 " + size + "px Bricolage",
      fs = Math.min(46, Math.round(size * 0.61)),
      bf = "500 " + fs + "px Inter";
    const title = lines(s.title, tf),
      body = lines(s.text, bf);
    const total =
      title.length * size * 1.07 +
      body.length * fs * 1.36 +
      (body.length ? 38 : 0);
    if (total > h - 414) continue;
    let y = (h - total) / 2;
    c.textBaseline = "top";
    c.font = tf;
    for (const t of title) {
      c.fillText(t, 78, y);
      y += size * 1.07;
    }
    y += 38;
    c.font = bf;
    for (const t of body) {
      c.fillText(t, 80, y);
      y += fs * 1.36;
    }
    break;
  }
  if (size < 34) throw Error("Skróć tekst na slajdzie " + (index + 1) + ".");
  c.fillStyle = fg;
  c.globalAlpha = 0.24;
  c.fillRect(80, h - 105, 760, 8);
  c.globalAlpha = 1;
  c.fillStyle = accent;
  c.fillRect(80, h - 105, (760 * (index + 1)) / deck.slides.length, 8);
  c.strokeStyle = accent;
  c.lineWidth = 9;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.beginPath();
  if (index + 1 === deck.slides.length) {
    c.moveTo(910, h - 99);
    c.lineTo(946, h - 64);
    c.lineTo(1000, h - 136);
  } else {
    c.moveTo(905, h - 101);
    c.lineTo(998, h - 101);
    c.moveTo(958, h - 141);
    c.lineTo(998, h - 101);
    c.lineTo(958, h - 61);
  }
  c.stroke();
  return canvas;
}
