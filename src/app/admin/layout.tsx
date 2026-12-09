import Link from "next/link";
import { requireSession } from "@/lib/auth";

export const metadata = { title: { default: "Quản trị", template: "%s · Quản trị" }, robots: { index: false, follow: false } };

const LINKS = [
  ["/admin", "Tổng quan"],
  ["/admin/users", "Người dùng"],
  ["/admin/listings", "Tin đăng"],
  ["/admin/reports", "Báo cáo"],
  ["/admin/categories", "Danh mục & hệ số CO₂e"],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireSession(["admin"], "/admin");
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <nav className="flex flex-wrap gap-2 border-b pb-3" aria-label="Quản trị">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="rounded-full border px-3 py-1 text-sm hover:bg-muted">{label}</Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
