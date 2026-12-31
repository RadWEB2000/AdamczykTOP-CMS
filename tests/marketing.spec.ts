import { test, expect } from "@playwright/test";
import { unzipSync } from "fflate";
import fs from "node:fs";
test("Analityka pokazuje stan API i dane po udanej próbie", async ({ page }) => {
  await page.route("**/api/reports", async (route) => {
    const body = route.request().postDataJSON();
    const data = await (await route.fetch({ data: { op: "read", id: body.id } })).json();
    data.providers[0].missing = [];
    data.sync = { automatic: true, next: Date.now() + 900000 };
    if (body.op === "read") {
      data.sync.error = "SERVICE_DISABLED searchconsole.googleapis.com";
    } else {
      data.rows = [{ date:body.to, values:[11,43] }];
      data.method = "API";
      data.updated = Date.now();
    }
    await route.fulfill({ json: data });
  });
  await page.goto("/#reports");
  await expect(page.getByRole("alert")).toContainText("Search Console API");
  await expect(page.getByText(/Ponowna próba/)).toBeVisible();
  await page.getByRole("button", {name:"Pobierz z API"}).click();
  await expect(page.locator(".metrics strong").first()).toHaveText("11");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("Raport CSV, zmiana źródła, linki w pasku", async ({ page }) => {
  await page.goto("/#reports");
  await expect(page).toHaveTitle("Nexus — Adamczyk.TOP");
  await expect(page.getByRole("button", { name: "Nexus — pulpit Adamczyk.TOP" })).toBeVisible();
  await page.getByRole("button", {name:"Aplikacje Adamczyk.TOP"}).click();
  await expect(page.getByRole("link", {name:"Forge"})).toHaveAttribute(
    "href",
    "https://forge.adamczyk.top/",
  );
  await expect(page.locator("#suite-panel footer a").last()).toHaveAttribute(
    "href",
    "https://adamczyk.top",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".sourceList button")).toHaveCount(10);
  await page
    .getByLabel("Plik CSV")
    .setInputFiles({
      name: "gsc.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Date,Clicks,Impressions\n2026-03-01,2,43\n2026-03-02,5,74",
      ),
    });
  await expect(page.locator(".metrics strong").first()).toHaveText("7");
  await page.screenshot({ path: "test-results/reports.png" });
  await page.reload();
  await expect(page.locator(".metrics strong").last()).toHaveText("117");
  await page.getByLabel("Od", { exact: true }).fill("2026-03-02");
  await expect(page.locator(".metrics strong").first()).toHaveText("5");
  await page.getByRole("button", { name: "Instagram" }).click();
  await expect(page.locator(".metrics strong")).toHaveText("—");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("Karuzela z wpisu, edycja, trwałość i eksport PNG", async ({ page }) => {
  await page.goto("/#carousel");
  await page.getByLabel("Materiał źródłowy").selectOption({ index: 1 });
  await page.getByText("Generuj z treści").click();
  await expect(page.locator(".slideIndex").nth(1)).toBeVisible();
  await page.getByLabel("Nagłówek").fill("Jak uporządkować treść na stronie?");
  await page
    .getByLabel("Treść slajdu")
    .fill("Zacznij od pytań, które słyszysz od klientów.");
  await page.getByTitle("Duplikuj slajd").click();
  await page.getByTitle("Przenieś w lewo").click();
  await page.reload();
  await expect(page.getByLabel("Nagłówek")).toHaveValue(
    "Jak uporządkować treść na stronie?",
  );
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "test-results/carousel.png" });
  const download = page.waitForEvent("download", { timeout: 12000 });
  await page.getByText("Pobierz ZIP").click();
  const files = unzipSync(fs.readFileSync(await (await download).path()));
  expect(Object.keys(files)).toHaveLength(
    await page.locator(".slideIndex").count(),
  );
  const first = Buffer.from(files["01.png"]);
  expect([first.readUInt32BE(16), first.readUInt32BE(20)]).toEqual([
    1080, 1350,
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("Podgląd karuzeli zachowuje proporcje każdego formatu", async ({ page }) => {
  await page.goto("/#carousel");
  const canvas = page.getByLabel("Podgląd slajdu");
  for (const width of [1567, 1000, 390]) {
    await page.setViewportSize({ width, height: 878 });
    for (const height of [1350, 1080, 1920]) {
      await page.getByLabel("Format").selectOption(String(height));
      await expect
        .poll(() =>
          canvas.evaluate((c) => {
            const box = c.getBoundingClientRect();
            return box.height / box.width;
          }),
        )
        .toBeCloseTo(height / 1080, 1);
      await page.screenshot({
        path: `test-results/carousel-${width}-${height}.png`,
      });
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});
test("Artykuł miasta, domyślne FAQ regionu i osobne pola dzielnicy", async ({
  page,
}) => {
  await page.goto("/#locations");
  const row = (s: string) =>
    page
      .locator(".treeRow")
      .filter({ has: page.getByText(s, { exact: true }) });
  await row("Województwo mazowieckie").locator(".treeName").click();
  await expect(page.getByText("Skopiuj FAQ do edycji")).toBeVisible();
  await expect(page.getByText("Skopiuj artykuł do edycji")).toBeVisible();
  await page.getByText("Wróć").click();
  await page
    .getByRole("button", { name: "Rozwiń: Województwo mazowieckie" })
    .click();
  await row("Warszawa").locator(".treeName").click();
  await page.getByText("Skopiuj artykuł do edycji").click();
  await expect(page.getByLabel("Treść wizualna")).toHaveText(/w Warszawie/);
  await expect(page.getByLabel("Treść wizualna")).not.toHaveText(/\{\w+\}/);
  page.once("dialog", (d) => d.accept());
  await page.getByText("Wróć").click();
  await page.getByRole("button", { name: "Dodaj dzielnicę: Warszawa" }).click();
  await expect(page.getByLabel("Nazwa dzielnicy")).toBeVisible();
  await expect(page.getByText("Skopiuj FAQ do edycji")).toHaveCount(0);
});
test("Pola technologii i FAQ, zachowanie szkicu oraz wybór powiązań", async ({
  page,
}) => {
  await page.goto("/#technologies");
  await page
    .locator(".recentRow")
    .filter({ hasText: "/specjalizacje/technologie/wordpress" })
    .first()
    .click();
  await page.getByLabel("Treść wizualna").fill("Tekst w trakcie edycji");
  await page.locator(".optionTabs").getByText("Strona").click();
  await page.getByText("Skopiuj FAQ do edycji").click();
  await expect(page.getByLabel("Pytanie 1", { exact: true })).not.toHaveValue(
    "",
  );
  await page.getByText(/Opis technologii i lista SEO/).click();
  await page
    .locator(".fieldGroup textarea")
    .first()
    .fill("Tekst o WordPressie");
  await page.getByText("Zapisz w Astro").click();
  await expect(page.getByLabel("Treść wizualna")).toHaveText(
    "Tekst w trakcie edycji",
  );
  await page.getByText(/Opis technologii i lista SEO/).click();
  await expect(page.locator(".fieldGroup textarea").first()).toHaveValue(
    "Tekst o WordPressie",
  );
  await page.goto("/?new");
  await page.getByRole("button", { name: "Nowy wpis" }).click();
  await page.getByText("Tagi i powiązania").click();
  await page.getByLabel("Usługi", { exact: true }).selectOption("technical");
  await page
    .getByLabel("Specjalizacje i lokalizacje")
    .selectOption("city:Q270");
  await expect(page.locator(".chips")).toContainText([
    "Techniczne SEO",
    "Warszawa",
  ]);
});
