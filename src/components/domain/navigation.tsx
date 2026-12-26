"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {Search, Menu, Moon, Sun, ArrowRight, LogOut, Languages} from "lucide-react";
import {Modal} from "@/components/ui/dialog";
import {useI18n} from "@/lib/i18n/client";
import type {Message} from "@/lib/i18n";
type NavItem = [string,Message];
export function Navigation({links,role,dark}:{links:NavItem[];role:string;dark:boolean}){
 const pathname=usePathname();
 const {locale,t}=useI18n();
 const [panel,setPanel]=useState<"search"|"menu"|null>(null);
 const [night,setNight]=useState(dark);
 const [term,setTerm]=useState("");
 const close=()=>setPanel(null);
 useEffect(()=>{close()},[pathname]);
 useEffect(()=>{
   const onKey=(e:KeyboardEvent)=>{
     if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k" && !document.querySelector("dialog[open]")){
       e.preventDefault();setPanel("search");
     }
   };
   window.addEventListener("keydown",onKey);return ()=>window.removeEventListener("keydown",onKey);
 },[]);
 const write=(key:string,val:string)=>{document.cookie=key+"="+val+"; Path=/; SameSite=Lax; Max-Age=31536000"};
 const lang=()=>{write("agri-locale",locale==="vi"?"en":"vi");window.location.reload()};
 const navItems=(items:NavItem[])=>items.map(([href,name])=><Link href={href} key={href} onClick={close}
   aria-current={pathname===href?"page":undefined}>{t(name)}</Link>);
 const account:NavItem[]=role?[["/dashboard","Tổng quan"],["/organizations","Tổ chức & Hợp tác xã"],["/demands","Bảng nhu cầu thu mua"],["/rfq","Yêu cầu báo giá (RFQ)"],["/messages","Tin nhắn"],["/logistics","Hạ tầng thu gom & Logistics"],["/ai","Trí tuệ nông nghiệp AI"],["/carbon","Phân tích Carbon & Báo cáo ESG"],["/knowledge","Trung tâm tri thức tuần hoàn"],["/developers","Tài liệu Open API v1"],["/profile","Hồ sơ"],["/profile/orders","Đơn mua"],["/notifications","Thông báo"]]:[["/organizations","Tổ chức & Hợp tác xã"],["/demands","Bảng nhu cầu thu mua"],["/logistics","Hạ tầng thu gom & Logistics"],["/ai","Trí tuệ nông nghiệp AI"],["/carbon","Phân tích Carbon & Báo cáo ESG"],["/knowledge","Trung tâm tri thức tuần hoàn"],["/developers","Tài liệu Open API v1"],["/login","Đăng nhập"],["/register","Đăng ký"]];
 if(role==="farmer"||role==="admin") account.push(["/farmer/listings","Tin của tôi"],["/farmer/orders","Đơn cần xử lý"],["/farmer/create","Đăng tin"],["/farmer/batches","Lô nguyên liệu & QR Passport"]);
 if(role==="admin")account.push(["/admin","Quản trị"],["/admin/reconciliation","Đối soát"],["/admin/organizations","Quản lý tổ chức"],["/admin/system","Hệ thống & Cờ tính năng"]);
 const all=[...links,...account];
 return <>
   <nav className="desktop-nav" aria-label={t("Điều hướng chính")}>{navItems(links)}</nav>
   <div className="nav-tools">
     <button className="icon-btn" onClick={()=>setPanel("search")} aria-label={t("Tìm kiếm")} title="Ctrl / ⌘ K"><Search/></button>
     <button className="lang-button" aria-label={locale==="vi"?"Switch to English":"Chuyển sang tiếng Việt"} onClick={lang}>
       <Languages size={16}/><span aria-hidden="true"><b className={locale==="vi"?"chosen":""}>VI</b> / <b className={locale==="en"?"chosen":""}>EN</b></span>
     </button>
     <button className="icon-btn" onClick={()=>{setNight(!night);write("agri-theme",night?"light":"dark");document.documentElement.classList.toggle("dark",!night)}}
       aria-label={night?t("Giao diện sáng"):t("Giao diện tối")}>{night?<Sun/>:<Moon/>}</button>
   </div>
   <button className={"icon-btn menu-toggle "+(role?"signed":"")} aria-label={t("Mở trình đơn")} onClick={()=>setPanel("menu")}><Menu/></button>
   {panel==="menu"&&<Modal title={t("Điều hướng")} onClose={close} sheet>
     <nav className="panel-links">{navItems(all)}</nav>
     {role&&<form action="/auth/signout" method="post"><button className="ac-btn quiet"><LogOut/>{t("Đăng xuất")}</button></form>}
   </Modal>}
   {panel==="search"&&<Modal title={t("Tìm kiếm")} onClose={close}>
     <form className="search-box" action="/browse" method="get"><Search/>
       <input autoFocus name="q" aria-label={t("Tìm kiếm")} placeholder={t("Tìm phụ phẩm hoặc trang…")} value={term} onChange={e=>setTerm(e.target.value)}/>
       <button className="icon-btn" aria-label={t("Tìm trên chợ")}><ArrowRight/></button></form>
     <nav className="panel-links">{navItems(all.filter(([,name])=>t(name).toLowerCase().includes(term.toLowerCase())))}</nav>
   </Modal>}
 </>
}
