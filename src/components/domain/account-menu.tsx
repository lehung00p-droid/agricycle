"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import type { Message } from "@/lib/i18n";

type MenuLink = [string, Message];

function buildAccountSections(role: string): MenuLink[][] {
  if (role === "admin") {
    return [
      [
        ["/admin", "Quản trị"],
        ["/admin/reconciliation", "Đối soát"],
        ["/admin/organizations", "Quản lý tổ chức"],
        ["/admin/system", "Hệ thống & Cờ tính năng"],
      ],
      [
        ["/dashboard", "Tổng quan"],
        ["/farmer/listings", "Tin đang bán"],
        ["/farmer/orders", "Đơn cần giao"],
        ["/farmer/batches", "Lô hàng & Mã QR"],
        ["/rfq", "Yêu cầu báo giá (RFQ)"],
        ["/organizations", "Tổ chức & Hợp tác xã"],
        ["/profile", "Hồ sơ"],
      ],
    ];
  }
  if (role === "farmer") {
    return [
      [
        ["/dashboard", "Tổng quan"],
        ["/farmer/listings", "Tin đang bán"],
        ["/farmer/orders", "Đơn cần giao"],
        ["/farmer/batches", "Lô hàng & Mã QR"],
        ["/rfq", "Yêu cầu báo giá (RFQ)"],
        ["/organizations", "Tổ chức & Hợp tác xã"],
        ["/profile/orders", "Đơn mua"],
        ["/profile", "Hồ sơ"],
      ],
    ];
  }
  return [
    [
      ["/dashboard", "Tổng quan"],
      ["/profile/orders", "Đơn mua"],
      ["/rfq", "Yêu cầu báo giá (RFQ)"],
      ["/organizations", "Tổ chức & Hợp tác xã"],
      ["/profile", "Hồ sơ"],
    ],
  ];
}

export function AccountMenu({ role, fullName }: { role: string; fullName: string }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const trimmedName = fullName.trim();
  const shortName = trimmedName.split(/\s+/).at(-1) || t("Tài khoản");
  const roleLabel: Message = role === "admin" ? "Quản trị" : role === "farmer" ? "Nông dân" : "Người mua";
  const sections = buildAccountSections(role);

  return (
    <div className="account-wrap" ref={wrapRef}>
      <button
        type="button"
        className="account-trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <UserRound aria-hidden />
        <span className="account-trigger-name">{shortName}</span>
        <ChevronDown aria-hidden className={open ? "rotate-180" : undefined} />
      </button>

      {open && (
        <div className="account-menu" role="menu" aria-label={t("Tài khoản")}>
          <div className="account-menu-head">
            <strong>{trimmedName || t("Tài khoản")}</strong>
            <span>{t(roleLabel)}</span>
          </div>
          {sections.map((items, idx) => (
            <div key={idx}>
              {idx > 0 && <div className="account-menu-sep" role="separator" />}
              {items.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  role="menuitem"
                  aria-current={pathname === href ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {t(label)}
                </Link>
              ))}
            </div>
          ))}
          <div className="account-menu-sep" role="separator" />
          <form action="/auth/signout" method="post">
            <button type="submit" role="menuitem">
              <LogOut aria-hidden />
              <span>{t("Đăng xuất")}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
