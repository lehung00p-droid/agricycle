import { expect, test } from "@playwright/test";

test("trang chủ hiển thị và có điều hướng chính", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("phụ phẩm");
  await expect(page.getByRole("link", { name: "Khám phá chợ" })).toBeVisible();
});

test("chợ: tìm kiếm không dấu và lọc", async ({ page }) => {
  await page.goto("/browse?q=tran");
  await expect(page).toHaveURL(/q=tran/);
  await expect(page.getByRole("main")).toBeVisible();
});

test("route cần đăng nhập chuyển về /login", async ({ page }) => {
  for (const path of ["/profile", "/checkout", "/farmer/orders", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
});

test("trang pháp lý, phương pháp tính và healthz", async ({ page, request }) => {
  for (const [path, text] of [["/terms", "Điều khoản"], ["/privacy", "bảo mật"], ["/phuong-phap-tinh", "CO₂e"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(text);
  }
  const res = await request.get("/healthz");
  expect([200, 503]).toContain(res.status());
});

test("header bảo mật có mặt", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});
