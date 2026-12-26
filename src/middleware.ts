import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { decideAccess, isProtectedPath } from "@/lib/route-access";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

const SENSITIVE = ["/login", "/register", "/forgot-password", "/auth/", "/api/"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Once a loading boundary has streamed, notFound() can no longer change HTTP status.
  const detail = /^\/browse\/([^/]+)\/?$/.exec(pathname);
  if (detail && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(detail[1])) {
    return new NextResponse("Không tìm thấy tin đăng.", {
      status:404, headers:{"Content-Type":"text/plain; charset=utf-8","X-Robots-Tag":"noindex"},
    });
  }

  // Giới hạn tần suất cho route nhạy cảm (POST/ghi) và API
  const sensitive = SENSITIVE.some((p) => pathname === p || pathname.startsWith(p));
  if (sensitive && request.method !== "GET" && request.method !== "HEAD") {
    const ip = clientIp(request.headers);
    const rl = await checkRateLimit(`mw:${ip}:${pathname}`, 30, 60_000);
    if (!rl.ok) {
      return new NextResponse("Quá nhiều yêu cầu. Vui lòng thử lại sau.", {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSec) },
      });
    }
  }

  const { supabase, user, getResponse } = await updateSession(request);

  let role: string | null = null;
  let locked = false;
  if (user && (isProtectedPath(pathname) || pathname === "/auth/verify")) {
    const { data: profile } = await supabase
      .from("users")
      .select("role, is_locked, deleted_at")
      .eq("id", user.id)
      .maybeSingle();
    role = profile?.role ?? "buyer";
    locked = Boolean(profile?.is_locked || profile?.deleted_at);
  }

  const decision = decideAccess({
    pathname,
    loggedIn: Boolean(user),
    emailConfirmed: user ? Boolean(user.email_confirmed_at) : undefined,
    role,
    locked,
  });

  if (decision.type === "redirect") {
    const url = request.nextUrl.clone();
    const [path, query] = decision.to.split("?");
    url.pathname = path;
    url.search = query ? `?${query}` : "";
    const redirect = NextResponse.redirect(url);
    // giữ cookie phiên vừa làm mới
    getResponse().cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return getResponse();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sitemap.xml|robots.txt|healthz|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
