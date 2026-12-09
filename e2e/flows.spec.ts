import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Demo@12345";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/mật khẩu/i).fill(PASSWORD);
  await page.getByRole("button", { name: /đăng nhập/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

// Email demo lấy từ supabase/seed.sql – chỉnh nếu seed đổi.
const BUYER = process.env.E2E_BUYER_EMAIL ?? "nguoimua1@demo.agricycle.test";
const FARMER = process.env.E2E_FARMER_EMAIL ?? "nongdan1@demo.agricycle.test";

test("người mua: thêm giỏ → đặt COD → thấy đơn", async ({ page }) => {
  await login(page, BUYER);
  await page.goto("/browse");
  await page.getByRole("link").filter({ hasText: /₫|đ/ }).first().click();
  await page.getByRole("button", { name: /thêm vào giỏ/i }).click();
  await page.goto("/cart");
  await page.getByRole("link", { name: /thanh toán|đặt hàng/i }).first().click();
  await page.getByRole("button", { name: /đặt hàng/i }).click();
  await expect(page).toHaveURL(/\/profile\/orders/);
});

test("nông dân: thấy đơn chờ và xác nhận", async ({ page }) => {
  await login(page, FARMER);
  await page.goto("/farmer/orders?status=pending");
  const confirm = page.getByRole("button", { name: "Xác nhận" }).first();
  if (await confirm.isVisible()) {
    await confirm.click();
    await expect(page.getByText("Đã xác nhận").first()).toBeVisible();
  }
});

test("người mua không vào được trang quản trị/nông dân", async ({ page }) => {
  await login(page, BUYER);
  await page.goto("/admin");
  await expect(page).not.toHaveURL(/\/admin/);
  await page.goto("/farmer/create");
  await expect(page).not.toHaveURL(/\/farmer\/create/);
});
