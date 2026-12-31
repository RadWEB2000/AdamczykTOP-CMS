import { test, expect } from "@playwright/test";

test("Użytkownicy: globalne bio, nowy autor i własne bio we wpisie", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/#users");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Użytkownicy",
  );
  await expect(page.locator(".userRow")).toHaveCount(1);
  await page.screenshot({ path: "test-results/users.png" });
  await page.locator(".userRow").click();
  await page.getByLabel("Bio · Polski").fill("Globalne bio testowe.");
  await page.getByRole("tab", { name: "Angielski" }).click();
  await expect(page.getByLabel("Funkcja · Angielski")).toHaveValue(
    "SEO consultant",
  );
  await expect(page.getByLabel("Bio · Polski")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Bio · Hiszpański")).toHaveValue(/^Combino/);
  await page.getByLabel("Bio · Hiszpański").fill("");
  await page.getByRole("tab", { name: "Polski" }).click();
  await expect(page.locator(".langMissing")).toHaveCount(1);
  await page.screenshot({ path: "test-results/user-edit.png", fullPage: true });

  // Unsaved changes are protected also when the same menu item is chosen.
  page.once("dialog", (d) => d.dismiss());
  await page.locator(".rail").getByTitle("Użytkownicy").click();
  await expect(page.getByLabel("Bio · Polski")).toHaveValue(
    "Globalne bio testowe.",
  );
  await page.getByRole("button", { name: "Zapisz profil" }).click();
  await expect(page.getByRole("status")).toContainText("Zapisano profil");

  await page.getByRole("button", { name: "Dodaj użytkownika" }).click();
  await page.getByLabel("Imię").fill("Anna");
  await page.getByLabel("Nazwisko").fill("Testowa");
  await page.getByLabel("Funkcja · Polski").fill("Redaktorka");
  await page.getByLabel("Bio · Polski").fill("Bio Anny.");
  await page.getByLabel("LinkedIn").fill("https://www.linkedin.com/in/anna/");
  await page.getByRole("button", { name: "Wybierz zdjęcie" }).click();
  await page.getByRole("dialog").locator(".gallery button").first().click();
  await expect(page.locator(".userPhoto img")).toBeVisible();
  await page.getByRole("button", { name: "Zapisz profil" }).click();
  const anna = page.locator(".userRow").filter({ hasText: "Anna Testowa" });
  await expect(anna).toContainText("Wpisy: 0");

  await page.goto("/?bio#blog");
  await page
    .getByPlaceholder("Szukaj treści…")
    .fill("schema-organization-sameas");
  await page.locator(".recentRow").first().click();
  await page
    .locator(".docGroup summary")
    .filter({ hasText: "Bio autora" })
    .click();
  const bio = page.getByLabel("Bio w tym wpisie");
  await expect(bio).toHaveAttribute("placeholder", "Globalne bio testowe.");
  await page.getByRole("button", { name: "Dostosuj globalne bio" }).click();
  await expect(bio).toHaveValue("Globalne bio testowe.");
  await page.getByRole("button", { name: "Przywróć globalne bio" }).click();
  await expect(bio).toHaveValue("");
  await page.getByLabel("Autor", { exact: true }).selectOption("anna-testowa");
  await expect(bio).toHaveAttribute("placeholder", "Bio Anny.");
  await bio.fill("Bio Anny tylko tutaj.");
  await bio.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/post-bio.png" });
  await page.locator(".documentBar .btn.primary").click();
  await expect(page.getByRole("status")).toContainText("Zapisano");

  await page.goto("/?users#users");
  await expect(anna).toContainText("Wpisy: 1");
  await anna.click();
  await expect(page.getByLabel("Bio · Polski")).toHaveValue("Bio Anny.");
  await expect(
    page.getByRole("button", { name: "Usuń użytkownika" }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator(".userForm .sectionRow").click();
  await page.locator(".docGroup summary").filter({ hasText: "własne" }).click();
  await expect(bio).toHaveValue("Bio Anny tylko tutaj.");
  await page.getByLabel("Autor", { exact: true }).selectOption({ index: 0 });
  await bio.fill("");
  await page.locator(".documentBar .btn.primary").click();
  await expect(page.getByRole("status")).toContainText("Zapisano");

  await page.goto("/?delete#users");
  await anna.click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Usuń użytkownika" }).click();
  await expect(page.locator(".userRow")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/users-mobile.png" });
  expect(errors).toEqual([]);
});
