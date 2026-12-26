"use client";
import {usePathname} from "next/navigation";
import Link from "next/link";
import {useI18n} from "@/lib/i18n/client";
import type {Message} from "@/lib/i18n";
import {ChartNoAxesCombined,Users,Package,Scale,Flag,Layers,UserRound,ReceiptText,Plus,Store,Truck,Building2,Settings2} from "lucide-react";
type Entry=[string,Message,typeof Scale];
const areas:Record<string,[Message,Entry[]]>={
 admin:["Quản trị",[["/admin","Tổng quan",ChartNoAxesCombined],["/admin/reconciliation","Đối soát",Scale],["/admin/organizations","Quản lý tổ chức",Building2],["/admin/users","Người dùng",Users],["/admin/listings","Tin đăng",Package],["/admin/reports","Báo cáo",Flag],["/admin/categories","Danh mục",Layers],["/admin/system","Hệ thống & Cờ tính năng",Settings2]]],
 farmer:["Nông trại",[["/farmer/listings","Tin của tôi",Store],["/farmer/create","Đăng tin",Plus],["/farmer/orders","Đơn cần xử lý",Truck],["/farmer/batches","Lô nguyên liệu & QR Passport",Package]]],
 profile:["Tài khoản",[["/profile","Hồ sơ",UserRound],["/profile/orders","Đơn mua",ReceiptText],["/dashboard","Tổng quan",ChartNoAxesCombined]]],
};
export function Workspace({children}:{children:React.ReactNode}){
 const path=usePathname();
 const area=areas[path.split("/")[1]];
 const {t}=useI18n();
 if(!area)return children;
 const current=area[1].filter(([url])=>path===url||path.startsWith(url+"/")).at(-1);
 return <div className="workspace">
 <aside><div className="eyebrow">{t(area[0])}</div>
 <nav aria-label={t(area[0])}>{area[1].map(([url,label,Icon])=>
 <Link key={url} aria-current={current?.[0]===url?"page":undefined} href={url}><Icon/>{t(label)}</Link>)}</nav></aside>
 <div className="min-w-0">{children}</div></div>
}
