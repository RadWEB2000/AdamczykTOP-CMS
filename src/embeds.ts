export type Embed = {
  /** Address loaded in the iframe. */
  src: string;
  /** Public page, used as a link before the iframe is loaded. */
  href: string;
  title: string;
  shape: string;
};
export const shapes: Record<string, string> = {
  "": "Poziomy 16:9",
  square: "Kwadrat 1:1",
  vertical: "Pionowy 9:16",
};
const entities: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};
export const unescapeHTML = (s: string) =>
  s.replace(/&(?:amp|quot|#39|lt|gt);/g, (e) => entities[e]);
export const escapeHTML = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

export function secureURL(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function seconds(value: string | null) {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value || "");
  return m
    ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
    : 0;
}

function youtube(url: URL): Omit<Embed, "title"> | null {
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id = "",
    short = false;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (["youtube.com", "youtube-nocookie.com"].includes(host)) {
    const [, kind, value] = url.pathname.split("/");
    if (kind === "watch") id = url.searchParams.get("v") || "";
    if (["embed", "shorts", "live", "v"].includes(kind)) id = value || "";
    short = kind === "shorts";
  } else return null;
  const list = url.searchParams.get("list") || "";
  const query = new URLSearchParams();
  const playlist = /^[\w-]+$/.test(list);
  if (playlist) query.set("list", list);
  const video = id !== "videoseries" && /^[\w-]{11}$/.test(id);
  if (!video && !playlist) return null;
  const start = seconds(
    url.searchParams.get("t") || url.searchParams.get("start"),
  );
  if (video && start) query.set("start", String(start));
  const tail = query.size ? "?" + query : "";
  return {
    src:
      "https://www.youtube-nocookie.com/embed/" +
      (video ? id : "videoseries") +
      tail,
    href: video
      ? "https://www.youtube.com/watch?v=" + id + (start ? "&t=" + start : "")
      : "https://www.youtube.com/playlist?list=" + list,
    shape: short ? "vertical" : "",
  };
}

function vimeo(url: URL): Omit<Embed, "title"> | null {
  if (!/^(www\.|player\.)?vimeo\.com$/.test(url.hostname)) return null;
  const m = /^\/(?:video\/)?(\d+)(?:\/([\da-f]+))?\/?$/.exec(url.pathname);
  if (!m) return null;
  const hash = m[2] || url.searchParams.get("h");
  return {
    src:
      "https://player.vimeo.com/video/" +
      m[1] +
      "?dnt=1" +
      (hash ? "&h=" + encodeURIComponent(hash) : ""),
    href: "https://vimeo.com/" + m[1] + (hash ? "/" + hash : ""),
    shape: "",
  };
}

/** Accepts a page address, a player address or a pasted <iframe> snippet. */
export function readEmbed(input: string): Embed | null {
  const code = input.trim();
  let address = code,
    title = "";
  if (/^</.test(code)) {
    const frame = /<iframe\b[^>]*>/i.exec(code)?.[0] || "";
    const attribute = (name: string) => {
      const m = new RegExp(
        "\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')",
        "i",
      ).exec(frame);
      return unescapeHTML(m?.[1] ?? m?.[2] ?? "").trim();
    };
    address = attribute("src");
    title = attribute("title");
    if (address.startsWith("//")) address = "https:" + address;
  } else if (/^(www\.|m\.)?(youtube\.com|youtu\.be|vimeo\.com)\//i.test(code))
    address = "https://" + code;
  const url = secureURL(address);
  if (!url) return null;
  const found = youtube(url) || vimeo(url);
  if (found) return { ...found, title };
  // A channel or search page cannot be displayed in a frame.
  if (
    /(^|\.)(youtube(-nocookie)?\.com|youtu\.be|vimeo\.com)$/.test(url.hostname)
  )
    return null;
  return { src: url.href, href: url.href, title, shape: "" };
}

export function embedHTML({ src, href, title, shape }: Embed) {
  return [
    '<figure class="embed' +
      (shape ? " " + shape : "") +
      '" data-src="' +
      escapeHTML(src) +
      '">',
    '<a href="' +
      escapeHTML(href) +
      '">' +
      escapeHTML(title.replace(/\s+/g, " ").trim()) +
      "</a>",
    "</figure>",
  ];
}

export function parseEmbed(html: string): Embed | null {
  const m =
    /^<figure class="embed(?: (square|vertical))?" data-src="([^"<>]+)">\s*<a href="([^"<>]+)">([^<>]*)<\/a>\s*<\/figure>$/.exec(
      html.trim(),
    );
  if (!m) return null;
  const src = unescapeHTML(m[2]),
    href = unescapeHTML(m[3]);
  return secureURL(src) && secureURL(href)
    ? { src, href, title: unescapeHTML(m[4]), shape: m[1] || "" }
    : null;
}
