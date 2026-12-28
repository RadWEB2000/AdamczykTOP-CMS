import { picture, slugify } from "./model";

export const formats = {
  cover: ["Okładka", 1600, 900],
  body: ["Ilustracja", 1200, 800],
  og: ["Open Graph", 1200, 630],
} as const;
export type Format = keyof typeof formats;
export const styles = {
  split: "Portret",
  lines: "Fale",
  poster: "Plakat",
  photo: "Zdjęcie",
};
export type Art = {
  title: string;
  tag: string;
  color: string;
  style: keyof typeof styles;
  photo: string;
  focus: number;
  brand: boolean;
};
function crop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  w: number,
  h: number,
  focus: number,
  y = 0,
) {
  const scale = Math.max(w / img.width, h / img.height);
  ctx.drawImage(
    img,
    ((img.width - w / scale) * focus) / 100,
    ((img.height - h / scale) * focus) / 100,
    w / scale,
    h / scale,
    x,
    y,
    w,
    h,
  );
}
function headline(
  ctx: CanvasRenderingContext2D,
  title: string,
  maxWidth: number,
  center: number,
  height: number,
) {
  for (let size = 86; size >= 24; size -= 2) {
    ctx.font = "720 " + size + "px Bricolage, Inter, sans-serif";
    const lines: string[] = [];
    let line = "";
    for (const word of title.trim().split(/\s+/)) {
      if (ctx.measureText(line + " " + word).width > maxWidth && line) {
        lines.push(line);
        line = "";
      }
      for (const char of (line ? " " : "") + word) {
        if (ctx.measureText(line + char).width > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
    if (lines.length * size * 1.08 > height) continue;
    lines.forEach((v, i) =>
      ctx.fillText(v, 66, center + (i - (lines.length - 1) / 2) * size * 1.08),
    );
    return;
  }
  throw Error("Skróć tytuł grafiki, aby zmieścił się w kadrze.");
}
export async function renderArt(art: Art, format: Format) {
  const [, width, height] = formats[format];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const h = (height * 1200) / width;
  ctx.scale(width / 1200, width / 1200);
  const img = new Image();
  if (art.style !== "lines") {
    if (!art.photo) throw Error("Wybierz zdjęcie z biblioteki.");
    img.src = picture(art.photo, false);
    await img.decode().catch(() => {
      throw Error("Nie udało się odczytać zdjęcia. Wybierz inny obraz.");
    });
  }
  if (art.style === "photo") {
    crop(ctx, img, 0, 1200, h, art.focus);
    return canvas;
  }
  await Promise.all([
    document.fonts.load("720 80px Bricolage"),
    document.fonts.load("600 24px Inter"),
  ]);
  const gradient = ctx.createLinearGradient(0, h, 1080, 0);
  gradient.addColorStop(0, "#090e29");
  gradient.addColorStop(1, art.color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, h);
  if (art.style === "split") {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(694, 28, 478, h - 56, 38);
    ctx.clip();
    ctx.fillStyle = "#ecefff";
    ctx.fillRect(694, 28, 478, h - 56);
    crop(ctx, img, 694, 478, h - 56, art.focus, 28);
    ctx.restore();
    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (art.style === "poster") {
    crop(ctx, img, 0, 1200, h, art.focus);
    const overlay = ctx.createLinearGradient(0, h, 1120, 0);
    overlay.addColorStop(0, "#050921");
    overlay.addColorStop(0.58, "#050921be");
    overlay.addColorStop(1, art.color + "30");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, 1200, h);
  } else {
    ctx.save();
    ctx.translate(1000, h * 0.53);
    for (let i = 0; i < 64; i++) {
      ctx.strokeStyle = "rgba(255,255,255," + (0.12 + i * 0.008) + ")";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        165 + i * 4.8,
        94 + i * 1.4,
        -1.7 + i * 0.024,
        0,
        2 * Math.PI,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.textBaseline = "middle";
  if (art.brand) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(68, 52, 48, 48, 14);
    ctx.fill();
    ctx.fillStyle = art.color;
    ctx.font = "800 34px Bricolage";
    ctx.fillText("A", 80, 76);
    ctx.fillStyle = "#fff";
    ctx.font = "700 32px Bricolage";
    ctx.fillText("Adamczyk.TOP", 130, 77);
  }
  ctx.fillStyle = "#fff";
  headline(
    ctx,
    art.title,
    art.style === "split" ? 580 : 713,
    h / 2 + (art.brand ? 12 : -30),
    h - 244,
  );
  if (art.tag.trim()) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(68, h - 78, 42, 3);
    ctx.font = "600 23px Inter";
    ctx.fillText(art.tag.trim().toUpperCase(), 127, h - 75, 520);
  }
  return canvas;
}
export async function artworkFile(art: Art, format: Format) {
  const canvas = await renderArt(art, format);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Nie udało się utworzyć pliku."))),
      "image/webp",
      0.96,
    ),
  );
  return new File(
    [blob],
    (slugify(art.title).slice(0, 36) || "grafika") + "-" + format + ".webp",
    { type: blob.type },
  );
}
