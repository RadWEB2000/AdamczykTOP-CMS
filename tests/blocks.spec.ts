import { test, expect, type Page } from "@playwright/test";

async function start(page: Page, title: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  await page.getByLabel("Tytuł wpisu").fill(title);
  await page.getByLabel("Opis strony").fill("Test bloków");
  const area = page.getByLabel("Treść wizualna");
  await area.click();
  return area;
}
async function add(page: Page, name: string) {
  await page.getByRole("button", { name: "Dodaj blok" }).click();
  await page.getByRole("button", { name, exact: true }).click();
}
const markdown = (page: Page) =>
  page.getByRole("button", { name: "Markdown", exact: true });
const visual = (page: Page) =>
  page.getByRole("button", { name: "Wizualny", exact: true });

test("Galeria, film i kod: wstawianie, edycja, zapis i ponowne otwarcie", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const outside: string[] = [];
  page.on("request", (r) => {
    if (/youtube|vimeo/.test(r.url())) outside.push(r.url());
  });
  const area = await start(page, "Test nowych bloków");
  await page.keyboard.type("Wstęp");

  await add(page, "Galeria");
  const dialog = page.getByRole("dialog");
  const photos = dialog.locator(".gallery button");
  for (const i of [0, 1, 2]) await photos.nth(i).click();
  await photos.nth(1).click();
  await expect(photos.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(photos.nth(1)).toHaveAttribute("aria-pressed", "false");
  await dialog.getByLabel("Opis zdjęcia 1").fill("Zdjęcie [A]");
  await dialog.getByLabel("Opis zdjęcia 2").fill("Zdjęcie B");
  await dialog.getByTitle("Przesuń dalej").first().click();
  await dialog.getByLabel("Kolumny").selectOption("2");
  await page.screenshot({ path: "test-results/gallery-dialog.png" });
  await dialog.getByRole("button", { name: /Wstaw galerię/ }).click();
  await expect(area.locator(".bodyGallery img")).toHaveCount(2);
  await expect(area.locator(".bodyGallery img").first()).toHaveAttribute(
    "alt",
    "Zdjęcie B",
  );
  await expect(area.locator("p").first()).toHaveText("Wstęp");

  await add(page, "Film / iframe");
  await dialog
    .getByLabel("Adres lub kod iframe")
    .fill("https://youtube.com/@x");
  await expect(dialog.getByRole("button", { name: "Osadź" })).toBeDisabled();
  await dialog
    .getByLabel("Adres lub kod iframe")
    .fill("https://youtu.be/dQw4w9WgXcQ?t=30");
  await dialog.getByLabel("Tytuł").fill("Film & test");
  await page.screenshot({ path: "test-results/embed-dialog.png" });
  await dialog.getByRole("button", { name: "Osadź" }).click();
  await expect(area.locator(".bodyEmbed")).toContainText("Film & test");
  // Added below the selected gallery, not in its place.
  await expect(area.locator(".bodyGallery + .bodyEmbed")).toHaveCount(1);

  await add(page, "Kod");
  const language = page.getByLabel("Język kodu");
  await expect(language).toHaveValue("html");
  await language.selectOption("css");
  await page.keyboard.type(".menu { color: red; }");
  await expect(area.locator("pre")).toHaveAttribute("data-language", "CSS");
  await expect(area.locator("pre .hljs-selector-class")).toHaveText(".menu");
  await language.selectOption("js");
  await page.keyboard.press("Control+a");
  await area.locator("pre").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("const x = 1;");
  await expect(area.locator("pre .hljs-keyword")).toHaveText("const");
  await area.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/new-blocks.png" });

  await markdown(page).click();
  const source = page.getByLabel("Treść Markdown");
  await expect(source).toHaveValue(
    /<div class="photo-gallery columns-2">\n\n!\[Zdjęcie B\]\(.+\)\n!\[Zdjęcie \\\[A\\\]\]\(.+\)\n\n<\/div>/,
  );
  await expect(source).toHaveValue(
    /<figure class="embed" data-src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?start=30">\n<a href="[^"]+">Film &amp; test<\/a>\n<\/figure>/,
  );
  await expect(source).toHaveValue(
    /```js\n\.menu \{ color: red; \}\nconst x = 1;\n```/,
  );
  const saved = await source.inputValue();
  await visual(page).click();

  await page.getByTitle("Podgląd", { exact: true }).click();
  await expect(page.locator(".preview .photo-gallery img")).toHaveCount(2);
  await expect
    .poll(() =>
      page
        .locator(".preview .photo-gallery img")
        .evaluateAll((all) =>
          all.every((el) => (el as HTMLImageElement).naturalWidth > 0),
        ),
    )
    .toBe(true);
  await expect(page.locator(".preview .embed a")).toHaveText("Film & test");
  await expect(page.locator(".preview pre .hljs-keyword")).toHaveText("const");
  await page.screenshot({
    path: "test-results/new-blocks-preview.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Edycja", exact: true }).click();

  await page.getByRole("button", { name: "Zapisz szkic" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await page.reload();
  await page
    .locator(".recentRow")
    .filter({ hasText: "Test nowych bloków" })
    .click();
  await expect(area.locator(".bodyGallery img")).toHaveCount(2);
  await area.locator(".bodyGallery").click();
  await page.getByRole("button", { name: /Edytuj galerię/ }).click();
  await dialog.getByLabel("Kolumny").selectOption("4");
  await dialog.getByRole("button", { name: /Zapisz galerię/ }).click();
  await expect(area.locator(".bodyGallery")).toHaveCount(1);
  await area.locator(".bodyEmbed").click();
  await page.getByRole("button", { name: "Edytuj osadzenie" }).click();
  await dialog.getByLabel("Format").selectOption("square");
  await dialog.getByRole("button", { name: "Zapisz" }).click();
  await expect(area.locator(".bodyEmbed.square")).toHaveCount(1);
  await page.getByTitle("Przenieś w górę").click();
  await expect(area.locator(".bodyEmbed + .bodyGallery")).toHaveCount(1);
  await page.getByTitle("Cofnij zmianę").click();
  await markdown(page).click();
  await expect(source).toHaveValue(
    saved
      .replace("columns-2", "columns-4")
      .replace('class="embed"', 'class="embed square"'),
  );
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("Nowe bloki w Markdown, w cytacie i przy nazwach ze spacją", async ({
  page,
}) => {
  const area = await start(page, "Test zapisu");
  await markdown(page).click();
  const source = page.getByLabel("Treść Markdown");
  const image = "../../../assets/images/me/koszulka%20\\(1\\).webp";
  const text = [
    "> Tekst",
    ">",
    '> <div class="photo-gallery columns-3">',
    ">",
    `> ![Portret](${image})`,
    `> ![](${image})`,
    ">",
    "> </div>",
    "",
    "```rust title",
    "fn main() {}",
    "```",
    "",
    "Koniec",
  ].join("\n");
  await source.fill(text);
  await visual(page).click();
  await expect(area.locator("blockquote .bodyGallery img")).toHaveCount(2);
  await expect
    .poll(() =>
      area
        .locator(".bodyGallery img")
        .first()
        .evaluate((el: HTMLImageElement) => el.naturalWidth),
    )
    .toBeGreaterThan(0);
  await area.locator("pre").click();
  await expect(page.getByLabel("Język kodu")).toHaveValue("rust");
  await area.locator("p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await markdown(page).click();
  await expect(source).toHaveValue(text + "!");
  await source.fill("");
  await add(page, "Film / iframe");
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Adres lub kod iframe")
    .fill(
      '<iframe src="https://example.org/a?b=1&amp;c=2" title="Mapa"></iframe>',
    );
  await expect(dialog.getByLabel("Tytuł")).toHaveValue("Mapa");
  await dialog.getByRole("button", { name: "Osadź" }).click();
  await expect(source).toHaveValue(
    /data-src="https:\/\/example\.org\/a\?b=1&amp;c=2"/,
  );
  await visual(page).click();
  await expect(area.locator(".bodyEmbed")).toContainText("Mapa");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
