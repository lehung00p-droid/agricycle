import "server-only";
import { logger } from "@/lib/logger";
import { getSiteUrl } from "@/lib/env";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";

export interface Mail {
  to: string;
  subject: string;
  html: string;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Gửi email qua Resend; chưa có RESEND_API_KEY thì chỉ ghi log (chế độ mock). Không bao giờ ném lỗi. */
export async function sendEmail(mail: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "AgriCycle <no-reply@example.com>";
  if (!key) {
    logger.info("email.mock", { subject: mail.subject, toDomain: mail.to.split("@")[1] });
    return true;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html }),
    });
    if (!res.ok) {
      logger.warn("email.failed", { status: res.status });
      return false;
    }
    return true;
  } catch (e) {
    logger.error("email.error", e);
    return false;
  }
}

function layout(title: string, body: string, cta?: { href: string; label: string }): string {
  const url = getSiteUrl();
  return `<!doctype html><html lang="vi"><body style="font-family:Arial,sans-serif;background:#f6f7f6;padding:24px">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;padding:24px">
<h2 style="color:#2f8f4e;margin-top:0">AgriCycle</h2>
<h3>${escapeHtml(title)}</h3>
${body}
${cta ? `<p style="margin-top:24px"><a href="${escapeHtml(url + cta.href)}" style="background:#2f8f4e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(cta.label)}</a></p>` : ""}
<p style="color:#888;font-size:12px;margin-top:24px">Email tự động từ AgriCycle. Vui lòng không trả lời email này.</p>
</div></body></html>`;
}

export const templates = {
  orderPlacedBuyer(orderShortId: string, total: string) {
    return {
      subject: `Đã nhận đơn hàng #${orderShortId}`,
      html: layout(
        "Cảm ơn bạn đã đặt hàng",
        `<p>Đơn hàng <b>#${escapeHtml(orderShortId)}</b> với tổng giá trị <b>${escapeHtml(total)}</b> đã được ghi nhận. Chúng tôi sẽ báo cho bạn khi người bán xác nhận.</p>`,
        { href: "/profile/orders", label: "Xem đơn hàng" }
      ),
    };
  },
  orderPlacedFarmer(orderShortId: string) {
    return {
      subject: `Có đơn hàng mới #${orderShortId}`,
      html: layout("Bạn có đơn hàng mới", `<p>Đơn <b>#${escapeHtml(orderShortId)}</b> đang chờ bạn xác nhận.</p>`, {
        href: "/farmer/orders",
        label: "Xử lý đơn hàng",
      }),
    };
  },
  statusChanged(orderShortId: string, statusLabel: string, extra?: string) {
    return {
      subject: `Đơn #${orderShortId}: ${statusLabel}`,
      html: layout(
        `Đơn hàng ${statusLabel.toLowerCase()}`,
        `<p>Đơn <b>#${escapeHtml(orderShortId)}</b> vừa chuyển sang trạng thái <b>${escapeHtml(statusLabel)}</b>.</p>${extra ? `<p>${escapeHtml(extra)}</p>` : ""}`,
        { href: "/profile/orders", label: "Xem chi tiết" }
      ),
    };
  },
  verifyEmailNote() {
    return {
      subject: "Xác minh email AgriCycle",
      html: layout("Xác minh email", "<p>Bấm nút bên dưới để xác minh email và bắt đầu sử dụng AgriCycle.</p>", {
        href: "/auth/verify",
        label: "Xác minh",
      }),
    };
  },
};

/** Tra email của người dùng bằng service_role (chỉ phía máy chủ). Không có khóa -> null. */
export async function getUserEmail(userId: string): Promise<string | null> {
  if (!hasServiceRole()) return null;
  try {
    const { data } = await createAdminClient().auth.admin.getUserById(userId);
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}

export async function emailUser(userId: string, mail: Omit<Mail, "to">): Promise<void> {
  const to = await getUserEmail(userId);
  if (!to) {
    logger.info("email.skip_no_address");
    return;
  }
  await sendEmail({ to, ...mail });
}
