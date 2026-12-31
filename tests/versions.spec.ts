import { test, expect } from "@playwright/test";

test("Wersje językowe wpisu jako zakładki", async ({ page }) => {
  await page.goto("/#blog");
  const tab = (name: string) => page.getByRole("tab", { name });
  await page.getByPlaceholder("Szukaj treści…").fill("schema-ai-search");
  await page.locator(".recentRow").first().click();
  const title = page.getByLabel("Tytuł wpisu");
  const polish = await title.inputValue();
  await expect(tab("Polski")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Język", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: "test-results/version-tabs.png" });

  // Arrows move focus only; Enter opens the version.
  await tab("Polski").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Angielski")).toBeFocused();
  await expect(title).toHaveValue(polish);
  await page.keyboard.press("Enter");
  await expect(tab("Angielski")).toHaveAttribute("aria-selected", "true");
  await expect(tab("Angielski")).toBeFocused();
  await expect(title).not.toHaveValue(polish);

  // Unsaved changes stay when the switch is refused.
  await title.fill("Niezapisany tytuł");
  page.once("dialog", (d) => d.dismiss());
  await tab("Polski").click();
  await expect(title).toHaveValue("Niezapisany tytuł");
  page.once("dialog", (d) => d.accept());
  await tab("Polski").click();
  await expect(title).toHaveValue(polish);
});

test("Brakujące tłumaczenia powstają z zakładek jako osobne szkice", async ({
  page,
}) => {
  await page.goto("/#blog");
  const tab = (name: string) => page.getByRole("tab", { name });
  await page.getByPlaceholder("Szukaj treści…").fill("faceted-navigation");
  await page.locator(".recentRow").first().click();
  await expect(page.locator(".langMissing")).toHaveCount(2);
  await tab("Angielski").click();
  await expect(page.getByText("Nowy wpis")).toBeVisible();
  await expect(page.getByLabel("Klucz tłumaczenia")).toHaveValue("faceted-navigation");
  await page.getByLabel("Tytuł wpisu").fill("English draft");
  page.once("dialog", (d) => d.accept());
  await tab("Hiszpański").click();
  await expect(tab("Hiszpański")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Tytuł wpisu")).not.toHaveValue("English draft");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/version-tabs-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("Teksty strony przełączają język z zachowaniem sekcji", async ({
  page,
}) => {
  await page.goto("/#sections");
  const tab = (name: string) => page.getByRole("tab", { name });
  await tab("Angielski").click();
  await page.screenshot({ path: "test-results/section-list-tabs.png" });
  await page.locator(".sectionRow").first().click();
  await expect(tab("Angielski")).toHaveAttribute("aria-selected", "true");
  await page.locator(".tabList button").nth(1).click();
  const group = await page.locator(".formTitle h2").innerText();
  const field = page.locator(".sectionForm textarea").first();
  const english = await field.inputValue();
  await tab("Hiszpański").click();
  await expect(tab("Hiszpański")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".formTitle h2")).toHaveText(group);
  await expect(field).not.toHaveValue(english);
  await page.screenshot({ path: "test-results/section-tabs.png" });
});
