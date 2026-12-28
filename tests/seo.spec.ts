import { test, expect } from "@playwright/test";

test("SEO wpisu, podgląd, frazy i zapis ustawień", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  const badge = page.locator(".docSeo");
  const panel = page.locator(".seoPanel");
  const article = page.getByLabel("Treść wizualna");
  await badge.click();
  await expect(badge).toHaveText("0 / 100");
  await panel.getByText("Edytuj fragment").click();
  await page.getByLabel("Tytuł wpisu").fill("Łódź nocą w obiektywie");
  await panel.getByLabel("Tytuł SEO").fill("Łódź nocą | Zdjęcia");
  await expect(panel.locator(".snippetTitle")).toHaveText(
    "Łódź nocą | Zdjęcia",
  );
  await panel
    .getByLabel("Opis meta")
    .fill("Łódź nocą i ciekawe miejsca do odwiedzenia.");
  await expect(page.getByLabel("Tytuł wpisu")).toHaveValue(
    "Łódź nocą w obiektywie",
  );
  await expect(panel.locator(".snippetUrl")).toHaveText(
    "https://adamczyk.top/blog/lodz-noca-w-obiektywie",
  );
  await panel.getByText("Edytuj fragment").click();
  const keyword = panel.getByLabel("Fraza kluczowa", { exact: true });
  await keyword.fill("łódź nocą");
  await keyword.press("Enter");
  await panel.getByLabel("To jest kluczowa treść").check();
  await expect(panel.getByText("Adres URL zawiera frazę.")).toBeVisible();
  const score = await badge.innerText();
  await article.fill("Łódź nocą to idealne miejsce na spacer.");
  await expect(panel.getByText("Fraza występuje w treści.")).toBeVisible();
  await expect(badge).not.toHaveText(score);
  await keyword.fill("spacer");
  await keyword.press("Enter");
  await panel.getByTitle("Ustaw jako główną frazę").click();
  await expect(panel.getByText("Dodaj frazę do tytułu SEO.")).toBeVisible();
  await panel.getByLabel("Usuń frazę spacer").click();
  await expect(panel.getByText("Fraza występuje w tytule SEO.")).toBeVisible();
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page
    .getByLabel("Treść Markdown")
    .fill("## Łódź nocą\n\n[Łódź](/lodz) i [aparat](https://example.org)");
  await panel.getByRole("button", { name: "Linki", exact: true }).click();
  await expect(panel.getByText("Linki w treści (2)")).toBeVisible();
  await panel
    .getByRole("button", { name: "Udostępnianie", exact: true })
    .click();
  await panel.getByText("Edytuj Open Graph").click();
  await expect(page.getByText("Generuj Open Graph")).toBeVisible();
  await page.getByRole("button", { name: "Zapisz szkic" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano");
  await page.reload();
  await page
    .locator(".recentRow")
    .filter({ hasText: "Łódź nocą w obiektywie" })
    .first()
    .click();
  await page
    .locator(".optionTabs")
    .getByRole("button", { name: "SEO" })
    .click();
  await expect(panel.getByLabel("To jest kluczowa treść")).toBeChecked();
  await expect(panel.getByTitle("Główna fraza")).toHaveText("łódź nocą");
  await expect(panel.locator(".seoChecks")).toHaveCount(4);
  await panel.getByText("Dodatkowo").click();
  await expect(panel.getByText("Tekst zawiera link zewnętrzny.")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await badge.click();
  await expect(panel).toBeVisible();
  await page.screenshot({ path: "test-results/seo-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("SEO analizuje frazę w istniejącym artykule", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1180 });
  await page.goto("/#blog");
  await page.getByPlaceholder("Szukaj treści…").fill("new-website");
  await page
    .locator(".versions")
    .getByRole("button", { name: /^Polski/ })
    .click();
  await page.locator(".docSeo").click();
  const field = page.getByLabel("Fraza kluczowa", { exact: true });
  await field.fill("nowa strona");
  await field.press("Enter");
  await expect(page.getByText("Fraza występuje w tytule SEO.")).toBeVisible();
  await page.screenshot({ path: "test-results/seo-post.png" });
  await page
    .locator(".documentOptions")
    .screenshot({ path: "test-results/seo-panel.png" });
});
