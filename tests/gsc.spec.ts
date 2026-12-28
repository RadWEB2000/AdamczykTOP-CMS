import { test, expect } from "@playwright/test";
test("Wyniki GSC, filtry, mapy, eksport, inspekcja i urządzenia mobilne", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const stats = { clicks: 4, impressions: 141, ctr: 4 / 141, position: 22.234 };
  await page.route("**/api/reports", async (route) => {
    const body = route.request().postDataJSON();
    if (body.detail?.view === "inspect")
      return route.fulfill({
        json: {
          indexStatusResult: {
            coverageState: "URL znajduje się w Google",
            verdict: "PASS",
          },
        },
      });
    const { from, to } = body.detail || body;
    const gsc = {
      from,
      to,
      updated: 1,
      total: stats,
      property: "https://adamczyk.top/",
      permission: "siteOwner",
      issues: {},
      tables: {
        query: [
          { ...stats, key: "audyt seo" },
          { ...stats, key: "pozycjonowanie" },
        ],
        page: [{ ...stats, key: "https://adamczyk.top/uslugi/seo/" }],
        country: [{ ...stats, key: "pol" }],
        device: [{ ...stats, key: "MOBILE" }],
        searchAppearance: [],
        date: Array.from({ length: 28 }, (_, i) => ({
          ...stats,
          key: new Date(Date.parse(from) + 86400000 * i)
            .toISOString()
            .slice(0, 10),
          clicks: i % 6 === 0 ? 1 : 0,
          impressions: 2 + (i % 8),
        })),
      },
      maps: [{ path: "https://adamczyk.top/", errors: "1", warnings: "0" }],
    };
    if (body.op === "gsc") {
      if (body.detail.filters?.[0]?.expression === "audyt seo")
        gsc.total.clicks = 2;
      return route.fulfill({ json: gsc });
    }
    const data = await (await route.fetch()).json();
    data.providers[0].missing = [];
    return route.fulfill({
      json: {
        ...data,
        rows: [],
        gsc,
        method: "API",
        updated: Date.now(),
        sync: { automatic: true },
      },
    });
  });
  await page.setViewportSize({ width: 1550, height: 1080 });
  await page.goto("/#reports");
  await expect(page.locator(".metrics strong")).toHaveText([
    "4",
    "141",
    "2,84%",
    "22,23",
  ]);
  await page.screenshot({ path: "test-results/nexus-gsc-desktop.png" });
  await page.getByText("audyt seo", { exact: true }).click();
  await expect(page.locator(".metrics strong").first()).toHaveText("2");
  await page.getByRole("button", { name: /Strony 1/ }).click();
  const file = page.waitForEvent("download");
  await page.getByText("Eksport CSV").click();
  expect((await file).suggestedFilename()).toBe("gsc-page.csv");
  await page.locator("[title='Sprawdź indeksowanie']").click();
  await expect(page.getByLabel("Adres do sprawdzenia")).toHaveValue(
    "https://adamczyk.top/uslugi/seo/",
  );
  await page.getByText("Sprawdź URL", { exact: true }).click();
  await expect(
    page.getByText("URL znajduje się w Google", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Mapy witryny/ }).click();
  await expect(page.getByText("Błędy · 1")).toBeVisible();
  await page.getByText("Wyniki wyszukiwania", { exact: true }).click();
  await expect(page.locator(".metrics strong").first()).toHaveText("2");
  await page
    .getByRole("button", { name: "Porównaj z poprzednim okresem" })
    .click();
  await expect(page.getByText(/^Porównanie z okresem/)).toBeVisible();
  await expect(page.locator(".gsc-difference").first()).toBeVisible();
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.screenshot({
    path: "test-results/nexus-gsc-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
