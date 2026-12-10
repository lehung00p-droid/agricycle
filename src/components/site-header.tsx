import Link from "next/link";
import { Leaf } from "lucide-react";
import { getSession } from "@/lib/auth";
import { CartLink } from "@/components/cart-link";
import { NotificationBell } from "@/components/notification-bell";
import { buttonVariants } from "@/components/ui/button";

const linkCls =
  "inline-flex min-h-9 items-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground";

export async function SiteHeader() {
  const session = await getSession();
  const role = session?.profile.role;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      {/* Điện thoại: hàng 1 = logo + tài khoản, hàng 2 = menu cuộn ngang. Từ md: một hàng. */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-4 py-1.5 md:h-14 md:flex-nowrap md:py-0">
        <Link href="/" className="order-1 mr-2 flex min-h-9 items-center gap-2 font-bold text-primary">
          <Leaf className="size-5" aria-hidden />
          AgriCycle
        </Link>
        <nav
          aria-label="Điều hướng chính"
          className="no-scrollbar order-3 -mx-1 flex w-full items-center gap-1 overflow-x-auto md:order-2 md:mx-0 md:w-auto md:flex-1"
        >
          <Link href="/browse" className={linkCls}>Chợ</Link>
          <Link href="/leaderboard" className={linkCls}>Xếp hạng</Link>
          {(role === "farmer" || role === "admin") && (
            <>
              <Link href="/farmer/listings" className={linkCls}>Tin của tôi</Link>
              <Link href="/farmer/orders" className={linkCls}>Đơn cần xử lý</Link>
            </>
          )}
          {role === "admin" && <Link href="/admin" className={linkCls}>Quản trị</Link>}
        </nav>
        <div className="order-2 ml-auto flex items-center gap-1 md:order-3 md:ml-0">
          <CartLink />
          {session ? (
            <>
              <NotificationBell userId={session.user.id} />
              <Link href="/dashboard" className={`${linkCls} max-w-[6.5rem] truncate`}>
                {session.profile.full_name?.split(" ").slice(-1)[0] ?? "Tài khoản"}
              </Link>
              <form action="/auth/signout" method="post">
                <button type="submit" className={linkCls}>Đăng xuất</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={linkCls}>Đăng nhập</Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>Đăng ký</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
