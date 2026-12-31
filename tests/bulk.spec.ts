import { test, expect } from "@playwright/test";

test("Strony: zaznaczanie własnych treści, archiwizacja i drzewo lokalizacji", async ({
  page,
}) => {
  await page.goto("/#services");
  await page.getByLabel("Filtr", { exact: true }).selectOption("own");
  const checks = page.locator(".postCheck");
  await checks.first().check();
  await page.screenshot({ path: "test-results/bulk-pages.png" });
  await page.getByRole("button", { name: "Archiwizuj", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Uwzględnij/).check();
  await expect(dialog.locator("li")).toHaveCount(3);
  await dialog.getByRole("button", { name: /^Archiwizuj/ }).click();
  await expect(page.getByRole("status")).toContainText("Zarchiwizowano");
  await expect(page.locator(".contentRow")).toHaveCount(0);

  // Everything comes back from the change history.
  await page.goto("/#history");
  page.on("dialog", (box) => box.accept());
  const undo = page
    .locator(".historyRow", { hasText: "Archiwizacja" })
    .locator("button:enabled");
  for (const left of [2, 1, 0]) {
    await undo.first().click();
    await expect(undo).toHaveCount(left);
  }
  await page.goto("/#services");
  await page.getByLabel("Filtr", { exact: true }).selectOption("own");
  await expect(checks).toHaveCount(1);

  // Pages without their own content stay on the list, but cannot be chosen.
  await page.getByRole("button", { name: "Treści", exact: true }).click();
  await page.getByTitle("Podstrony", { exact: true }).click();
  await expect(checks.first()).toBeDisabled();
  await expect(page.getByLabel("Zaznacz stronę")).toBeDisabled();
  await page.getByTitle("Strony taksonomii").click();
  await expect(checks.first()).toBeDisabled();
  await page.screenshot({ path: "test-results/bulk-taxonomies.png" });

  await page.goto("/#locations");
  await page.getByLabel(/^Zaznacz własne treści/).check();
  await expect(page.locator(".bulkBar b")).toHaveText("Wybrano 3");
  await page.getByLabel("Zaznacz Hiszpania").uncheck();
  await page.screenshot({ path: "test-results/bulk-tree.png" });
  await page.getByRole("button", { name: "Usuń", exact: true }).click();
  await expect(dialog.locator("li")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Usuń trwale" }).click();
  await expect(checks).toHaveCount(1);
});

test("Pytania FAQ: masowe archiwum, przywracanie i usuwanie", async ({
  page,
}) => {
  await page.goto("/#faq");
  const rows = page.locator(".questionRow");
  const question = rows.locator("b");
  await page.getByPlaceholder("Szukaj pytań i odpowiedzi…").fill("wizytówki");
  const names = (await question.allInnerTexts()).slice(0, 2);
  for (const name of names) await page.getByLabel("Zaznacz: " + name).check();
  await page.screenshot({ path: "test-results/bulk-faq.png" });
  await page.getByRole("button", { name: "Archiwizuj", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Archiwizuj (2)" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("Zaznacz: " + names[0])).toHaveCount(0);

  await page.getByPlaceholder("Szukaj pytań i odpowiedzi…").fill("");
  await page.getByLabel("Źródło pytań").selectOption("archive");
  await expect(rows).toHaveCount(2);
  await page.getByLabel("Zaznacz: " + names[0]).check();
  await page.getByRole("button", { name: "Przywróć", exact: true }).click();
  await dialog.getByRole("button", { name: "Przywróć (1)" }).click();
  await expect(rows).toHaveCount(1);
  await page.getByLabel("Zaznacz stronę").check();
  await page.getByRole("button", { name: "Usuń", exact: true }).click();
  await dialog.getByRole("button", { name: "Usuń (1)" }).click();
  await expect(rows).toHaveCount(0);
  await page.getByLabel("Źródło pytań").selectOption("base");
  await expect(page.getByLabel("Zaznacz: " + names[0])).toBeVisible();
});

test("Media: tylko nieużywane obrazy, archiwum i trwałe usunięcie", async ({
  page,
}) => {
  await page.goto("/#media");
  const tiles = page.locator(".mediaTile");
  await page.getByLabel("Folder").selectOption("companies");
  await expect(tiles.first()).toBeVisible();
  await expect(page.locator(".postCheck")).toHaveCount(0);
  await tiles.first().locator("button").click();
  await expect(page.getByText(/^Używany w: /)).toBeVisible();
  await page.getByRole("button", { name: "Zamknij" }).click();

  await page.getByLabel("Które obrazy").selectOption("free");
  await page.getByLabel("Folder").selectOption("others");
  const total = await tiles.count();
  await page.locator(".postCheck").nth(0).check();
  await page.locator(".postCheck").nth(1).check();
  await page.screenshot({ path: "test-results/bulk-media.png" });
  await page.getByRole("button", { name: "Archiwizuj", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Archiwizuj (2)" }).click();
  await expect(tiles).toHaveCount(total - 2);

  await page.getByLabel("Które obrazy").selectOption("archive");
  await expect(tiles).toHaveCount(2);
  await expect
    .poll(() =>
      tiles
        .locator("img")
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.locator(".postCheck").first().check();
  await page.getByRole("button", { name: "Przywróć", exact: true }).click();
  await dialog.getByRole("button", { name: "Przywróć (1)" }).click();
  await expect(tiles).toHaveCount(1);
  await page.getByLabel("Zaznacz stronę").check();
  await page.getByRole("button", { name: "Usuń", exact: true }).click();
  await dialog.getByRole("button", { name: "Usuń trwale (1)" }).click();
  await expect(tiles).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Które obrazy").selectOption("free");
  await page.locator(".postCheck").first().check();
  await page.screenshot({ path: "test-results/bulk-media-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
