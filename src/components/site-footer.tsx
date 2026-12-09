import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t bg-muted/30">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} AgriCycle – sàn giao dịch phụ phẩm nông nghiệp.</p>
        <nav aria-label="Liên kết chân trang" className="flex flex-wrap gap-4">
          <Link href="/phuong-phap-tinh" className="hover:text-foreground">Phương pháp tính CO₂e</Link>
          <Link href="/terms" className="hover:text-foreground">Điều khoản</Link>
          <Link href="/privacy" className="hover:text-foreground">Chính sách bảo mật</Link>
        </nav>
      </div>
    </footer>
  );
}
