import { test, expect } from "@playwright/test";

const toggle = ".site-header .winter-switch";
const during = new Date("2026-12-29T12:00:00+03:00");
const geometry = () => [...document.querySelectorAll(".site-header, .site-header .brand, .header-actions, .category-nav, h1, .district-map, main > section, .site-footer")]
  .map(el => el.getBoundingClientRect().toJSON());

test("manual season remains active across time zones until disabled", async ({ browser, baseURL }) => {
  for (const timezoneId of ["Pacific/Honolulu", "Asia/Tokyo"]) {
    const page = await browser.newPage({ timezoneId, reducedMotion:"reduce" });
    await page.clock.setFixedTime(new Date("2027-02-01T00:00:00Z"));
    await page.goto(baseURL);
    await expect(page.locator(".page-hero--home .winter-trim")).toHaveCount(1);
    await expect(page.locator(".winter-snow")).toHaveCount(0);
    await page.close();
  }
});

test("winter preference, navigation, animation lifecycle and original geometry", async ({ page, baseURL }) => {
  const issues = [];
  page.on("pageerror", e => issues.push(e.message));
  page.on("console", m => { if (m.type() === "error") issues.push(m.text()); });
  page.on("request", r => { if (!r.url().startsWith(baseURL) && /^https?:/.test(r.url())) issues.push(r.url()); });
  page.on("response", r => { if (r.status() >= 400) issues.push(r.url()); });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({width:1440, height:900});
  await page.route("**/winter/season.js", route => route.fulfill({ contentType:"application/javascript", body:"" }));
  await page.goto("./");
  await page.evaluate(() => document.fonts.ready);
  const original = await page.evaluate(geometry);
  await page.unroute("**/winter/season.js");
  await page.reload();
  const button = page.locator(toggle);
  const snow = page.locator(".winter-snow");
  await expect(snow).toHaveCount(1);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(snow).toHaveCount(1);
  await expect(page.locator(".page-hero--home .winter-trim")).toHaveCount(1);
  expect(await page.evaluate(geometry)).toEqual(original);
  const canvas = await snow.elementHandle();
  await page.evaluate(() => {
    const original = window.cancelAnimationFrame;
    window.cancelledFrames = [];
    window.cancelAnimationFrame = id => { window.cancelledFrames.push(id); original(id); };
  });
  await button.press("Enter");
  await expect(snow).toHaveCount(0);
  expect(await page.evaluate(() => cancelledFrames.length)).toBeGreaterThan(0);
  expect(await canvas.evaluate(el => el.width)).toBe(0);
  expect(await page.evaluate(geometry)).toEqual(original);
  await page.reload();
  await expect(button).toHaveAccessibleName("Новогодний режим");
  await page.goto("./catalog.html");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect(snow).toHaveCount(1);
  await page.reload();
  await expect(snow).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(snow).toHaveCount(0);
  await page.emulateMedia({ media:"print" });
  await expect(button).toBeHidden();
  expect(issues).toEqual([]);
});

test("winter works without storage and leaves controls accessible", async ({ page }) => {
  await page.clock.setFixedTime(during);
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new DOMException("Blocked", "SecurityError"); }
  }));
  await page.goto("./");
  for (const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.locator(toggle).click({ trial:true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.locator(toggle).click();
  await expect(page.locator(toggle)).toHaveAttribute("aria-pressed","false");
  await page.setViewportSize({width:390,height:844});
  await page.locator("[data-menu-toggle]").click();
  await page.locator(".mobile-drawer .winter-switch").click();
  await expect(page.locator(toggle)).toHaveAttribute("aria-pressed","true");
});
