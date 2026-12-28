"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {Search, Menu, Moon, Sun, ArrowRight, LogOut, Languages, Store, Megaphone, Plus, Truck, MessageSquare, FileText, ReceiptText, Sparkles, MapPinned, LogIn} from "lucide-react";
import {Modal} from "@/components/ui/dialog";
import {useI18n} from "@/lib/i18n/client";
import type {Message} from "@/lib/i18n";
type NavItem = [string,Message];
type NavGroup = {title:Message;items:NavItem[]};
type DockItem = {href:string;label:Message;icon:typeof Store;primary?:boolean};

function buildMenuGroups(role:string):NavGroup[]{
 if(role==="farmer") return [
   {title:"Bán hàng của tôi",items:[["/farmer/create","Đăng bán phụ phẩm"],["/farmer/listings","Tin đang bán"],["/farmer/orders","Đơn cần giao"],["/messages","Tin nhắn"],["/farmer/batches","Lô hàng & Mã QR"]]},
   {title:"Hỗ trợ & kết nối",items:[["/demands","Xem người đang cần mua"],["/sourcing","Ghép cung cầu & Gom hàng"],["/seasons","Bản đồ mùa vụ"],["/prices","Bảng giá phụ phẩm"],["/economics","Phân tích hiệu quả kinh tế"],["/ai","Trợ lý AI viết tin & giá"],["/logistics","Điểm thu gom & cước"],["/organizations","Tổ chức & Hợp tác xã"],["/rfq","Thương lượng giá (RFQ)"]]},
   {title:"Tài khoản",items:[["/dashboard","Tổng quan"],["/profile/orders","Đơn mua"],["/profile","Hồ sơ"],["/notifications","Thông báo"]]},
 ];
 if(role==="buyer") return [
   {title:"Thu mua B2B",items:[["/browse","Chợ phụ phẩm"],["/sourcing","Ghép cung cầu & Gom hàng"],["/seasons","Bản đồ mùa vụ"],["/prices","Bảng giá phụ phẩm"],["/economics","Phân tích hiệu quả kinh tế"],["/demands","Bảng nhu cầu thu mua"],["/rfq","Yêu cầu báo giá (RFQ)"],["/messages","Tin nhắn"],["/logistics","Hạ tầng thu gom & Logistics"]]},
   {title:"Tổ chức & Dữ liệu",items:[["/organizations","Tổ chức & Hợp tác xã"],["/ai","Trí tuệ nông nghiệp AI"],["/carbon","Phân tích Carbon & Báo cáo ESG"],["/leaderboard","Xếp hạng"]]},
   {title:"Tài khoản",items:[["/dashboard","Tổng quan"],["/profile/orders","Đơn mua"],["/profile","Hồ sơ"],["/notifications","Thông báo"]]},
 ];
 if(role==="admin") return [
   {title:"Quản trị hệ thống",items:[["/admin","Quản trị"],["/admin/reconciliation","Đối soát"],["/admin/organizations","Quản lý tổ chức"],["/admin/system","Hệ thống & Cờ tính năng"]]},
   {title:"Bán hàng & Chuỗi cung ứng",items:[["/farmer/create","Đăng bán phụ phẩm"],["/farmer/listings","Tin đang bán"],["/farmer/orders","Đơn cần giao"],["/farmer/batches","Lô hàng & Mã QR"],["/sourcing","Ghép cung cầu & Gom hàng"],["/seasons","Bản đồ mùa vụ"],["/prices","Bảng giá phụ phẩm"],["/economics","Phân tích hiệu quả kinh tế"],["/demands","Bảng nhu cầu thu mua"],["/rfq","Yêu cầu báo giá (RFQ)"],["/messages","Tin nhắn"],["/logistics","Hạ tầng thu gom & Logistics"]]},
   {title:"Công cụ & Tài khoản",items:[["/organizations","Tổ chức & Hợp tác xã"],["/ai","Trí tuệ nông nghiệp AI"],["/carbon","Phân tích Carbon & Báo cáo ESG"],["/dashboard","Tổng quan"],["/profile","Hồ sơ"],["/notifications","Thông báo"]]},
 ];
 return [
   {title:"Mua bán & Thu mua",items:[["/browse","Chợ phụ phẩm"],["/browse?view=map","Xem bản đồ"],["/sourcing","Ghép cung cầu & Gom hàng"],["/seasons","Bản đồ mùa vụ"],["/prices","Bảng giá phụ phẩm"],["/economics","Phân tích hiệu quả kinh tế"],["/demands","Bảng nhu cầu thu mua"],["/organizations","Tổ chức & Hợp tác xã"]]},
   {title:"Công cụ thông minh",items:[["/ai","Trí tuệ nông nghiệp AI"],["/logistics","Hạ tầng thu gom & Logistics"],["/carbon","Phân tích Carbon & Báo cáo ESG"],["/leaderboard","Xếp hạng"]]},
   {title:"Tài khoản",items:[["/login","Đăng nhập"],["/register","Đăng ký"]]},
 ];
}

