import { test, expect } from "@playwright/test";
import { preview, type PreviewServer } from "vite";
let server: PreviewServer;
test("repeat expense edits keep one active row and an accessible history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/demo/expenses");
  const dialog = page.getByRole("dialog");
  for (const amount of ["101.01", "309", "400.03", "500"]) {
    await page
      .getByRole("button", { name: "Edit Transport", exact: true })
      .click();
    await expect(dialog.getByLabel("Split method")).toHaveValue("Equal");
    await dialog.getByLabel(/How much/).fill(amount);
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Transport", { exact: true })).toHaveCount(1);
  }
  await page.reload();
  await page.getByText("Transport", { exact: true }).click();
  await expect(dialog.getByText("Transport · ₹500")).toBeVisible();
  await dialog.getByText("Edit history (4)").click();
  await dialog.getByText(/Original/).click();
  await expect(dialog.getByText("Transport · ₹400")).toBeVisible();
  await dialog.getByText("View latest version").click();
  await dialog.getByText("Edit expense", { exact: true }).click();
  await dialog.getByLabel("What was the expense?").fill("Airport taxi");
  await dialog.getByText("Save changes").click();
  await expect(page.getByText("Airport taxi", { exact: true })).toBeVisible();
  await page.goto("/demo/demo");
  await expect(page.getByText("₹3,700", { exact: true })).toBeVisible();
  await expect(page.getByText("₹925", { exact: true })).toBeVisible();
});
test.beforeAll(async () => {
  if (process.env.SITE_URL) return;
  server = await preview({
    preview: { host: "127.0.0.1", port: 42961, strictPort: true },
  });
});
test.afterAll(async () => {
  await server?.close();
});
test("expired email callbacks lead to the right recovery form without sending email", async ({
  page,
}) => {
  test.skip(Boolean(process.env.SITE_URL), "Local callback test");
  for (const [path, target] of [
    ["/", "resend"],
    ["/app", "resend"],
    ["/auth/reset", "forgot"],
  ]) {
    await page.goto(
      path +
        "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=",
    );
    await expect(page).toHaveURL(
      new RegExp("/auth/" + target + "[?]expired=1$"),
    );
    await expect(page.getByRole("alert")).toContainText(
      "expired or was already used",
    );
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
  }
});
test("limited signup keeps login accessible and confirmation resend available after a pause", async ({
  page,
}) => {
  test.skip(
    Boolean(process.env.SITE_URL),
    "Only intercept authentication in local preview",
  );
  await page.clock.install();
  let signupRequests = 0;
  let resends = 0;
  await page.route("**/auth/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204 });
    if (path.endsWith("/signup")) {
      signupRequests++;
      return route.fulfill({
        status: 429,
        json: {
          code: "over_email_send_rate_limit",
          msg: "email rate limit exceeded",
        },
      });
    }
    if (path.endsWith("/resend")) {
      resends++;
      return route.fulfill({ status: 200, json: {} });
    }
    return route.abort();
  });
  await page.goto("/auth/signup");
  test.skip(
    await page.getByText(/Account access needs/).isVisible(),
    "Requires a configured preview",
  );
  await page.getByLabel("Display name").fill("Test");
  await page.getByLabel("Email", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("testing-only");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("alert")).toContainText("temporarily limited");
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();
  await page.getByRole("link", { name: "Resend confirmation email" }).click();
  await expect(page.getByRole("button", { name: /Retry in/ })).toBeDisabled();
  await page.clock.fastForward(61000);
  await page.getByLabel("Email", { exact: true }).fill("test@example.invalid");
  await page.getByRole("button", { name: "Resend confirmation email" }).click();
  await expect(page.getByRole("status")).toContainText("confirmation link");
  expect([signupRequests, resends]).toEqual([1, 1]);
});
test("installed service worker loads the ledger offline", async ({
  page,
  context,
}) => {
  await page.goto("/demo/demo");
  await page.getByText("Settle Up", { exact: true }).waitFor();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Settle Up", { exact: true })).toBeVisible();
});
for (const mobile of [false, true]) {
  test(
    "landing and ledger " + (mobile ? "mobile" : "desktop"),
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize(
        mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
      );
      await page.goto("/");
      await page.getByText("Explore Demo").waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: "test-results/home" + mobile + ".png" });
      await page.getByText("Explore Demo").click();
      await expect(page.getByText("Settle Up", { exact: true })).toBeVisible();
      await expect(page.getByText("₹3,600", { exact: true })).toBeVisible();
      await expect(page.locator(".body")).toHaveCSS("opacity", "1");
      await page.screenshot({ path: "test-results/demo" + mobile + ".png" });
      const btn = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      if (mobile) await btn("Add").click();
      await (mobile ? page.getByRole("dialog") : page.getByRole("main"))
        .getByRole("button", { name: "Add Expense" })
        .click();
      await page.getByLabel("What was the expense?").fill("Tea");
      await page.getByLabel(/How much/).fill("100.01");
      await page.screenshot({ path: "test-results/input" + mobile + ".png" });
      await btn("Save Expense").click();
      await expect(page.getByText("₹3,700.01", { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByText("Tea", { exact: true })).toBeVisible();
      await page.getByText("Tea", { exact: true }).click();
      page.once("dialog", (d) => d.accept());
      await btn("Reverse transaction").click();
      await expect(page.getByText("₹3,600", { exact: true })).toBeVisible();
      await page.getByText("Settle Up", { exact: true }).click();
      for (let i = 0; i < 4; i++) {
        await btn("Record Payment").click();

        await page
          .getByRole("dialog")
          .getByRole("button", { name: /Record (Settlement|Fund payout)/ })
          .click();
        await page.getByText("pending", { exact: true }).first().click();
        await btn("Confirm Receipt").click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
      await expect(page.getByText("Everyone is settled up.")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(errors).toEqual([]);
    },
  );
}
test("create a practice trip and add a contribution", async ({ page }) => {
  await page.goto("/demo/new");
  await page.getByLabel("Trip name").fill("Ooty");
  await page.getByLabel("Destination").fill("Ooty");
  await page.getByText("Continue").click();
  await page.getByLabel("Member name").fill("Raj");
  await page.getByText("Continue").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create Trip" })
    .click();
  await expect(page.getByRole("heading", { name: "Ooty" })).toBeVisible();
  await page.getByText("Add Contribution").click();
  await page.getByLabel("Amount · INR").fill("500");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Record Contribution" }).click();
  await expect(page.getByText("₹500", { exact: true }).first()).toBeVisible();
});
