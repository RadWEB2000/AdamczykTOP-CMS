import { test, expect } from "@playwright/test";

test("Formatowanie, linki, cofanie i zapis wizualnego wpisu", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  await page.getByLabel("Tytuł wpisu").fill("Test redakcji wizualnej");
  await page.getByLabel("Opis strony").fill("Test formatowania");
  const area = page.getByLabel("Treść wizualna");
  await area.click();
  await page.keyboard.type("Nowy rozdział");
  await page.getByLabel("Styl akapitu").selectOption("2");
  await expect(area.locator("h2")).toHaveText("Nowy rozdział");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.getByTitle("Pogrubienie").click();
  await page.keyboard.type("Wprowadzenie");
  await expect(area.locator("strong")).toHaveText("Wprowadzenie");
  await page.getByTitle("Pogrubienie").click();
  await page.keyboard.type(" i ");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Tekst linku").fill("kontakt");
  await page.getByLabel("Adres linku").fill("/kontakt");
  await page.getByRole("button", { name: "Zastosuj" }).click();
  await expect(area.locator("a")).toHaveAttribute("href", "/kontakt");
  await page.getByRole("button", { name: "Dodaj blok" }).click();
  await page.getByRole("button", { name: "Link PMA" }).click();
  await expect(area.locator("aside.pma a")).toHaveAttribute("href", "/blog");
  await page.getByTitle("Cofnij zmianę").click();
  await expect(area.locator(".pma")).toHaveCount(0);
  await page.getByTitle("Ponów zmianę").click();
  await expect(area.locator(".pma")).toBeVisible();
  await page.screenshot({ path: "test-results/visual-writing.png" });
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  const source = page.getByLabel("Treść Markdown");
  await expect(source).toHaveValue(/## Nowy rozdział/);
  await expect(source).toHaveValue(/\*\*Wprowadzenie\*\*/);
  await expect(source).toHaveValue(/<aside class="pma">/);
  await page.getByRole("button", { name: "Wizualny", exact: true }).click();
  await page.getByRole("button", { name: "Zapisz szkic" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await page.reload();
  await page
    .locator(".recentRow")
    .filter({ hasText: "Test redakcji wizualnej" })
    .click();
  await expect(area.locator("h2")).toHaveText("Nowy rozdział");
  await expect(area.locator(".pma")).toBeVisible();
  await expect(area.locator("strong")).toHaveText("Wprowadzenie");
  expect(errors).toEqual([]);
});

test("Bloki Astro, tabela, widok mobilny i nieobsługiwany HTML", async ({
  page,
}) => {
  await page.goto("/#blog");
  await page.getByPlaceholder("Szukaj treści…").fill("seo-audit-checklist");
  await page.locator(".recentRow").click();
  const area = page.getByLabel("Treść wizualna");
  await expect(area).toBeVisible();
  await expect(page.locator(".rail")).toBeVisible();
  await page.getByRole("button", { name: "Zwiń menu", exact: true }).click();
  await expect(page.locator(".layout")).toHaveClass(/mini/);
  await page.getByRole("button", { name: "Rozwiń menu", exact: true }).click();
  await page.screenshot({ path: "test-results/document-desktop.png" });
  await expect(
    area.locator("aside.expert footer img[data-origin]"),
  ).toBeVisible();
  await expect(area.locator("section.sources")).toBeVisible();
  await expect(area.locator("aside.article-cta")).toBeVisible();
  await expect(area.locator("table tr")).toHaveCount(4);
  await area.locator("td").first().click();
  await page.getByText("Wiersz tabeli", { exact: false }).click();
  await expect(area.locator("table tr")).toHaveCount(5);
  await area.locator("aside.pma").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/visual-blocks.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bodyModes").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.locator(".rail")).toBeVisible();
  await page.getByLabel("Zamknij menu").click({ position: { x: 350, y: 80 } });
  await expect(page.locator(".rail")).toBeHidden();
  await page.screenshot({ path: "test-results/visual-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  const source = page.getByLabel("Treść Markdown");
  await expect(source).toHaveValue(/<span><strong>Radosław Adamczyk<\/strong>/);
  await expect(source).toHaveValue(/<section class="sources">/);
  const custom = '<div class="custom">Niestandardowy tekst</div>';
  await source.fill(custom);
  await page.getByRole("button", { name: "Wizualny", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("niestandardowy");
  await expect(source).toHaveValue(custom);
  await source.fill("## Nowy tekst\n\nWersja wizualna");
  await page.getByRole("button", { name: "Wizualny", exact: true }).click();
  await expect(area.locator("h2")).toHaveText("Nowy tekst");
  await area.locator("p").click();
  await page.getByTitle("Lista punktowana").click();
  await expect(area.locator("ul li")).toHaveText("Wersja wizualna");
  await page.getByTitle("Lista numerowana").click();
  await expect(area.locator("ol li")).toHaveText("Wersja wizualna");
  await page.getByTitle("Lista numerowana").click();
  await page.getByTitle("Cytat").click();
  await expect(area.locator("blockquote")).toHaveText("Wersja wizualna");
});

test("Panel wpisu, edycja i przenoszenie bloków bez utraty treści", async ({
  page,
}) => {
  await page.goto("/#blog");
  await page.getByPlaceholder("Szukaj treści…").fill("new-website");
  await page
    .locator(".versions")
    .getByRole("button", { name: /^Polski/ })
    .click();
  const article = page.getByLabel("Treść wizualna");
  const settings = page.getByTitle("Panel ustawień");
  const first = article.locator("h2").first();
  await page.setViewportSize({ width: 2505, height: 1301 });
  await expect(article).toBeVisible();
  const content = await page.locator(".paper").boundingBox();
  const canvas = await page.locator(".documentCanvas").boundingBox();
  expect(
    Math.abs(content!.x + content!.width / 2 - canvas!.x - canvas!.width / 2),
  ).toBeLessThan(12);
  await page.screenshot({ path: "test-results/wide-writing.png" });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.screenshot({ path: "test-results/normal-writing.png" });
  await page.getByRole("button", { name: "Dodaj blok" }).click();
  await page.getByRole("button", { name: "Nagłówek", exact: true }).click();
  await expect(article.locator("h2")).toHaveCount(4);
  await expect(article).not.toContainText("Nagłówek");
  await page.keyboard.type("Nowy tytuł");
  await expect(article.locator("h2").first()).toHaveText("Nowy tytuł");
  await page.getByTitle("Cofnij zmianę").click();
  if ((await article.locator("h2").count()) === 4)
    await page.getByTitle("Cofnij zmianę").click();
  await page.locator(".optionTabs").getByText("Wpis").click();
  await expect(first).toHaveText("Trzy rynki, trzy języki");
  await expect(page.locator(".optionTabs [aria-pressed=true]")).toHaveText(
    "Wpis",
  );
  await first.click();
  await expect(page.locator(".optionTabs [aria-pressed=true]")).toHaveText(
    "Blok",
  );
  await page.getByTitle("Przenieś w górę").click();
  await expect(article.locator(":scope > :first-child")).toHaveText(
    "Trzy rynki, trzy języki",
  );
  await page.getByTitle("Powiel blok").click();
  await expect(article.locator("h2")).toHaveCount(4);
  await settings.click();
  await expect(page.locator(".documentOptions")).toBeHidden();
  await page.getByTitle("Podgląd", { exact: true }).click();
  await expect(page.locator(".preview h2")).toHaveCount(4);
  await page.getByRole("button", { name: "Edycja", exact: true }).click();
  await page.getByTitle("Cofnij zmianę").click();
  await expect(article.locator("h2")).toHaveCount(3);
  await page.locator(".docSeo").click();
  await expect(page.locator(".seoDetails")).toBeInViewport();
});