function buildDockItems(role:string):DockItem[]{
 if(role==="farmer"||role==="admin") return [
   {href:"/browse",label:"Chợ",icon:Store},
   {href:"/demands",label:"Cần mua",icon:Megaphone},
   {href:"/farmer/create",label:"Đăng bán",icon:Plus,primary:true},
   {href:"/farmer/orders",label:"Đơn giao",icon:Truck},
   {href:"/messages",label:"Chat",icon:MessageSquare},
 ];
 if(role==="buyer") return [
   {href:"/browse",label:"Chợ",icon:Store},
   {href:"/demands",label:"Nhu cầu",icon:Megaphone},
   {href:"/rfq",label:"Báo giá",icon:FileText,primary:true},
   {href:"/messages",label:"Chat",icon:MessageSquare},
   {href:"/profile/orders",label:"Đơn mua",icon:ReceiptText},
 ];
 return [
   {href:"/browse",label:"Chợ",icon:Store},
   {href:"/demands",label:"Nhu cầu",icon:Megaphone},
   {href:"/ai",label:"Trợ lý AI",icon:Sparkles,primary:true},
   {href:"/browse?view=map",label:"Bản đồ",icon:MapPinned},
   {href:"/login",label:"Đăng nhập",icon:LogIn},
 ];
}

const searchExtras:NavItem[]=[
  ["/sourcing","Ghép cung cầu & Gom hàng"],
  ["/seasons","Bản đồ mùa vụ"],
  ["/prices","Bảng giá phụ phẩm"],
  ["/economics","Phân tích hiệu quả kinh tế"],
  ["/knowledge","Trung tâm tri thức tuần hoàn"],
  ["/developers","Tài liệu Open API v1"],
  ["/phuong-phap-tinh","Cách tính CO₂e"],
  ["/leaderboard","Xếp hạng"],
];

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
 const groups=buildMenuGroups(role);
 const dock=buildDockItems(role);
 const seen=new Set<string>();
 const searchAll:NavItem[]=[];
 for(const item of [...links,...groups.flatMap(g=>g.items),...searchExtras]){
   if(!seen.has(item[0])){seen.add(item[0]);searchAll.push(item);}
 }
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
   <nav className="mobile-dock" aria-label={t("Điều hướng nhanh")}>
     {dock.map(({href,label,icon:Icon,primary})=>{
       const base=href.split("?")[0];
       const active=href.includes("?")?false:(pathname===base||(base!=="/"&&pathname.startsWith(base+"/")));
       return <Link key={href} href={href} className={primary?"dock-primary":undefined} aria-current={active?"page":undefined}>
         <Icon/><span>{t(label)}</span>
       </Link>;
     })}
   </nav>
   {panel==="menu"&&<Modal title={t("Điều hướng")} onClose={close} sheet>
     <div className="menu-groups">
       {groups.map(group=><section key={group.title} className="menu-group">
         <h3 className="menu-group-title">{t(group.title)}</h3>
         <nav className="panel-links">{navItems(group.items)}</nav>
       </section>)}
     </div>
     {role&&<form action="/auth/signout" method="post" className="mt-4"><button className="ac-btn quiet"><LogOut/>{t("Đăng xuất")}</button></form>}
   </Modal>}
   {panel==="search"&&<Modal title={t("Tìm kiếm")} onClose={close}>
     <form className="search-box" action="/browse" method="get"><Search/>
       <input autoFocus name="q" aria-label={t("Tìm kiếm")} placeholder={t("Tìm phụ phẩm hoặc trang…")} value={term} onChange={e=>setTerm(e.target.value)}/>
       <button className="icon-btn" aria-label={t("Tìm trên chợ")}><ArrowRight/></button></form>
     <nav className="panel-links">{navItems(searchAll.filter(([,name])=>t(name).toLowerCase().includes(term.toLowerCase())))}</nav>
   </Modal>}
 </>
}
