import { readFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { generateKeyPair, importJWK, SignJWT } from "jose";

const SEEDED_EMAILS = [
  "alice@example.com",
  "somchai@example.com",
  "uma@example.com",
  "bella@example.com",
  "rita@example.com",
];

const VIEWS = [
  "/content/bookings",
  "/content/bookings?source=direct",
  "/content/bookings?when=past",
  "/content/bookings?view=unfinished",
];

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
        for (const url of VIEWS) {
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

  const names = (page: Page): Locator => page.getByRole("article").getByRole("heading");
  const card = (page: Page, name: string | RegExp): Locator => page.getByRole("article", { name });

  test("is reachable from the content dashboard", async ({ page }) => {
    await page.goto("/content");
    await page
      .getByRole("main")
      .getByRole("link", { name: /Bookings/ })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
  });

  test("lists upcoming stays from every channel, soonest first", async ({ page }) => {
    await page.goto("/content/bookings");
    await expect(names(page)).toHaveText([
      "Alice Martin",
      "Somchai Jaidee",
      "Bella Airbnb",
      "Carl Cancelled",
      /^Maximiliane/,
      "Dora Direct",
    ]);

    const alice = card(page, "Alice Martin");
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
    const somchai = card(page, "Somchai Jaidee");
    await expect(somchai.getByRole("link", { name: "WhatsApp" })).toHaveCount(0);
    await expect(somchai).toContainText("Deposit not captured");

    const bella = card(page, "Bella Airbnb");
    await expect(bella).toContainText("Airbnb");
    await expect(bella).toContainText("7,000 THB");
    await expect(card(page, "Carl Cancelled")).toContainText("Cancelled");
    await expect(card(page, /Maximiliane/)).toContainText("check Smoobu");
  });

  test("switches between all and direct bookings", async ({ page }) => {
    await page.goto("/content/bookings");
    const source = page.getByRole("navigation", { name: "Booking source" });
    await source.getByRole("link", { name: "Direct only" }).click();
    await expect(names(page)).toHaveText([
      "Alice Martin",
      "Somchai Jaidee",
      /^Maximiliane/,
      "Dora Direct",
    ]);
    await source.getByRole("link", { name: "All" }).click();
    await expect(names(page)).toHaveCount(6);
  });

  test("shows past stays, latest first, and keeps the switch", async ({ page }) => {
    await page.goto("/content/bookings");
    await page.getByRole("link", { name: "Past" }).click();
    await expect(names(page)).toHaveText(["Rita Refund", "Paul Past"]);
    await expect(card(page, "Rita Refund")).toContainText("Refunded");
    await page.getByRole("link", { name: "Direct only" }).click();
    await expect(names(page)).toHaveText(["Rita Refund"]);
    await expect(page).toHaveURL(/when=past/);
  });

  test("still lists website bookings when Smoobu is down", async ({ page }) => {
    await page.context().setExtraHTTPHeaders({
      "cf-access-jwt-assertion": await accessToken(await testKey()),
      "x-e2e-smoobu": "down",
    });
    await page.goto("/content/bookings");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("could not be reached");
    await expect(names(page)).toHaveText(["Alice Martin", "Somchai Jaidee", /^Maximiliane/]);
  });

  test("says why when Smoobu withholds guest details", async ({ page }) => {
    await page.context().setExtraHTTPHeaders({
      "cf-access-jwt-assertion": await accessToken(await testKey()),
      "x-e2e-smoobu": "withheld",
    });
    await page.goto("/content/bookings");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Guest Data (PII)");
    // Website bookings still have their contacts from the website database.
    await expect(card(page, "Alice Martin")).toContainText("alice@example.com");
    await expect(card(page, "Guest name not shared").first()).toBeVisible();
  });

  test("keeps unfinished attempts apart", async ({ page }) => {
    await page.goto("/content/bookings");
    await page.getByRole("link", { name: "Unfinished" }).click();
    await expect(page.getByRole("article")).toHaveCount(2);
    const uma = card(page, "Uma Unfinished");
    await expect(uma).toContainText("Not completed");
    // The amount written before capture must not read as money received.
    await expect(uma).not.toContainText("1,300 THB");
    await expect(card(page, "Felix Failed")).toContainText("Failed");
  });

  for (const url of VIEWS) {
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
