import Link from "next/link";
import { Leaf, Mail, MapPin, Phone } from "lucide-react";
import { PENDING, SITE } from "@/lib/site";

const linkCls = "inline-flex min-h-8 items-center transition-colors hover:text-foreground";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 text-sm text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-base font-bold text-primary">
            <Leaf className="size-5" aria-hidden />
            {SITE.name}
          </p>
          <p className="max-w-xs">
            Sàn giao dịch phụ phẩm nông nghiệp: kết nối nông dân với người cần dùng và ước tính lượng CO₂e giảm được.
          </p>
        </div>

        <nav aria-label="Liên kết chân trang" className="space-y-1">
          <p className="mb-1 font-semibold text-foreground">Liên kết</p>
          <ul className="space-y-0.5">
            <li><Link href="/browse" className={linkCls}>Chợ phụ phẩm</Link></li>
            <li><Link href="/leaderboard" className={linkCls}>Bảng xếp hạng</Link></li>
            <li><Link href="/phuong-phap-tinh" className={linkCls}>Phương pháp tính CO₂e</Link></li>
            <li><Link href="/terms" className={linkCls}>Điều khoản sử dụng</Link></li>
            <li><Link href="/privacy" className={linkCls}>Chính sách bảo mật</Link></li>
          </ul>
        </nav>

        <address className="space-y-2 not-italic sm:col-span-2 lg:col-span-1">
          <p className="mb-1 font-semibold text-foreground">Liên hệ</p>
          {SITE.operator && <p className="font-medium text-foreground/80">{SITE.operator}</p>}
          <p className="flex items-start gap-2">
            <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
            {SITE.email ? (
              <a href={`mailto:${SITE.email}`} className="break-all hover:text-foreground">{SITE.email}</a>
            ) : (
              <span>{PENDING}</span>
            )}
          </p>
          <p className="flex items-start gap-2">
            <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
            {SITE.phone ? (
              <a href={`tel:${SITE.phone.replace(/\s/g, "")}`} className="hover:text-foreground">{SITE.phone}</a>
            ) : (
              <span>{PENDING}</span>
            )}
          </p>
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{SITE.address || PENDING}</span>
          </p>
        </address>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted-foreground">
          © {new Date().getFullYear()} {SITE.name}. Số liệu CO₂e chỉ là ước tính tham khảo.
        </p>
      </div>
    </footer>
  );
}
