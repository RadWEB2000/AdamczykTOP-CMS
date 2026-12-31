import { test, expect } from "@playwright/test";
import { once } from "node:events";
import { createSSO } from "../server/sso.mjs";

test("Google SSO w przeglądarce: właściciel loguje się, inne konto dostaje odmowę", async ({
  page,
}) => {
  const owner = "owner@gmail.com";
  const clientId = "1234-test.apps.googleusercontent.com";
  const invite = "t".repeat(43);
  let email = "other@gmail.com";
  const sso = createSSO({
    activateStaff: async (person: {email: string}, code: string) =>
      code === invite && person.email === "other@gmail.com" ? {staff:true, revision:"1"} : null,
    clientId,
    owner,
    client: {
      async verifyIdToken({ idToken }: { idToken: string }) {
        return {
          getPayload: () => ({
            sub: "1",
            email,
            email_verified: true,
            aud: clientId,
            exp: Date.now() / 1000 + 60,
            nonce: idToken,
          }),
        };
      },
    },
  });
  sso.listen(0, "127.0.0.1");
  await once(sso, "listening");
  const url = "https://vault.adamczyk.top";
  const local = "http://127.0.0.1:" + sso.address().port;
  try {
    await page.route("https://accounts.google.com/gsi/client**", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.google={accounts:{id:{
        initialize(opts){this.opts=opts},
        renderButton(box){const b=document.createElement('button');b.innerText='Google test';
        b.onclick=()=>this.opts.callback({credential:this.opts.nonce});box.append(b)}
      }}};`,
      }),
    );
    await page.route(url + "/**", async (route) => {
      const req = route.request();
      const {pathname, search} = new URL(req.url());
      const path = pathname + search;
      const response = await page.request.fetch(local + path, {
        method: req.method(),
        headers: { ...(await req.allHeaders()), host: "vault.adamczyk.top" },
        data: req.postDataBuffer() || undefined,
        maxRedirects: 0,
      });
      // Playwright does not intercept the follow-up navigation of a browser redirect.
      // Keep the entire test local, including the final redirect to the protected app.
      if (response.status() === 303 && response.headers().location === "https://nexus.adamczyk.top/")
        return route.fulfill({
          contentType: "text/plain; charset=utf-8",
          body: "Powrót do panelu",
        });
      return route.fulfill({ response });
    });
    await page.goto(url + "/auth/login");
    await expect(page.getByRole("heading")).toHaveText("Vault");
    await page.getByText("Google test").click();
    await expect(page.getByRole("status")).toContainText("nie ma dostępu");
    email = owner;
    await page.getByText("Spróbuj ponownie").click();
    await page.getByText("Google test").click();
    await expect(page.getByText("Powrót do panelu")).toBeVisible();
    const cookies = await page.context().cookies(url);
    expect(cookies.find((c) => c.name === "__Host-at-session")).toMatchObject({
      httpOnly: true,
      secure: true,
    });
    await page.route("https://forge.adamczyk.top/**", route => route.fulfill({
      contentType:"text/plain", body:"Forge"
    }));
    email = "other@gmail.com";
    await page.goto(url + "/auth/login?join=staff#" + invite);
    await expect(page.getByRole("heading")).toHaveText("Połącz konto pracownika z Forge");
    await expect(page).toHaveURL(url + "/auth/login?join=staff");
    await page.getByText("Google test").click();
    await expect(page).toHaveURL("https://forge.adamczyk.top/auth/linked");
  } finally {
    sso.close();
  }
});
