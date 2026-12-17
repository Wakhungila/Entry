import { test, expect } from "@playwright/test";

test("signs in with an email OTP", async ({ page }) => {
  const email = `e2e_${Date.now()}@example.com`;

  await page.goto("/");

  // Open the auth modal.
  await page.getByRole("button", { name: /sign in/i }).first().click();

  // Request a code.
  await page.getByLabel("Email or phone number").fill(email);
  let code = "";
  page.on("response", async (res) => {
    if (res.url().includes("/api/auth/otp/request")) {
      try {
        const json = await res.json();
        if (json.code) code = json.code;
      } catch {}
    }
  });
  await page.getByRole("button", { name: /send code/i }).click();

  // Wait for the verify step.
  await expect(page.getByLabel("6-digit code")).toBeVisible();

  // Poll for the code captured from the network response.
  await expect.poll(() => code, { timeout: 5000 }).not.toBe("");
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: /verify and continue/i }).click();

  // Modal closes and a welcome toast appears.
  await expect(page.getByText(/welcome/i)).toBeVisible({ timeout: 10000 });
});
