import { expect, test } from "@playwright/test";

const documents = ["privacy.html", "personal-data-consent.html", "cookies.html", "offer.html", "details.html"];

for (const width of [360, 1440]) {
  test(`all legal documents can be opened from the footer and read at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto("/");
    for (const document of documents) {
      const link = page.locator(`footer a[href="/${document}"]`);
      await expect(link).toBeVisible();
      const [response] = await Promise.all([page.waitForNavigation(), link.click()]);
      expect(response.status(), document).toBe(200);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator("main article.legal-content")).toBeVisible();
      const legalNav = page.getByRole("navigation", { name: "Юридические документы" });
      for (const target of documents) await expect(legalNav.locator(`a[href="/${target}"]`)).toBeVisible();
      const viewport = await page.evaluate(() => ({
        screen: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth
      }));
      expect(viewport.document, document).toBeLessThanOrEqual(viewport.screen + 1);
    }
    await page.getByRole("navigation", { name: "Юридические документы" }).getByRole("link", { name: "Политика cookie" }).click();
    await expect(page).toHaveURL(/\/cookies\.html$/u);
    expect(pageErrors).toEqual([]);
  });
}

test("the five lead form variants link to consent and privacy documents", async ({ page }) => {
  for (const [path, selector] of [
    ["/", "[data-home-request-builder]"],
    ["/sell.html", "form[data-lead-form]"],
    ["/listings/shk-a01-studio-olymp.html", "[data-viewing-form]"],
    ["/catalog.html?type=houses&district=hbk&priceMax=100000", "[data-catalog-alert]"],
    ["/previews/evening-home.html", "form[data-lead-form]"]
  ]) {
    await page.goto(path);
    const form = page.locator(selector);
    const checkbox = form.getByRole("checkbox", { name: /Я даю согласие на обработку персональных данных/u });
    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();
    await expect(checkbox).toHaveAttribute("required", "");
    for (const document of ["personal-data-consent.html", "privacy.html"]) {
      await expect(form.locator(`a[href="/${document}"]`)).toBeVisible();
    }
  }
});
