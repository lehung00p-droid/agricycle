import Link from "next/link";
import { Leaf } from "lucide-react";
import { getSession } from "@/lib/auth";
import { CartLink } from "@/components/cart-link";
import { NotificationBell } from "@/components/notification-bell";
import { buttonVariants } from "@/components/ui/button";

const linkCls = "rounded-lg px-2.5 py-1.5 text-sm font-medium text-foreground/80 hover:bg-muted hover:text-foreground";

export async function SiteHeader() {
  const session = await getSession();
  const role = session?.profile.role;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        <Link href="/" className="mr-2 flex items-center gap-2 font-bold text-primary">
          <Leaf className="size-5" aria-hidden />
          AgriCycle
        </Link>
        <nav aria-label="Điều hướng chính" className="flex flex-1 items-center gap-1 overflow-x-auto">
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
        <div className="flex items-center gap-1">
          <CartLink />
          {session ? (
            <>
              <NotificationBell userId={session.user.id} />
              <Link href="/dashboard" className={linkCls}>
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
