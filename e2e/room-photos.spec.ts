import { expect, test, type Locator, type Page } from "@playwright/test";

const MEDIA = "https://media.e2e.test";

test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.hostname !== "127.0.0.1",
    (route) => route.abort()
  );
});

function day(offset: number): string {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

async function search(page: Page, locale: string): Promise<void> {
  await page.goto(`/${locale}/book`);
  const dates = page.locator('input[type="date"]');
  await dates.nth(0).fill(day(30));
  await dates.nth(1).fill(day(34));
  await page.locator('form button[type="submit"]').click();
}

function card(page: Page, name: string): Locator {
  return page
    .locator("div.grid.overflow-hidden")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
}

test("the booking results show the photos uploaded in Media", async ({ page }) => {
  await search(page, "en");

  const cosy = card(page, "Cosy Room");
  await expect(cosy.getByRole("img")).toHaveAttribute("src", `${MEDIA}/cosy-1.jpg`);
  await cosy.getByRole("button", { name: "Photo 2" }).click();
  await expect(cosy.getByRole("img")).toHaveAttribute("src", `${MEDIA}/cosy-2.jpg`);
  await cosy.getByRole("button", { name: "Photo 3" }).click();
  await expect(cosy.getByRole("img")).toHaveAttribute("src", `${MEDIA}/cosy-3.jpg`);

  const family = card(page, "Family Room");
  await expect(family.getByRole("img")).toHaveAttribute("src", `${MEDIA}/family-1.jpg`);
  await expect(family.getByRole("button", { name: "Photo 2" })).toHaveCount(0);

  // Nothing uploaded: the stock photo stays.
  await expect(card(page, "Deluxe Room").getByRole("img")).toHaveAttribute(
    "src",
    "/images/room.jpeg"
  );
  await expect(card(page, "Entire Villa").getByRole("img")).toHaveAttribute(
    "src",
    `${MEDIA}/villa-1.jpg`
  );
});

test("the home page shows the same covers", async ({ page }) => {
  await page.goto("/en");
  const rooms = page.locator("#rooms");
  await expect(rooms.locator(`img[src="${MEDIA}/cosy-1.jpg"]`)).toHaveCount(1);
  await expect(rooms.locator(`img[src="${MEDIA}/family-1.jpg"]`)).toHaveCount(1);
  await expect(rooms.locator(`img[src="${MEDIA}/villa-1.jpg"]`)).toHaveCount(1);
});
