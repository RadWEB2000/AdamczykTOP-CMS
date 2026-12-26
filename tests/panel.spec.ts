import { test, expect } from "@playwright/test";
test("Pulpit na komputerze i telefonie", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Cześć, Radosław!");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "test-results/panel.png" });
  await page.getByTitle("Tryb ciemny").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByTitle("Menu", { exact: true }).click();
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
test("Szkic, Markdown, FAQ, ponowny odczyt, archiwizacja i cofnięcie", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  await page.getByLabel("Tytuł wpisu").fill("Zażółć gęślą jaźń");
  await page.getByLabel("Opis strony").fill("Opis wpisu");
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
  await expect(page.getByLabel("Treść Markdown")).toHaveValue(/Próba/);
  await expect(page.getByLabel("Pytanie 1")).toHaveValue("Pytanie?");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Archiwizuj dokument" }).click();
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
  await page.getByTitle("Tłumaczenia").click();
  await page.locator(".translation .dashed").first().click();
  await expect(page.getByLabel("Klucz tłumaczenia")).not.toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Zapisz szkic" }),
  ).toBeVisible();
});
test("Typy treści w menu, filtr rodzaju i zapis strony z szablonu", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page.locator(".rail nav");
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
  await page.getByLabel("Treść Markdown").fill("## SEO na Pradze");
  await page.getByRole("button", { name: "Zapisz w Astro" }).click();
  await expect(row("Praga-Południe")).toHaveClass(/level3/);
  await page.screenshot({ path: "test-results/locations.png" });
  await row("Praga-Południe").locator(".treeName").click();
  await expect(page.getByLabel("Nazwa dzielnicy")).toHaveValue(
    "Praga-Południe",
  );
  await expect(
    page.getByText("/specjalizacje/lokalizacje/polska/warszawa/praga-poludnie"),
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
