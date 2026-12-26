import { test, expect } from "@playwright/test";
test("Kanban, przeciąganie kart, filtry i obsługa na telefonie", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByTitle("Zadania", { exact: true }).click();
  const modal = page.getByRole("dialog");
  const add = async (
    title: string,
    lane: string,
    description: string,
    due = "",
    important = false,
  ) => {
    await page.getByTitle("Dodaj zadanie · " + lane).click();
    await modal.getByLabel("Tytuł zadania").fill(title);
    await modal.getByLabel("Opis").fill(description);
    if (due) await modal.getByLabel("Termin").fill(due);
    if (important) await modal.getByLabel("Oznacz jako ważne").check();
    await modal.getByRole("button", { name: "Dodaj zadanie" }).click();
    await expect(modal).toHaveCount(0);
  };
  await add(
    "Dodać FAQ do usług",
    "Do zrobienia",
    "Sprawdzić pytania z ostatnich rozmów.",
    "2025-01-03",
    true,
  );
  await add(
    "Przygotować karuzelę",
    "Do zrobienia",
    "Wybrać zdjęcia do wpisu o audycie SEO.",
  );
  await add("Sprawdzić linki", "W toku", "Przejrzeć wpisy blogowe.");
  await add("Przegląd treści", "Gotowe", "", "2025-02-01");
  await page.screenshot({ path: "test-results/tasks.png" });
  await page
    .locator(".todo .taskCard")
    .first()
    .dragTo(page.locator(".doing .laneAdd"));
  await expect(page.locator(".doing .taskCard")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".doing .taskCard").last()).toContainText(
    "Dodać FAQ",
  );
  await page.getByLabel("Filtr zadań").selectOption("late");
  await expect(page.locator(".taskCard")).toHaveCount(1);
  await page.getByLabel("Filtr zadań").selectOption("important");
  await expect(page.locator(".taskCard")).toHaveCount(1);
  await page.getByLabel("Filtr zadań").selectOption("all");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel("Szukaj zadań…").fill("FAQ");
  await page.getByTitle("Przenieś do „Gotowe”").click();
  await expect(page.locator(".done .taskCard")).toContainText("Dodać FAQ");
  await page.locator(".done .taskTitle").click();
  await modal.getByLabel("Tytuł zadania").fill("FAQ gotowe");
  await modal.getByRole("button", { name: "Zapisz zmiany" }).click();
  await expect(page.locator(".done .taskCard")).toContainText("FAQ gotowe");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.locator(".done .taskTitle").click();
  page.once("dialog", (d) => d.accept());
  await modal.getByRole("button", { name: "Usuń" }).click();
  await expect(page.locator(".taskCard")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".taskCard")).toHaveCount(3);
  expect(errors).toEqual([]);
});
