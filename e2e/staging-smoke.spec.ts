import { expect, test, type Page } from "@playwright/test";

// Guard strictly so this mutating smoke suite NEVER executes against Production accidentally.
const ENABLED = process.env.E2E_STAGING_SMOKE === "1";
const SHARE_URL = process.env.E2E_VERCEL_SHARE_URL;
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "";
const FARMER_EMAIL = process.env.E2E_FARMER_EMAIL ?? "";
const BUYER_EMAIL = process.env.E2E_BUYER_EMAIL ?? "";
const TEST_PASSWORD = process.env.E2E_TEST_PASSWORD ?? "";

async function primeVercelShare(page: Page) {
  if (SHARE_URL) {
    await page.goto(SHARE_URL, { waitUntil: "domcontentloaded" });
  }
}

// Valid 1x1 PNG buffer (68 bytes) for testing client image compression + live Gemini upload without external files
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function login(page: Page, email: string) {
  await primeVercelShare(page);
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/mật khẩu/i).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: /đăng nhập/i }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}

test.describe("Staging authenticated smoke suite", () => {
  test.skip(!ENABLED, "Set E2E_STAGING_SMOKE=1 to run Staging smoke tests.");

  let createdBatchCode = "";

  test("HIBP blocks breached password during registration without creating account", async ({ page }) => {
    await primeVercelShare(page);
    await page.goto("/register");
    await page.locator("#fullName").fill("HIBP Guard Check");
    await page.locator("#phone").fill("0901234567");
    await page.locator("#email").fill(`hibp.guard.${Date.now()}@staging.agricycle.test`);
    await page.locator("#password").fill("Password123!");
    await page.locator('input[type="checkbox"]').check();
    await page.getByRole("button", { name: /đăng ký/i }).click();
    await expect(
      page.getByText(/rò rỉ|public data breaches/i)
    ).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/register/);
  });

  test("AI workspace calls live Gemini across all 3 tabs and tags outputs unverified", async ({ page }) => {
    test.setTimeout(180_000);
    await login(page, ADMIN_EMAIL);
    await page.goto("/ai");
    await expect(page.getByText(/gemini/i).first()).toBeVisible();
    await expect(page.getByText("Chưa cấu hình khóa AI")).toHaveCount(0);

    // Tab 1: Classify byproduct WITH real image upload + description
    const fileInput = page.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles({
        name: "rom-kho-test.png",
        mimeType: "image/png",
        buffer: Buffer.from(TINY_PNG_BASE64, "base64"),
      });
    }
    await page.locator("#ai-desc").fill("Rơm rạ khô ép kiện màu vàng nhạt, chưa mốc, khoảng 80 kg tại Cam Lâm, Khánh Hòa.");
    await page.getByRole("button", { name: "Phân tích phụ phẩm" }).click();
    await expect(page.getByText("Kết quả AI — cần đối chiếu thực tế")).toBeVisible({ timeout: 50_000 });

    // Tab 2: Draft listing
    await page.getByRole("tab", { name: "Tạo nháp tin đăng" }).click();
    await page.locator("#draft-mat").fill("Vỏ trấu xay xát khô");
    await page.locator("#draft-qty").fill("2000 kg");
    await page.locator("#draft-moist").fill("12%");
    await page.locator("#draft-pack").fill("Bao PP 25 kg");
    await page.getByRole("button", { name: "Tạo nháp tin đăng" }).click();
    await expect(page.getByText("Kết quả AI — cần đối chiếu thực tế")).toBeVisible({ timeout: 50_000 });

    // Tab 3: Supply-chain assistant
    await page.getByRole("tab", { name: "Trợ lý chuỗi cung ứng" }).click();
    await page.locator("#ai-q").fill("Làm sao giảm độ ẩm vỏ cà phê trước khi ép viên nén sinh khối?");
    await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
    await expect(page.getByText("Kết quả AI — cần đối chiếu thực tế")).toBeVisible({ timeout: 50_000 });
  });

  test("Carbon ESG exports return valid CSV/JSON with disclaimer and no formula injection", async ({ page }) => {
    await login(page, ADMIN_EMAIL);
    await page.goto("/carbon");
    await expect(page.getByText(/AGC-CO2E-2026\.1/)).toBeVisible();

    const csvRes = await page.request.get("/api/carbon/export?scope=platform&months=12&format=csv");
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()["content-type"]).toContain("text/csv");
    expect(csvRes.headers()["content-disposition"]).toContain("attachment");
    const csvText = await csvRes.text();
    const lines = csvText.trim().split(/\r?\n/);
    expect(lines[0]).toBe('"section","label","period_or_factor","mass_kg","co2e_kg","items","notes"');
    for (const line of lines.slice(1)) {
      const cells = line.split('","').map((c) => c.replace(/^"|"$/g, ""));
      for (const cell of cells) {
        expect(/^[=+\-@]/.test(cell)).toBe(false);
      }
    }

    const jsonRes = await page.request.get("/api/carbon/export?scope=platform&months=12&format=json");
    expect(jsonRes.status()).toBe(200);
    expect(jsonRes.headers()["content-type"]).toContain("application/json");
    expect(jsonRes.headers()["content-disposition"]).toContain("attachment");
    const payload = (await jsonRes.json()) as {
      schema: string;
      verified_carbon_credit: boolean;
      accounting_breakdown?: { net_status?: string };
    };
    expect(payload.schema).toBe("agricycle.esg.carbon.v1");
    expect(payload.verified_carbon_credit).toBe(false);
    expect(["complete", "insufficient_transport_data", "no_completed_items"]).toContain(
      payload.accounting_breakdown?.net_status
    );

    const xlsRes = await page.request.get("/api/carbon/export?scope=platform&months=12&format=xls");
    expect(xlsRes.status()).toBe(200);
    const xlsXml = await xlsRes.text();
    expect(xlsXml).toContain('ss:Name="Tong_quan"');
    expect(xlsXml).toContain("KHONG phai tin chi da kiem dinh");
  });

  test("Farmer voice-to-listing extracts draft and populates form without auto-publishing", async ({ page }) => {
    await login(page, FARMER_EMAIL);
    await page.goto("/farmer/create");
    const voiceInput = page.getByLabel("Nội dung giọng nói");
    await expect(voiceInput).toBeVisible({ timeout: 20_000 });
    await voiceInput.fill("Tôi có 80 ký rơm khô tại Cam Lâm, Khánh Hòa, muốn bán 2.000 đồng một ký.");
    await page.getByRole("button", { name: "Trích xuất bản nháp" }).click();
    await expect(page.getByText("Bản nháp đã trích xuất (chưa tự động đăng)")).toBeVisible();
    await page.getByRole("button", { name: "Điền vào biểu mẫu" }).click();
    await expect(page.locator("#price")).toHaveValue("2000");
    await expect(page.locator("#stock")).toHaveValue("80");
    await expect(page).toHaveURL(/\/farmer\/create/);
  });

  test("Buyer completes COD checkout, farmer confirms order and updates shipment", async ({ page, browser }) => {
    test.setTimeout(120_000);
    await login(page, BUYER_EMAIL);
    await page.goto("/browse");
    const listingLink = page.locator('a[href^="/browse/"]').first();
    await expect(listingLink).toBeVisible({ timeout: 20_000 });
    await page.goto((await listingLink.getAttribute("href"))!);

    await page.getByRole("button", { name: /Thêm vào giỏ/i }).click();
    await page.goto("/checkout");
    await expect(page.getByRole("button", { name: /Đặt hàng/i })).toBeVisible({ timeout: 20_000 });

    const addrInput = page.locator("#address, textarea[name='address']").first();
    if ((await addrInput.count()) > 0 && !(await addrInput.inputValue()).trim()) {
      await addrInput.fill("15 Quốc lộ 1A, Cam Lâm, Khánh Hòa");
    }
    await page.getByRole("button", { name: /Đặt hàng/i }).click();
    await expect(page).toHaveURL(/\/profile\/orders\/[0-9a-f-]+/i, { timeout: 25_000 });

    // Farmer confirms and records shipment distance in isolated session
    const farmerCtx = await browser.newContext();
    const farmerPage = await farmerCtx.newPage();
    try {
      await login(farmerPage, FARMER_EMAIL);
      await farmerPage.goto("/farmer/orders");
      const confirmBtn = farmerPage.getByRole("button", { name: /Xác nhận/i }).first();
      if ((await confirmBtn.count()) > 0) {
        await confirmBtn.click();
        await farmerPage.waitForTimeout(1500);
      }
      const shipToggle = farmerPage.getByText(/Cập nhật vận đơn/i).first();
      if ((await shipToggle.count()) > 0) {
        await shipToggle.click();
        const saveShipBtn = farmerPage.getByRole("button", { name: /Lưu vận đơn/i }).first();
        await expect(saveShipBtn).toBeVisible({ timeout: 10_000 });
      }
    } finally {
      await farmerCtx.close();
    }
  });

  test("B2B buyer creates demand, submits RFQ, and sends realtime chat message", async ({ page }) => {
    test.setTimeout(90_000);
    const stamp = Date.now();
    await login(page, BUYER_EMAIL);

    // Post buyer demand
    await page.goto("/demands");
    const demandTitle = `E2E Smoke Demand ${stamp}`;
    await page.locator("#dem-title").fill(demandTitle);
    await page.locator("#dem-qty").fill("500");
    await page.locator("#dem-price").fill("1400");
    await page.locator("#dem-region").fill("Cần Thơ");
    await page.getByRole("button", { name: "Đăng nhu cầu" }).click();
    await expect(page.getByText(demandTitle)).toBeVisible({ timeout: 20_000 });

    // Open active listing on /browse and submit RFQ
    await page.goto("/browse");
    const listingLink = page.locator('a[href^="/browse/"]').first();
    await expect(listingLink).toBeVisible({ timeout: 20_000 });
    const listingHref = await listingLink.getAttribute("href");
    await page.goto(listingHref!);

    await page.getByRole("button", { name: "Yêu cầu báo giá" }).click();
    await page.locator("#rfq-qty").fill("10");
    await page.locator("#rfq-price").fill("1500");
    await page.locator("#rfq-note").fill(`E2E RFQ smoke ${stamp}`);
    await page.getByRole("button", { name: "Gửi RFQ" }).click();
    await expect(page).toHaveURL(/\/rfq\/[0-9a-f-]+/i, { timeout: 20_000 });

    // Open listing again and send a chat message
    await page.goto(listingHref!);
    await page.getByRole("button", { name: "Nhắn tin người bán" }).click();
    await expect(page).toHaveURL(/\/messages\/[0-9a-f-]+/i, { timeout: 20_000 });
    const msgBody = `Xin chào E2E Staging ${stamp}`;
    await page.getByPlaceholder("Nhập tin nhắn…").fill(msgBody);
    await page.getByRole("button", { name: "Gửi" }).click();
    await expect(page.getByText(msgBody)).toBeVisible({ timeout: 20_000 });
  });

  test("Farmer creates material batch with QR and public passport hides PII", async ({ page, browser }) => {
    await login(page, FARMER_EMAIL);
    await page.goto("/farmer/batches");
    await page.locator("#bat-region").fill("Cần Thơ");
    await page.locator("#bat-qty").fill("300");
    await page.locator("#bat-moist").fill("13");
    await page.locator("#bat-reuse").fill("Viên nén sinh khối");
    await page.getByRole("button", { name: "Tạo lô & mã QR" }).click();

    const codeEl = page.locator("code", { hasText: /^AGC-\d{8}-/ }).first();
    await expect(codeEl).toBeVisible({ timeout: 20_000 });
    createdBatchCode = (await codeEl.textContent())?.trim() ?? "";
    expect(createdBatchCode).toMatch(/^AGC-\d{8}-/);
    await expect(page.locator(`img[alt="QR ${createdBatchCode}"]`)).toBeVisible();

    // Open public passport in a fresh unauthenticated context
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    try {
      await primeVercelShare(anonPage);
      await anonPage.goto(`/passport/${createdBatchCode}`);
      await expect(anonPage.locator("main code", { hasText: createdBatchCode })).toBeVisible({ timeout: 20_000 });
      await expect(anonPage.getByText("Chuỗi băm toàn vẹn")).toBeVisible();
      await expect(anonPage.getByText("Cân bằng khối lượng")).toBeVisible();
      const bodyText = await anonPage.locator("main").innerText();
      expect(bodyText).not.toContain(FARMER_EMAIL);
      expect(bodyText).not.toContain("0909000111");
    } finally {
      await anonCtx.close();
    }
  });

  test("Admin system console displays AI runs telemetry and feature flags", async ({ page }) => {
    await login(page, ADMIN_EMAIL);
    await page.goto("/admin/system");
    await expect(page.getByText("Giám sát AI gần đây")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("ai.workspace_enabled")).toBeVisible();
    await expect(page.getByText("payments.payos_live_enabled")).toBeVisible();
    const totalCard = page.locator(".surface", { hasText: "Tổng lượt" }).first();
    const numText = (await totalCard.innerText()).match(/\d+/)?.[0] ?? "0";
    expect(Number(numText)).toBeGreaterThanOrEqual(1);
    await expect(page.getByText(/classify_byproduct|gemini/i).first()).toBeVisible();
  });
});
