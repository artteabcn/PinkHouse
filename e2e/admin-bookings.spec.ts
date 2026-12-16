import { readFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { generateKeyPair, importJWK, SignJWT } from "jose";

const SEEDED_EMAILS = ["alice@example.com", "somchai@example.com", "uma@example.com"];

type SigningKey = Parameters<SignJWT["sign"]>[0];

async function testKey(): Promise<SigningKey> {
  const file = path.join(process.cwd(), "e2e", ".state", "auth.json");
  return (await importJWK(JSON.parse(readFileSync(file, "utf8")), "RS256")) as SigningKey;
}

async function accessToken(key: SigningKey, audience = "e2e-aud"): Promise<string> {
  return new SignJWT({ email: "owner@example.com" })
    .setProtectedHeader({ alg: "RS256", kid: "e2e" })
    .setIssuer("https://e2e-team.cloudflareaccess.com")
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(key);
}

async function signIn(page: Page): Promise<void> {
  await page.context().setExtraHTTPHeaders({
    "cf-access-jwt-assertion": await accessToken(await testKey()),
  });
}

// No external services: fonts and the like are cut off.
test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.hostname !== "127.0.0.1",
    (route) => route.abort()
  );
});

test.describe("access control", () => {
  type Headers = () => Promise<Record<string, string>>;
  const attempts: [string, Headers][] = [
    ["no token", async (): ReturnType<Headers> => ({})],
    ["a garbage token", async (): ReturnType<Headers> => ({ "cf-access-jwt-assertion": "x.y" })],
    [
      "a token signed by someone else",
      async (): ReturnType<Headers> => {
        const { privateKey } = await generateKeyPair("RS256");
        return { "cf-access-jwt-assertion": await accessToken(privateKey) };
      },
    ],
    [
      "a token for another application",
      async (): ReturnType<Headers> => ({
        "cf-access-jwt-assertion": await accessToken(await testKey(), "other-app"),
      }),
    ],
  ];

  for (const [label, headers] of attempts) {
    test(`guest details are not sent with ${label}`, async ({ request }) => {
      for (const extra of [{}, { RSC: "1" }] as Record<string, string>[]) {
        for (const url of ["/content/bookings", "/content/bookings?view=unfinished"]) {
          const response = await request.get(url, {
            headers: { ...(await headers()), ...extra },
          });
          const body = await response.text();
          for (const email of SEEDED_EMAILS) expect(body).not.toContain(email);
        }
      }
    });
  }

  test("a visitor is sent away from the bookings page", async ({ page }) => {
    await page.goto("/content/bookings");
    await expect(page).not.toHaveURL(/\/content/);
  });

  test("the admin API refuses a visitor", async ({ request }) => {
    expect((await request.get("/api/admin/paid-services")).status()).toBe(401);
  });
});

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => signIn(page));

  test("is reachable from the content dashboard", async ({ page }) => {
    await page.goto("/content");
    await page
      .getByRole("main")
      .getByRole("link", { name: /Bookings/ })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
  });

  test("lists bookings newest first with contact links", async ({ page }) => {
    await page.goto("/content/bookings");
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(4);
    await expect(cards.getByRole("heading")).toContainText([
      "Alice Martin",
      "Somchai Jaidee",
      "Maximiliane",
      "Rita Refund",
    ]);

    const alice = page.getByRole("article", { name: "Alice Martin" });
    await expect(alice.getByRole("link", { name: "alice@example.com" })).toHaveAttribute(
      "href",
      "mailto:alice@example.com"
    );
    await expect(alice.getByRole("link", { name: "+33 6 12 34 56 78" })).toHaveAttribute(
      "href",
      "tel:+33612345678"
    );
    await expect(alice.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      "https://wa.me/33612345678"
    );
    await expect(alice).toContainText("Deposit paid");
    await expect(alice).toContainText("2,600 THB");
    await expect(alice).toContainText("900001");
    await expect(alice).toContainText("Arriving late");

    // A local number has no country code, so no WhatsApp link.
    const somchai = page.getByRole("article", { name: "Somchai Jaidee" });
    await expect(somchai.getByRole("link", { name: "WhatsApp" })).toHaveCount(0);
    await expect(somchai).toContainText("Deposit not captured");

    await expect(page.getByRole("article", { name: /Maximiliane/ })).toContainText("check Smoobu");
    await expect(page.getByRole("article", { name: "Rita Refund" })).toContainText("Refunded");
  });

  test("keeps unfinished attempts apart", async ({ page }) => {
    await page.goto("/content/bookings");
    await page.getByRole("link", { name: "Unfinished" }).click();
    await expect(page.getByRole("article")).toHaveCount(2);
    const uma = page.getByRole("article", { name: "Uma Unfinished" });
    await expect(uma).toContainText("Not completed");
    // The amount written before capture must not read as money received.
    await expect(uma).not.toContainText("1,300 THB");
    await expect(page.getByRole("article", { name: "Felix Failed" })).toContainText("Failed");
  });

  for (const url of ["/content/bookings", "/content/bookings?view=unfinished"]) {
    test(`fits the screen and passes axe: ${url}`, async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole("article").first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
