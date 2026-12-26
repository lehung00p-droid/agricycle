export type Role = "buyer" | "farmer" | "admin";

/** Các tiền tố đường dẫn cần đăng nhập. */
export const PROTECTED_PREFIXES = ["/dashboard", "/checkout", "/profile", "/farmer", "/admin", "/notifications", "/organizations/new", "/rfq", "/messages"];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** Vai trò được phép vào đường dẫn. null = mọi người dùng đã đăng nhập. */
export function allowedRoles(pathname: string): Role[] | null {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return ["admin"];
  if (pathname === "/farmer" || pathname.startsWith("/farmer/")) return ["farmer", "admin"];
  return null;
}

export type AccessDecision =
  | { type: "allow" }
  | { type: "redirect"; to: string };

export interface AccessInput {
  pathname: string;
  loggedIn: boolean;
  emailConfirmed?: boolean;
  role?: string | null;
  locked?: boolean;
}

/** Quyết định thuần (dễ test) cho middleware. */
export function decideAccess(i: AccessInput): AccessDecision {
  const { pathname } = i;
  const authPage = pathname === "/login" || pathname === "/register";
  if (!i.loggedIn) {
    if (isProtectedPath(pathname)) return { type: "redirect", to: `/login?next=${encodeURIComponent(pathname)}` };
    return { type: "allow" };
  }
  if (i.locked) {
    if (pathname === "/auth/locked" || pathname.startsWith("/auth/signout")) return { type: "allow" };
    return { type: "redirect", to: "/auth/locked" };
  }
  if (i.emailConfirmed === false && isProtectedPath(pathname)) return { type: "redirect", to: "/auth/verify" };
  if (authPage) return { type: "redirect", to: "/dashboard" };
  const roles = allowedRoles(pathname);
  if (roles && !(i.role && roles.includes(i.role as Role))) return { type: "redirect", to: "/dashboard" };
  return { type: "allow" };
}

/** Chỉ cho phép chuyển hướng tới đường dẫn nội bộ. */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
