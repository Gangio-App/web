import { expect, test } from "@playwright/test";

test("login distinguishes errors, IP approval and MFA retries", async ({ page }) => {
  let response: Record<string, unknown> = {};
  let status = 403;
  await page.route("**/auth/session/login*", route => route.fulfill({ status, json: response }));
  await page.route("**/account/public/status*", route => route.fulfill({ json: { reactivatable: false } }));
  await page.goto("/login/auth");
  const submit = async () => {
    await page.fill("[name=email]", "fixture@example.invalid");
    await page.fill("[name=password]", "fixture-only");
    await page.locator("form button[type=submit]").click();
  };
  for (const [type, message] of [
    ["InvalidCredentials", "Incorrect email"],
    ["Banned", "This account is banned"],
    ["LockedOut", "Too many login"],
    ["UnverifiedAccount", "Verify your email"],
    ["IpAuthorizationRequired", "Check your email"],
  ]) {
    response = { type };
    await submit();
    await expect(page.getByText(message)).toBeVisible();
  }
  const retry = page.getByText("I approved it, log in");
  await retry.click();
  await expect(page.getByText("Approval is still pending")).toBeVisible();
  response = { result: "MFA", ticket: "fixture", allowed_methods: ["Totp", "Recovery"] };
  status = 200;
  await retry.click();
  await expect(page.getByText("Two-factor authentication")).toBeVisible();
  const code = page.locator("input[inputmode=numeric]").first();
  status = 401;
  response = { type: "InvalidCredentials" };
  await code.fill("123456");
  await expect(page.getByText("That code didn't work")).toBeVisible();
  status = 403;
  response = { type: "IpAuthorizationRequired" };
  await code.fill("123456");
  await expect(retry).toBeVisible();
});
