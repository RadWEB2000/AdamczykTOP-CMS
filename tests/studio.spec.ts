import { test, expect } from "@playwright/test";
test("Sekcje, menu, ochrona zmian i zapis Open Graph strony", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Edytuj stronę główną").click();
  await expect(page.locator(".rail")).toBeVisible();
  await page
    .getByLabel("Metadane / Tytuł", { exact: true })
    .fill("Moja strona");
  await page.locator(".tabList button").nth(1).click();
  await page.screenshot({ path: "test-results/sections.png" });
  await page.locator(".tabList button").first().click();
  await expect(
    page.getByLabel("Metadane / Tytuł", { exact: true }),
  ).toHaveValue("Moja strona");
  page.once("dialog", (d) => d.dismiss());
  await page.getByTitle("Media", { exact: true }).click();
  await expect(page.locator(".sectionForm")).toBeVisible();
  await page.getByText("Generuj Open Graph").click();
  await page.getByRole("button", { name: "Zapisz Open Graph" }).click();
  await expect(page.locator(".pageImage img")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/sections-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  page.once("dialog", (d) => d.accept());
  await page.getByText("Wróć").click();
  await page.reload();
  await page.getByText("Edytuj stronę główną").click();
  await expect(page.locator(".pageImage img")).toBeVisible();
});
test("Okładka, ilustracja i OG zapisują się w tym samym szkicu", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  await page
    .getByLabel("Tytuł wpisu")
    .fill("Jak zwiększyć widoczność firmy w Google?");
  await page.getByLabel("Opis strony").fill("Przewodnik");
  await page.getByLabel("Treść wizualna").fill("Testowe wprowadzenie");
  await page.locator(".optionTabs").getByText("Wpis").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/writing.png" });
  await page.getByText("Generuj grafikę", { exact: true }).click();
  const pair = page.getByText("Ustaw okładkę i Open Graph");
  await expect(pair).toBeEnabled();
  await page.screenshot({ path: "test-results/studio.png" });
  await pair.click();
  await expect(page.locator(".coverEdit img")).toBeVisible();
  await page.locator(".optionTabs").getByText("Blok").click();
  await page.getByTitle("Generuj ilustrację").click();
  await page.locator(".studioControls select").selectOption("lines");
  await page.getByText("Wstaw do treści").click();
  await expect(page.locator(".visualBody img[data-origin]")).toBeVisible();
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await expect(page.getByLabel("Treść Markdown")).toHaveValue(
    /assets\/images\/cms\/.*-body-/,
  );
  await page.getByText("Zapisz szkic").click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await page.reload();
  await page
    .locator(".recentRow")
    .filter({ hasText: "Jak zwiększyć widoczność firmy" })
    .first()
    .click();
  await expect(page.locator(".coverEdit img")).toHaveAttribute(
    "src",
    /-cover-/,
  );
  await page.getByText("Open Graph", {exact:true}).click();
  await expect(page.locator(".postGraphics img")).toHaveAttribute(
    "src",
    /-og-/,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/writing-mobile.png" });
  await page.getByTitle("Panel ustawień").click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Generuj grafikę", { exact: true }).click();
  await expect(pair).toBeEnabled();
  await page.screenshot({ path: "test-results/studio-mobile.png" });
  expect(
    await page
      .locator("dialog")
      .evaluate((n) => n.scrollWidth <= n.clientWidth),
  ).toBeTruthy();
});

test("Generator z menu eksportuje wszystkie formaty i zapisuje w mediach", async ({
  page,
}) => {
  await page.goto("/#studio");
  await page.getByRole("combobox", { name: /Szablon/ }).selectOption("poster");
  await page.getByText("Zmień zdjęcie").click();
  await page.locator(".gallery button").first().click();
  await page.getByText("Zapisz w mediach").click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await page.getByRole("combobox", { name: /Szablon/ }).selectOption("lines");
  for (const [name, w, h] of [
    ["Okładka", 1600, 900],
    ["Ilustracja", 1200, 800],
    ["Open Graph", 1200, 630],
  ] as const) {
    await page.getByRole("button", { name, exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText("Pobierz plik").click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.webp$/);
    const sharp = (await import("sharp")).default;
    const metadata = await sharp(await download.path()).metadata();
    expect([metadata.width, metadata.height]).toEqual([w, h]);
  }
});
