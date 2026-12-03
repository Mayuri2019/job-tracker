import { expect, test } from "@playwright/test";

test.describe("access control", () => {
  test("personal pages redirect unauthenticated visitors to /login", async ({ page }) => {
    for (const path of ["/dashboard", "/applications", "/resumes", "/calendar"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("AI endpoints reject unauthenticated requests", async ({ request }) => {
    const res = await request.post("/api/ai/prep", { data: { applicationId: "x", round: "y", mode: "manual" } });
    expect(res.status()).toBe(401);
  });
});

/**
 * Full critical flow. Requires a confirmed test account:
 *   E2E_EMAIL=... E2E_PASSWORD=... npx playwright test
 */
const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;

test.describe("critical flow (signed in)", () => {
  test.skip(!EMAIL || !PASSWORD, "Set E2E_EMAIL and E2E_PASSWORD to run the signed-in flow.");

  test("create application → add round → manual prep → track progress → delete", async ({ page }) => {
    const company = `E2E Corp ${Date.now()}`;

    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL!);
    await page.getByLabel("Password").fill(PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).last().click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Create application
    await page.goto("/applications/new");
    await page.locator('input[name="company"]').fill(company);
    await page.locator('input[name="job_title"]').fill("Senior SDET");
    await page.getByPlaceholder(/Paste the job description/).fill("Java, Selenium, Playwright, REST Assured and Jenkins");
    await page.getByRole("button", { name: "Create application" }).click();
    await expect(page.getByRole("heading", { name: company })).toBeVisible();

    // Add an interview round in two days
    await page.getByRole("button", { name: /Interview rounds/ }).click();
    await page.getByRole("button", { name: "+ Add interview round" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Interview round *").fill("Technical Round 1");
    const d = new Date(Date.now() + 2 * 86400000);
    const pad = (n: number) => String(n).padStart(2, "0");
    await dialog.getByLabel(/Date & time/).fill(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`);
    await dialog.getByLabel(/Questions asked/).fill("Explain your framework architecture");
    await dialog.getByRole("button", { name: "Add round" }).click();
    await expect(page.getByRole("heading", { name: "Technical Round 1" })).toBeVisible();

    // Manual prep plan
    await page.getByRole("button", { name: /Interview prep/ }).click();
    await page.getByRole("button", { name: "Manual plan" }).click();
    await expect(page.getByTestId("prep-topic").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Java Collections", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("0%").first()).toBeVisible();

    // Mark first topic completed → progress increases
    await page.getByTestId("prep-topic").first().getByRole("combobox").selectOption("Completed");
    await expect(page.getByText(/^(?!0%)\d+%$/).first()).toBeVisible();

    // Move to next stage
    await page.getByRole("button", { name: /Move to Resume Screening/ }).click();
    await expect(page.getByLabel("Application status")).toHaveValue("Resume Screening");

    // Appears in list + Kanban
    await page.goto("/applications");
    await page.getByLabel("Search applications").fill(company);
    await expect(page.getByRole("cell", { name: company })).toBeVisible();

    // Cleanup
    await page.getByRole("cell", { name: company }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/applications$/);
  });
});
