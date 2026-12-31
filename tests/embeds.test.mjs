import test from "node:test";
import assert from "node:assert/strict";
import { readEmbed, embedHTML, parseEmbed } from "../src/embeds.ts";
const id = "dQw4w9WgXcQ",
  player = "https://www.youtube-nocookie.com/embed/" + id;

test("Adresy YouTube i Vimeo prowadzą do odtwarzacza bez śledzenia", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=" + id,
    "https://m.youtube.com/watch?app=desktop&v=" + id,
    "youtube.com/watch?v=" + id,
    "https://youtu.be/" + id + "?si=abc",
    "https://www.youtube.com/live/" + id,
    `<iframe width="560" src="https://www.youtube.com/embed/${id}?si=a&amp;b=1" title="Film"></iframe>`,
  ])
    assert.equal(readEmbed(url)?.src, player, url);
  assert.equal(
    readEmbed("https://youtu.be/" + id + "?t=1m5s").src,
    player + "?start=65",
  );
  assert.equal(
    readEmbed("https://www.youtube.com/shorts/" + id).shape,
    "vertical",
  );
  assert.equal(
    readEmbed("https://www.youtube.com/playlist?list=PL123").src,
    "https://www.youtube-nocookie.com/embed/videoseries?list=PL123",
  );
  assert.equal(
    readEmbed("https://vimeo.com/123456/ab12").src,
    "https://player.vimeo.com/video/123456?dnt=1&h=ab12",
  );
});
test("Osadzenie odrzuca niebezpieczne i nieobsługiwane adresy", () => {
  for (const url of [
    "",
    "tekst",
    "http://example.org",
    "javascript:alert(1)",
    "https://user:pass@example.org",
    "https://www.youtube.com/@adamczyk-top",
    '<iframe src="javascript:alert(1)"></iframe>',
    "<script>alert(1)</script>",
  ])
    assert.equal(readEmbed(url), null, url);
  assert.equal(
    parseEmbed(
      '<figure class="embed" data-src="javascript:alert(1)">\n<a href="https://a.pl">x</a>\n</figure>',
    ),
    null,
  );
});
test("Zapis osadzenia zachowuje znaki specjalne", () => {
  const embed = {
    src: "https://example.org/?a=1&b=2",
    href: "https://example.org/",
    title: 'SEO & "AI" <2026>',
    shape: "square",
  };
  assert.deepEqual(parseEmbed(embedHTML(embed).join("\n")), embed);
});
