import Link from "next/link";
import Image from "next/image";
import {ArrowRight,MapPinned,Wind,Store,PackageCheck,Users,MoveUpRight} from "lucide-react";
import {readCategories,getLeaderboard,getPlatformImpact,searchListings} from "@/lib/queries";
import {ListingCardView} from "@/components/listing-card";
import {i18n} from "@/lib/i18n/server";
import {ErrorState} from "@/components/ui/data";
import {getSession} from "@/lib/auth";

export const dynamic="force-dynamic";
export default async function HomePage(){
 const [{t,formatKg,number},impact,featured,categories,top,session]=await Promise.all([
   i18n(),getPlatformImpact(),searchListings({sort:"new",page:1}),readCategories(),getLeaderboard("month","seller",3),getSession()]);
 const canList=session&&session.profile.role!=="buyer";
 return <div className="landing">
   <section className="hero">
    <div className="hero-copy">
     <p className="eyebrow">{t("Nông nghiệp tuần hoàn")}</p>
     <h1>{t("Một vòng đời mới")}<br/><em>{t("cho phụ phẩm.")}</em></h1>
     <p>{t("Kết nối trực tiếp với nông dân để mua bán rơm rạ, trấu và các nguyên liệu tái sử dụng tại Việt Nam.")}</p>
     <div className="hero-actions">
       <Link href="/browse" className="ac-btn">{t("Khám phá chợ")} <ArrowRight/></Link>
       <Link href="/browse?view=map" className="ac-btn quiet"><MapPinned/>{t("Xem bản đồ")}</Link>
     </div>
    </div>
    <figure className="harvest"><Image src="/harvest.webp" alt={t("Rơm cuộn trên cánh đồng sau thu hoạch")} fill priority sizes="(max-width:760px) 100vw, 54vw"/>
    <figcaption><span className="seed-dot"/>{t("Rơm sau thu hoạch")}</figcaption></figure>
   </section>
   {impact?<section className="impact-bar" aria-label={t("Tác động")}>
    {[
     {icon:Wind,label:t("CO₂e ước tính giảm"),value:formatKg(impact.totalCo2e,0)+" kg"},
     {icon:PackageCheck,label:t("Sản phẩm đã giao"),value:number(impact.completedItems)},
     {icon:Store,label:t("Nông dân tham gia"),value:number(impact.farmers)},
     {icon:Users,label:t("Người mua"),value:number(impact.buyers)}
    ].map(({icon:Icon,label,value})=><div key={label}><Icon/><div><strong>{value}</strong><span>{label}</span></div></div>)}
   </section>:<ErrorState message={t("Không tải được thống kê. Vui lòng thử lại sau.")} href="/" retry={t("Thử lại")}/>}
   <section className="newest"><div className="section-title"><h2>{t("Phụ phẩm mới đăng")}</h2>
     <Link href="/browse">{t("Xem tất cả")} <ArrowRight size={18}/></Link></div>
    {categories===null?<p role="alert">{t("Không tải được danh mục.")}</p>:categories.length>0&&
      <nav className="category-rail no-scrollbar" aria-label={t("Danh mục")}>{categories.slice(0,10).map(c=><Link key={c.id} href={"/browse?category="+c.id}>{c.name}</Link>)}</nav>}
    {featured.error?<ErrorState message={t("Không tải được sản phẩm. Vui lòng thử lại sau.")} href="/" retry={t("Thử lại")}/>:featured.items.length===0?
      <div className="surface"><p>{t("Chưa có sản phẩm nào.")}</p><Link className="ac-btn quiet mt-3" href={canList?"/farmer/create":session?"/browse":"/register"}>{canList?t("Đăng tin"):session?t("Khám phá chợ"):t("Đăng ký bán")}</Link></div>:
      <div className="product-grid">{featured.items.slice(0,8).map(item=><ListingCardView key={item.id} item={item}/>)}</div>}
   </section>
   <div className="home-bottom">
    <section className="surface"><h2>{t("Nông dân xanh tháng này")}</h2><ol>{top.map(r=><li key={r.rnk} className="flex justify-between border-b py-3"><span>{r.rnk}. {r.display_name}</span>{formatKg(r.co2e_kg)} kg CO₂e</li>)}</ol>
    <Link href="/leaderboard" className="text-link">{t("Xem bảng xếp hạng")} <MoveUpRight/></Link></section>
    <section className="surface"><h2>{t("Giá trị của phụ phẩm")}</h2><p className="my-4 text-muted-foreground">{t("Số liệu CO₂e là ước tính dựa trên khối lượng giao thành công và hệ số của từng danh mục.")}</p>
     <Link href="/phuong-phap-tinh" className="text-link">{t("Cách tính CO₂e")} <MoveUpRight/></Link></section>
   </div>
 </div>
}
