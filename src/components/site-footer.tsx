import Link from "next/link";
import {SITE} from "@/lib/site";
import {Brand} from "./domain/brand";
import {i18n} from "@/lib/i18n/server";
export async function SiteFooter(){
 const {t}=await i18n();
 return <footer className="ac-footer"><div className="shell">
  <div><Brand/><p>© {new Date().getFullYear()} AgriCycle</p></div>
  <nav><Link href="/browse">{t("Chợ phụ phẩm")}</Link>
  <Link href="/demands">{t("Bảng nhu cầu thu mua")}</Link>
  <Link href="/organizations">{t("Tổ chức & Hợp tác xã")}</Link>
  <Link href="/logistics">{t("Hạ tầng thu gom & Logistics")}</Link></nav>
  <nav><Link href="/ai">{t("Trí tuệ nông nghiệp AI")}</Link>
  <Link href="/carbon">{t("Phân tích Carbon & Báo cáo ESG")}</Link>
  <Link href="/leaderboard">{t("Xếp hạng")}</Link>
  <Link href="/phuong-phap-tinh">{t("Cách tính CO₂e")}</Link></nav>
  <nav><Link href="/knowledge">{t("Trung tâm tri thức tuần hoàn")}</Link>
  <Link href="/developers">{t("Tài liệu Open API v1")}</Link>
  <Link href="/terms">{t("Điều khoản sử dụng")}</Link><Link href="/privacy">{t("Chính sách bảo mật")}</Link></nav>
  {(SITE.operator||SITE.email||SITE.phone||SITE.address)&&<address>{SITE.operator}
  {SITE.email&&<a href={"mailto:"+SITE.email}>{SITE.email}</a>}
  {SITE.phone&&<a href={"tel:"+SITE.phone}>{SITE.phone}</a>}{SITE.address}</address>}
 </div></footer>
}
