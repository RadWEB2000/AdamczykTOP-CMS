import { test, expect } from "@playwright/test";

test("Zaznaczanie wyników, paginacja i zakres tłumaczeń", async ({ page }) => {
  await page.goto("/#blog");
  const checks = page.locator(".postCheck");
  await page.getByLabel("Zaznacz stronę").check();
  await expect(page.locator(".bulkBar b")).toHaveText("Wybrano 12");
  await page.getByRole("button", { name: "Następna strona" }).click();
  await checks.first().check();
  await expect(page.locator(".bulkBar b")).toHaveText("Wybrano 13");
  await page.getByRole("button", { name: /Zaznacz wszystkie/ }).click();
  await page.getByRole("button", { name: "Poprzednia strona" }).click();
  await expect(page.getByLabel("Zaznacz stronę")).toBeChecked();
  const search = page.getByPlaceholder("Szukaj treści…");
  await search.fill("schema-ai-search");
  await expect(checks).toHaveCount(1);
  await expect(checks).not.toBeChecked();
  await checks.check();
  await page.getByRole("button", { name: "Archiwizuj", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("li")).toHaveCount(1);
  await dialog.getByLabel(/Uwzględnij/).check();
  await expect(dialog.locator("li")).toHaveCount(3);
  await dialog.getByText("Anuluj").click();
  await search.fill("");
  await checks.first().check();
  await checks.nth(1).check();
  await page.screenshot({ path: "test-results/posts-bulk.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/posts-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("Szybka edycja, archiwizacja i trwałe usunięcie wpisów testowych", async ({
  page,
}) => {
  await page.goto("/#blog");
  await page.evaluate(async () => {
    const { token } = await (await fetch("/api/state")).json();
    for (const key of ["a", "b"]) {
      const response = await fetch("/api/document", {
        method: "POST",
        headers: { "x-cms-token": token, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "content/blog/pl/test-zbiorczy-" + key + ".md",
          revision: null,
          data: {
            title: "Test zbiorczy " + key,
            description: "Opis",
            translationKey: "test-zbiorczy-" + key,
            date: "2026-02-01",
            category: "news",
            draft: true,
          },
          body: "## Treść wpisu",
        }),
      });
      if (!response.ok) throw Error(await response.text());
    }
  });
  await page.reload();
  const search = page.getByPlaceholder("Szukaj treści…");
  await search.fill("test-zbiorczy-");
  const rows = page.locator(".blogRow");
  await expect(rows).toHaveCount(2);
  const a = rows.filter({ hasText: "Test zbiorczy a" });
  await a.getByRole("button", { name: /Szybka edycja/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Data publikacji").fill("2026-10-19");
  await dialog.getByLabel("Status").selectOption("live");
  await dialog.getByLabel("Tytuł SEO").fill("Nowy tytuł meta");
  await dialog.getByLabel("Opis meta").fill("Opis po zmianie");
  await dialog.getByLabel("Adres URL").fill("test-zbiorczy-b");
  await dialog.getByText("Zapisz zmiany").click();
  await expect(dialog.getByRole("alert")).toContainText("zajęty");
  await dialog.getByLabel("Adres URL").fill("nowy-adres-wpisu");
  await page.screenshot({ path: "test-results/posts-quick.png" });
  await dialog.getByText("Zapisz zmiany").click();
  await expect(dialog).toHaveCount(0);
  await expect(a).toContainText("/blog/nowy-adres-wpisu");
  await expect(a).toContainText("19 paź 2026");
  await a.getByRole("button", { name: /Szybka edycja/ }).click();
  await expect(dialog.getByLabel("Opis meta")).toHaveValue("Opis po zmianie");
  await expect(dialog.getByLabel("Tytuł SEO")).toHaveValue("Nowy tytuł meta");
  await expect(dialog.getByLabel("Status")).toHaveValue("live");
  await dialog.getByText("Anuluj").click();
  await a.locator(".postCheck").check();
  await page.locator(".bulkButtons").getByText("Archiwizuj").click();
  await dialog.getByText("Archiwizuj (1)").click();
  await expect(rows).toHaveCount(1);
  await page.locator(".postCheck").check();
  await page.locator(".bulkButtons").getByText("Usuń").click();
  await dialog.getByText("Usuń trwale (1)").click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText("Brak wyników w tym widoku.")).toBeVisible();
});
