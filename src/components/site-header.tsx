import Link from "next/link";
import {ArrowUpRight,Plus} from "lucide-react";
import {getSession} from "@/lib/auth";
import {CartLink} from "./cart-link";
import {NotificationBell} from "./notification-bell";
import {Brand} from "./domain/brand";
import {Navigation} from "./domain/navigation";
import {i18n} from "@/lib/i18n/server";
export async function SiteHeader({dark}:{dark:boolean}){
 const s=await getSession(),{t}=await i18n();
 const canSell=s&&(s.profile.role==="farmer"||s.profile.role==="admin");
 return <header className="masthead"><div className="shell">
  <Link className="home" href="/"><Brand/></Link>
  <Navigation dark={dark} role={s?.profile.role??""} links={[["/browse","Chợ phụ phẩm"],["/demands","Nhu cầu thu mua"],["/logistics","Vận chuyển"],["/ai","Trợ lý AI"],["/carbon","Carbon ESG"]]}/>
  <CartLink/>
  {s?<><NotificationBell userId={s.user.id}/>
    {canSell&&<Link className="ac-btn register farmer-cta" href="/farmer/create"><Plus/>{t("Đăng bán")}</Link>}
    <Link className="account-link" href="/dashboard">{t("Tổng quan")}</Link></>:<>
    <Link className="account-link" href="/login">{t("Đăng nhập")}</Link>
    <Link className="ac-btn register" href="/register">{t("Đăng ký")} <ArrowUpRight/></Link>
  </>}
 </div></header>
}
