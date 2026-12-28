import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

test("Profil, kontakty i wybór konta Google", async ({ page }) => {
  const origin = "https://vault.adamczyk.top";
  const data = {
    profile: {
      firstName: "Anna",
      lastName: "Kowalska",
      photo: "",
      emails: ["anna@example.org"],
      phones: [],
      socials: [],
      bio: "",
      revision: 0,
    },
    email: "anna@example.org",
    accounts: [
      {
        id: "A",
        email: "biuro@example.org",
        services: ["gsc", "ga"],
        persistent: true,
      },
    ],
    clientId: "example",
    scopes: { gsc: "GSC", ga: "GA" },
  };
  const files: Record<string, string> = {
    "/auth/apps.js":"public/apps.js",
    "/auth/account": "server/account.html",
    "/auth/account/ui.css": "server/account.css",
    "/auth/account/ui.js": "server/account.js",
  };
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    if (url.origin !== origin)
      return route.fulfill({
        contentType: "text/javascript",
        body: "window.google={accounts:{oauth2:{initCodeClient(o){return {requestCode(){o.callback({error:'access_denied'})}}}}}}",
      });
    if (files[path]) return route.fulfill({ path: resolve(files[path]) });
    if (path.endsWith("/data")) return route.fulfill({ json: data });
    if (path.endsWith("/team"))
      return route.fulfill({
        json: {
          accessRole: "superadmin",
          positions: {
            "Adamczyk.TOP": "ceo",
            "3mindset": "seo",
            "Baltic Digital": "seo",
          },
          groups: [
            {
              company: "3mindset",
              emails: ["biuro@example.org", "firma@example.org"],
            },
            {
              company: "Baltic Digital",
              emails: ["seo@example.org", "firma2@example.org"],
            },
          ],
        },
      });
    if (path.endsWith("/save")) {
      data.profile = {
        ...data.profile,
        ...route.request().postDataJSON(),
        revision: 1,
      };
      return route.fulfill({ json: data.profile });
    }
    if (path.endsWith("/list"))
      return route.fulfill({ json: [{ id: "123", name: "Portal testowy" }] });
    if (path.endsWith("/remove")) return route.fulfill({ json: [] });
    return route.fulfill({ path: resolve("public", path.slice(6)) });
  });
  await page.goto(origin + "/auth/account");
  await page.getByRole("button",{name:"Aplikacje Adamczyk.TOP"}).click();
  await expect(page.locator("#suite-panel section a")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(page.locator("#suite-panel")).toHaveCount(0);
  await page.getByRole("button",{name:"Aplikacje Adamczyk.TOP"}).click();
  await page.getByRole("button",{name:"Aplikacje Adamczyk.TOP"}).click();
  await expect(page.locator("#suite-panel")).toHaveCount(0);
  await page.getByLabel("Imię").fill("Alicja");
  await page.getByRole("button", { name: "Dodaj · Adresy e-mail" }).click();
  await page.locator("[name=emails]").last().fill("drugie@example.com");
  await page.locator("[name=phones]").fill("+48 123 000 123");
  await page.locator("[name=socials]").fill("https://example.org/profil");
  await page
    .locator("#upload")
    .setInputFiles(resolve("../crm/public/radek.webp"));
  await expect(page.locator("#photo img")).toBeVisible();
  await page.getByText("Zapisz profil").click();
  await expect(page.locator("#displayName")).toContainText("Alicja");
  expect(data.profile.emails).toHaveLength(2);
  await page.screenshot({ path: "test-results/profile.png", fullPage: true });
  await page.locator("#googleTab").click();
  await page.locator("#connect").click();
  await expect(page.locator("#notice")).toContainText("403");
  await expect(page.locator("#notice a")).toHaveAttribute("href",/project=adamczyktop/);
  await page.getByText("Usługi GA4").click();
  await expect(page.getByText(/Portal testowy/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({
    path: "test-results/google-mobile.png",
    fullPage: true,
  });
  data.accounts.push({
    ...data.accounts[0],
    id: "B",
    email: "drugie@example.org",
  });
  await page.reload();
  await page.locator("#teamTab").click();
  await expect(page.locator("#directory .badge")).toHaveCount(3);
  await expect(page.locator("#directory").getByText("Kopiuj")).toHaveCount(4);
  await page.locator("#loadAll").click();
  await expect(page.locator("#properties .entry")).toHaveCount(2);
  await expect(page.locator("#properties .entry").first()).toContainText(
    "drugie@example.org",
  );
  await expect(page.locator("#properties .entry").first()).toContainText(
    "biuro@example.org",
  );
  await page.locator("#search").fill("GA4");
  await expect(page.locator("#properties .entry")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({
    path: "test-results/team-mobile.png",
    fullPage: true,
  });
  await page.locator("#googleTab").click();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Odłącz", exact: true })
    .first()
    .click();
  await expect(page.getByText(/Nie masz jeszcze/)).toBeVisible();
});
