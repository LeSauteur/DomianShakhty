import { classifyListing } from "../src/map-geography.mjs";
import { available, expectListingIds } from "./helpers/browser-inventory.mjs";
import { expect, test } from "@playwright/test";

test("Ayuta local cards and counts agree with the map before and after filtering", async ({ page }) => {
  const local = available().filter(item => item.location === "ayutinskiy" ||
    (item.location === "shakhty" && classifyListing(item).key === "ayuta"));
  const plots = available("lands").filter(item => local.includes(item));
  await page.goto("locations/ayutinskiy.html");
  const cards = page.locator('[data-search-scope="local"]:not([hidden])');
  const count = page.locator("[data-local-count]");
  await expectListingIds(expect, cards, local);
  await expect(count).toHaveText(String(local.length));
  const nearby = await page.locator('[data-search-scope="nearby"]').evaluateAll(nodes => nodes.map(n => n.dataset.listingId));
  expect(nearby.filter(id => local.some(item => item.id === id))).toEqual([]);
  await page.locator('[data-location-type="lands"]').click();
  await expectListingIds(expect, cards, plots);
  await expect(count).toHaveText(String(plots.length));
  const form = page.locator("[data-location-search-form]");
  await form.locator('[name="priceMax"]').fill("1000000");
  await form.evaluate(node => node.requestSubmit());
  const affordable = plots.filter(item => Number.isFinite(item.price) && item.price <= 1000000);
  await expectListingIds(expect, cards, affordable);
  await expect(count).toHaveText(String(affordable.length));
  await form.locator('[type="reset"]').click();
  await expectListingIds(expect, cards, local);
  await expect(count).toHaveText(String(local.length));
});
