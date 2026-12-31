import { test, expect } from "@playwright/test";
test("Pulpit na komputerze i telefonie", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Cześć, Radosław!");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "test-results/panel.png" });
  await page.getByRole("button", { name: "Aplikacje Adamczyk.TOP" }).click();
  await expect(page.locator("#suite-panel section a")).toHaveCount(4);
  await page.screenshot({ path: "test-results/apps.png" });
  await page.keyboard.press("Escape");
  await expect(page.locator("#suite-panel")).toHaveCount(0);
  await page.getByTitle("Tryb ciemny").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByTitle("Menu", { exact: true }).click();
  const content = page.getByRole("button", { name: "Treści", exact: true });
  await content.click();
  await expect(page.getByTitle("Media", { exact: true })).toBeHidden();
  await content.click();
  await page.getByTitle("Media", { exact: true }).click();
  await expect(page.locator(".gallery button").first()).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").locator("input").fill("Dane strukturalne");
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ hasText: "Dane strukturalne" })
    .first()
    .click();
  await page.getByRole("button", { name: "Podgląd" }).click();
  await expect(page.locator(".preview h1")).toBeVisible();
  expect(errors).toEqual([]);
});
test("Grupy menu, aktywna strona i tryb ikon", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("/#technologies");
  const menu = page.getByRole("navigation", { name: "Menu główne" });
  const offer = menu.getByRole("button", { name: "Oferta" });
  const marketing = menu.getByRole("button", { name: "Marketing" });
  const active = menu.locator('[aria-current="page"]');
  await expect(offer).toHaveAttribute("aria-expanded", "true");
  await expect(active).toHaveText("Technologie");
  await expect(active).toBeVisible();
  await expect(menu).not.toContainText(/\d/);
  await marketing.press("Enter");
  await expect(menu.getByTitle("Analityka")).toBeVisible();
  await expect(active).toBeVisible();
  await offer.click();
  await expect(active).toBeHidden();
  await page.getByTitle("Zwiń menu").click();
  await expect(offer).toBeHidden();
  await expect(active).toBeVisible();
  await menu.getByTitle("Usługi").click();
  await page.getByTitle("Rozwiń menu").click();
  await expect(active).toBeVisible();
  await expect(active).toHaveText("Usługi");
  await expect(marketing).toHaveAttribute("aria-expanded", "true");
  await offer.click();
  await page.goBack();
  await expect(active).toHaveText("Technologie");
  await expect(active).toBeVisible();
});
test("Szkic, Markdown, FAQ, ponowny odczyt, archiwizacja i cofnięcie", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  await page.getByLabel("Tytuł wpisu").fill("Zażółć gęślą jaźń");
  await page.getByLabel("Opis strony").fill("Opis wpisu");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByLabel("Treść Markdown").fill("## Tekst testowy\n\n**Próba**");
  await page.getByText("Dodaj FAQ").click();
  await page.getByLabel("Pytanie 1").fill("Pytanie?");
  await page.getByLabel("Odpowiedź 1").fill("Odpowiedź");
  await page.getByRole("button", { name: "Wybierz zdjęcie" }).click();
  await page.locator(".gallery button").first().click();
  await page.getByRole("button", { name: "Zapisz szkic" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await page.reload();
  await page.locator(".recentRow").filter({ hasText: "Zażółć" }).click();
  await expect(page.getByLabel("Treść wizualna").locator("strong")).toHaveText(
    "Próba",
  );
  await expect(page.getByLabel("Pytanie 1")).toHaveValue("Pytanie?");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Archiwizuj dokument" }).click();
  await page.getByRole("button", { name: "System", exact: true }).click();
  await page.getByTitle("Historia zmian").click();
  await page.getByRole("button", { name: "Cofnij" }).first().click();
  await expect(page.getByRole("status")).toHaveText("Cofnięto zmianę");
});
test("Edycja sekcji strony i tłumaczenia", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Edytuj stronę główną").click();
  await page
    .getByRole("textbox", { name: "Metadane / Tytuł", exact: true })
    .fill("Przykładowy tytuł");
  await page.getByText("Zapisz w Astro").click();
  await page.getByText("Edytuj stronę główną").click();
  await expect(
    page.getByRole("textbox", { name: "Metadane / Tytuł", exact: true }),
  ).toHaveValue("Przykładowy tytuł");
  await page.getByText("Wróć").click();
  await page.getByTitle("Wpisy blogowe", { exact: true }).click();
  await page.locator(".versions .absent").first().click();
  await expect(page.getByLabel("Klucz tłumaczenia")).not.toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Zapisz szkic" }),
  ).toBeVisible();
});
test("SEO i wersje językowe w jednym wierszu artykułu", async ({ page }) => {
  await page.goto("/#blog");
  const rows = page.locator(".contentRow");
  const search = page.getByPlaceholder("Szukaj treści…");
  await expect(rows.first()).toBeVisible();
  await page.screenshot({ path: "test-results/blog-list.png" });
  await expect(page.locator(".rail nav")).not.toContainText(
    /Tłumaczenia|Przegląd SEO/,
  );
  await search.fill("schema-ai-search");
  await expect(rows).toHaveCount(1);
  await expect(rows.locator(".seoIcon")).toHaveCount(3);
  await page.getByLabel("Język", { exact: true }).selectOption("en");
  await expect(rows.locator(".details small")).toContainText("EN");
  await expect(rows.locator(".versions button")).toHaveCount(3);
  await rows.getByRole("button", { name: /^Hiszpański/ }).click();
  await expect(page.getByRole("tab", { name: "Hiszpański" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByText("Wróć").click();
  await search.fill("new-website");
  await expect(rows.locator(".absent")).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/blog-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await rows.getByRole("button", { name: /^Angielski · Dodaj/ }).click();
  await page.getByTitle("Panel ustawień").click();
  await expect(page.getByRole("tab", { name: "Angielski" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByLabel("Klucz tłumaczenia")).toHaveValue("new-website");
  await page.getByTitle("Zamknij ustawienia").click();
  await page.getByLabel("Tytuł wpisu").fill("Test translation");
  await page.locator(".docSeo").click();
  await page.getByText("Edytuj fragment").click();
  await page.getByLabel("Opis meta").fill("");
  await expect(page.locator(".seoDetails .red")).toBeVisible();
  await page.getByLabel("Opis meta").fill("Test description");
  await page.getByTitle("Zamknij ustawienia").click();
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByLabel("Treść Markdown").fill("### Heading");
  await page.locator(".docSeo").click();
  await expect(page.locator(".seoDetails .yellow")).toBeVisible();
  await page.getByTitle("Zamknij ustawienia").click();
  await page.getByLabel("Treść Markdown").fill("## Heading");
  await page.locator(".docSeo").click();
  await expect(page.locator(".seoDetails .green")).toBeVisible();
  await page.getByRole("button", { name: "Zapisz szkic" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await search.fill("Test translation");
  await expect(rows).toHaveCount(1);
  await expect(rows.locator(".draft .green")).toHaveCount(1);
  await expect(rows.locator(".absent")).toHaveCount(1);
});
test("Status podstron, metadane szablonu i brak danych", async ({ page }) => {
  await page.goto("/#pages");
  await expect(page.locator(".contentRow")).toHaveCount(5);
  await expect(page.locator(".contentRow .seoIcon")).toHaveCount(15);
  await expect(page.locator(".contentRow .black")).toHaveCount(0);
  await page.locator(".recentRow").first().click();
  await page.getByLabel("Metadane / Tytuł", { exact: true }).fill("");
  await expect(page.locator(".seoDetails .red")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Wróć").click();
  await page.locator("nav").getByTitle("Case studies").click();
  await page.locator(".versions button").first().click();
  await page.locator(".docSeo").click();
  await expect(page.locator(".seoDetails .black")).toBeVisible();
  await page.getByText("Wróć").click();
  await page.locator("nav").getByRole("button", { name: "Oferta" }).click();
  await page.locator("nav").getByTitle("Usługi").click();
  await expect(
    page.locator(".versions .green, .versions .yellow").first(),
  ).toBeVisible();
});
test("Typy treści w menu, filtr rodzaju i zapis strony z szablonu", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page.locator(".rail nav");
  await menu.getByRole("button", { name: "Oferta" }).click();
  for (const name of [
    "Usługi",
    "Specjalizacje",
    "Branże",
    "Technologie",
    "Lokalizacje",
    "Podstrony",
    "Wpisy blogowe",
    "Strony taksonomii",
    "Case studies",
  ]) {
    await menu.getByTitle(name, { exact: true }).click();
    await expect(page.locator("h1")).toHaveText(name);
    await expect(
      page.locator(".listing .recentRow, .treeRow").first(),
    ).toBeVisible();
  }
  await menu.getByTitle("Branże").click();
  const row = page
    .locator(".recentRow")
    .filter({ hasText: "/specjalizacje/branze/medycyna" });
  await expect(row).toContainText("Szablon");
  await row.click();
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByLabel("Treść Markdown").fill("## SEO dla gabinetów");
  await page.screenshot({ path: "test-results/industry.png" });
  await page.getByRole("button", { name: "Zapisz w Astro" }).click();
  await expect(row).toContainText("Własna treść");
  await menu.getByTitle("Strony taksonomii").click();
  await page.getByLabel("Rodzaj strony").selectOption("Kategoria bloga");
  await page.locator(".recentRow").filter({ hasText: "/blog/wiedza" }).click();
  await expect(page.locator("h1")).toContainText("Kategoria bloga: Wiedza");
});
test("Drzewo lokalizacji: kraj, region, miasto i nowa dzielnica", async ({
  page,
}) => {
  await page.goto("/#locations");
  const row = (name: string) =>
    page
      .locator(".treeRow")
      .filter({ has: page.getByText(name, { exact: true }) });
  await expect(page.locator(".level0")).toHaveCount(3);
  await expect(page.locator(".level1")).toHaveCount(16);
  await page
    .getByRole("button", { name: "Rozwiń: Województwo mazowieckie" })
    .click();
  await expect(row("Województwo mazowieckie")).toContainText("Szablon");
  await expect(row("Warszawa")).toHaveClass(/level2/);
  await page.getByRole("button", { name: "Dodaj dzielnicę: Warszawa" }).click();
  await page.getByLabel("Nazwa dzielnicy").fill("Praga-Południe");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByLabel("Treść Markdown").fill("## SEO na Pradze");
  await page.getByRole("button", { name: "Zapisz w Astro" }).click();
  await expect(row("Praga-Południe")).toHaveClass(/level3/);
  await page.screenshot({ path: "test-results/locations.png" });
  await row("Praga-Południe").locator(".treeName").click();
  await expect(page.getByLabel("Nazwa dzielnicy")).toHaveValue(
    "Praga-Południe",
  );
  await expect(
    page.getByRole("link", {
      name: "/specjalizacje/lokalizacje/polska/warszawa/praga-poludnie",
    }),
  ).toBeVisible();
  await page.getByText("Wróć").click();
  await page
    .getByRole("textbox", { name: /Szukaj lokalizacji/ })
    .fill("andaluc");
  await expect(row("Hiszpania")).toBeVisible();
  await expect(row("Polska")).toHaveCount(0);
  await expect(page.locator(".level2").first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/locations-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
