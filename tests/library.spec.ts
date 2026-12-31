import { test, expect, type Page } from "@playwright/test";

const openPost = async (page: Page, query: string) => {
  await page.goto("/#blog");
  await page.getByPlaceholder("Szukaj treści…").fill(query);
  await page.locator(".recentRow").first().click();
};

test("Pytania FAQ: wyszukiwanie, podpowiedzi, wspólna edycja i tłumaczenie", async ({
  page,
}) => {
  await openPost(page, "site-migration");
  const items = page.locator(".faqItem");
  const count = await items.count();
  await expect(page.locator(".faqHints .pickRow").first()).toBeVisible();
  await page.locator(".documentFaq").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/faq-editor.png" });

  // A question from another post is found despite a typo and becomes shared.
  await page.getByRole("button", { name: "Wybierz z bazy" }).click();
  const picker = page.getByRole("dialog");
  await picker
    .getByPlaceholder("Szukaj pytań i odpowiedzi…")
    .fill("wizytowkii");
  const row = picker.locator(".pickRow").first();
  const question = await row.locator("summary").innerText();
  await page.screenshot({ path: "test-results/faq-picker.png" });
  await row.getByRole("button").click();
  await expect(items).toHaveCount(count + 1);
  await picker.getByRole("button", { name: "Zamknij" }).click();
  const shared = items.last();
  await expect(shared).toContainText(question);
  await expect(shared).toContainText("Z bazy");

  // A question written here goes to the base and stays on the list.
  await page.getByText("Dodaj FAQ").click();
  await page.getByLabel("Pytanie " + (count + 2)).fill("Kiedy migrować sklep?");
  await page.getByLabel("Odpowiedź " + (count + 2)).fill("Poza sezonem.");
  await page.getByRole("button", { name: "Dodaj do bazy" }).click();
  await page.getByRole("button", { name: "Zapisz w bazie" }).click();
  await expect(items.last()).toContainText("Z bazy");
  await page.getByRole("button", { name: "Zapisz w Astro" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano w projekcie");

  // One correction in the base changes the post; EN is still missing.
  await page.getByTitle("Pytania FAQ").click();
  await page.getByLabel("Źródło pytań").selectOption("base");
  await expect(page.locator(".questionRow").first()).toContainText("Z bazy");
  await page.screenshot({ path: "test-results/faq-base.png" });
  await page
    .locator(".questionOpen", { hasText: "Kiedy migrować sklep?" })
    .click();
  await expect(page.locator(".usedIn .sectionRow")).toHaveCount(1);
  await expect(page.getByRole("dialog").getByText("Usuń")).toHaveCount(0);
  await page.getByLabel("Odpowiedź · Polski").fill("Poza sezonem sprzedaży.");
  await page.getByRole("tab", { name: "Angielski" }).last().click();
  await page.getByLabel("Pytanie · Angielski").fill("When to migrate a shop?");
  await page.getByLabel("Odpowiedź · Angielski").fill("Off season.");
  await page.screenshot({ path: "test-results/faq-form.png" });
  await page.getByRole("button", { name: "Zapisz w bazie" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Hiszpański" }).click();
  await expect(page.getByText("Brak wersji ES").first()).toBeVisible();
  await openPost(page, "site-migration");
  await items.last().locator("summary").click();
  await expect(items.last()).toContainText("Poza sezonem sprzedaży.");
  await page.getByRole("button", { name: "Podgląd" }).click();
  await expect(page.locator(".preview")).toContainText("Kiedy migrować sklep?");
});

test("Opinie: nowa opinia i wybór na stronie głównej oraz stronie usługi", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTitle("Opinie", { exact: true }).click();
  await expect(page.locator(".userRow")).toHaveCount(5);
  await page.screenshot({ path: "test-results/testimonials.png" });
  await page.getByRole("button", { name: "Dodaj opinię" }).click();
  await page.getByLabel("Imię i nazwisko").fill("Anna Testowa");
  await page.getByLabel("Pełna opinia · Polski").fill("Świetny kontakt.");
  await page.screenshot({
    path: "test-results/testimonial-form.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Zapisz opinię" }).click();
  await expect(page.locator(".userRow")).toHaveCount(6);

  await page.getByTitle("Pulpit").first().click();
  await page.getByText("Edytuj stronę główną").click();
  const panel = page.locator(".pageTestimonials");
  await expect(panel).toContainText("Wszystkie opinie (6)");
  await panel.getByRole("button", { name: "Wybierz opinie" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Które opinie").selectOption("some");
  for (const name of ["Opinia anonimowa", "Damian Gałan"])
    await dialog.getByRole("checkbox", { name }).uncheck();
  await dialog
    .locator(".chooseRow", { hasText: "Anna Testowa" })
    .getByTitle("Przesuń wyżej")
    .click();
  await page.screenshot({ path: "test-results/testimonial-choice.png" });
  await dialog.getByRole("button", { name: "Zapisz wybór" }).click();
  await expect(panel.locator("li")).toHaveText([
    "Irena Politowska",
    "Paweł Bartoń",
    "Anna Testowa",
    "Aleksandra Śnieżek",
  ]);
  // The same choice was set for the other language versions.
  await page.getByRole("tab", { name: "Angielski" }).click();
  await expect(panel).toContainText("Wybrane opinie (4)");

  await page.getByText("Wróć").click();
  await page.goto("/#services");
  await page.locator(".recentRow").first().click();
  await page.getByText("Opinie na stronie").click();
  await expect(panel).toContainText("Wszystkie opinie (6)");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTitle("Panel ustawień").click();
  await panel.getByRole("button", { name: "Wybierz opinie" }).click();
  await dialog.getByLabel("Które opinie").selectOption("some");
  await page.screenshot({ path: "test-results/testimonial-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("Pytania FAQ w panelu ustawień na telefonie", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPost(page, "site-migration");
  await page.getByRole("button", { name: "Panel ustawień" }).click();
  const faq = page.locator(".documentFaq");
  await faq.scrollIntoViewIfNeeded();
  await expect(faq.getByRole("button", { name: "Dodaj FAQ" })).toBeVisible();
  await page.screenshot({ path: "test-results/faq-mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
