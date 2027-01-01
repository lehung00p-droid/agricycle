import Link from "next/link";
import Image from "next/image";
import {ArrowRight,MapPinned,Wind,Store,PackageCheck,Users,MoveUpRight,Plus,Sparkles,Building2,Handshake,Truck,QrCode,Leaf,Search,Sprout} from "lucide-react";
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
 const quickKeywords=[
   t("Vỏ xoài tươi"),
   t("Hạt xoài khô"),
   t("Cành tỉa xoài"),
   t("Bã xoài ép"),
   t("Lá xoài khô"),
 ];
 const circularSteps=[
   {step:"01",href:canList?"/farmer/create":"/register",icon:Sprout,title:t("Thu gom tại vườn xoài & cơ sở chế biến"),desc:t("Đăng bán trực tiếp hoặc nhập CSV hàng loạt, ghi nhận lô nguyên liệu QR.")},
   {step:"02",href:"/browse",icon:Handshake,title:t("Kết nối & Thu mua B2B"),desc:t("Lọc theo độ ẩm, MOQ, giá sỉ bậc thang, gửi RFQ và ước tính vận chuyển.")},
   {step:"03",href:"/carbon",icon:Leaf,title:t("Tái sử dụng & Ghi nhận CO₂e"),desc:t("Theo dõi khối lượng thu hồi thật và xuất báo cáo ESG CSV/JSON.")},
 ];
 const ecosystem=[
   {href:"/demands",icon:Handshake,title:t("Thu mua sỉ & Thương lượng (B2B)"),desc:t("Đăng nhu cầu mua số lượng lớn, gửi báo giá nhiều vòng và chốt đơn trực tiếp.")},
   {href:"/organizations",icon:Building2,title:t("Tổ chức & Hợp tác xã"),desc:t("Quản lý đội ngũ theo vai trò, xác minh đơn vị và nhập nhiều tin bán từ file CSV.")},
   {href:"/ai",icon:Sparkles,title:t("Trợ lý AI nông nghiệp"),desc:t("Phân loại phụ phẩm, gợi ý hướng tái sử dụng, soạn tin bán và tra cứu giá tham khảo.")},
   {href:"/logistics",icon:Truck,title:t("Bản đồ & Logistics"),desc:t("Bản đồ mật độ nguồn cung, điểm tập kết và ước tính chi phí vận chuyển theo cự ly.")},
   {href:"/farmer/batches",icon:QrCode,title:t("Hộ chiếu nguyên liệu QR"),desc:t("Ghi nhận vòng đời lô phụ phẩm chống sửa ngầm và chia sẻ mã QR truy xuất nguồn gốc.")},
   {href:"/carbon",icon:Leaf,title:t("Carbon Ledger & Báo cáo ESG"),desc:t("Theo dõi CO₂e ước tính giảm phát thải, xuất báo cáo ESG (CSV/JSON) và tra cứu Open API.")},
 ];
 return <div className="landing">
   <section className="hero">
    <div className="hero-copy">
     <p className="eyebrow">{t("Nông nghiệp tuần hoàn")}</p>
     <h1>{t("Một vòng đời mới")}<br/><em>{t("cho phụ phẩm xoài.")}</em></h1>
     <p>{t("Kết nối trực tiếp nhà vườn Cam Lâm và người thu mua vỏ xoài, hạt xoài, cành tỉa và bã xoài tái sử dụng.")}</p>
     <form method="get" action="/browse" role="search" className="hero-search">
       <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
       <input name="q" type="search" placeholder={t("Tìm nhanh: vỏ xoài, hạt xoài, cành tỉa xoài...")} aria-label={t("Tìm nhanh phụ phẩm")} />
       <button type="submit" className="ac-btn">{t("Tìm kiếm")}</button>
     </form>
     <div className="hero-quick-chips" aria-label={t("Gợi ý tìm kiếm nhanh")}>
       {quickKeywords.map((kw)=>(
         <Link key={kw} href={`/browse?q=${encodeURIComponent(kw)}`}>{kw}</Link>
       ))}
     </div>
     <div className="hero-actions">
       <Link href="/browse" className="ac-btn">{t("Khám phá chợ")} <ArrowRight/></Link>
       <Link href="/browse?view=map" className="ac-btn quiet"><MapPinned/>{t("Xem bản đồ")}</Link>
       {canList&&<Link href="/farmer/create" className="ac-btn quiet"><Plus/>{t("Đăng bán phụ phẩm")}</Link>}
     </div>
    </div>
    <figure className="harvest"><Image src="/images/mango/hero-xoai-cam-lam.jpg" alt={t("Vườn xoài và phụ phẩm xoài sau thu hoạch tại Cam Lâm")} fill priority sizes="(max-width:760px) 100vw, 54vw"/>
    <figcaption><span className="seed-dot"/>{t("Phụ phẩm xoài Cam Lâm")}</figcaption></figure>
   </section>
   {impact?<section className="impact-bar" aria-label={t("Tác động")}>
    {[
     {icon:Wind,label:t("CO₂e ước tính giảm"),value:formatKg(impact.totalCo2e,0)+" kg"},
     {icon:PackageCheck,label:t("Sản phẩm đã giao"),value:number(impact.completedItems)},
     {icon:Store,label:t("Nông dân tham gia"),value:number(impact.farmers)},
     {icon:Users,label:t("Người mua"),value:number(impact.buyers)}
    ].map(({icon:Icon,label,value})=><div key={label}><Icon/><div><strong>{value}</strong><span>{label}</span></div></div>)}
   </section>:<ErrorState message={t("Không tải được thống kê. Vui lòng thử lại sau.")} href="/" retry={t("Thử lại")}/>}
   <section className="circular-flow" aria-labelledby="circular-heading">
     <div className="section-title">
       <div>
         <p className="eyebrow">{t("Giá trị kinh tế tuần hoàn")}</p>
         <h2 id="circular-heading">{t("Ba bước biến phụ phẩm thành tài nguyên")}</h2>
       </div>
     </div>
     <div className="circular-steps">
       {circularSteps.map(({step,href,icon:Icon,title,desc})=>(
         <Link key={step} href={href} className="surface circular-step">
           <div className="circular-step-top">
             <span className="circular-step-num">{step}</span>
             <span className="eco-icon"><Icon/></span>
           </div>
           <h3>{title}</h3>
           <p>{desc}</p>
         </Link>
       ))}
     </div>
   </section>
   <section className="role-paths" aria-label={t("Chọn lối đi phù hợp")}>
     <article className="surface role-card">
       <p className="eyebrow">{t("Nông dân")}</p>
       <h2>{t("Dành cho nông dân & Hợp tác xã")}</h2>
       <p>{t("Bán nhanh vỏ xoài, hạt xoài, cành tỉa và bã xoài trực tiếp cho cơ sở ủ phân và người thu mua, có AI hỗ trợ soạn tin.")}</p>
       <div className="role-links">
         <Link href={canList?"/farmer/create":"/register"} className="ac-btn"><Plus/>{t("Đăng bán phụ phẩm")}</Link>
         <Link href="/ai" className="ac-btn quiet"><Sparkles/>{t("Nhờ AI soạn tin & gợi ý giá")}</Link>
         <Link href="/seasons" className="ac-btn quiet"><MapPinned/>{t("Bản đồ mùa vụ")}</Link>
       </div>
     </article>
     <article className="surface role-card">
       <p className="eyebrow">{t("Thu mua B2B")}</p>
       <h2>{t("Dành cho doanh nghiệp & Người thu mua")}</h2>
       <p>{t("Tìm nguồn nguyên liệu theo độ ẩm, gửi yêu cầu báo giá số lượng lớn, truy xuất mã QR và xuất báo cáo ESG.")}</p>
       <div className="role-links">
         <Link href="/sourcing" className="ac-btn"><Handshake/>{t("Ghép cung cầu & Gom hàng")}</Link>
         <Link href="/demands" className="ac-btn quiet"><Building2/>{t("Đăng nhu cầu thu mua")}</Link>
         <Link href="/carbon" className="ac-btn quiet"><Leaf/>{t("Carbon ESG")}</Link>
       </div>
     </article>
   </section>
   <section className="newest"><div className="section-title"><h2>{t("Phụ phẩm mới đăng")}</h2>
     <Link href="/browse">{t("Xem tất cả")} <ArrowRight size={18}/></Link></div>
    {categories===null?<p role="alert">{t("Không tải được danh mục.")}</p>:categories.length>0&&
      <nav className="category-rail no-scrollbar" aria-label={t("Danh mục")}>{categories.slice(0,10).map(c=><Link key={c.id} href={"/browse?category="+c.id}>{c.name}</Link>)}</nav>}
    {featured.error?<ErrorState message={t("Không tải được sản phẩm. Vui lòng thử lại sau.")} href="/" retry={t("Thử lại")}/>:featured.items.length===0?
      <div className="surface"><p>{t("Chưa có sản phẩm nào.")}</p><Link className="ac-btn quiet mt-3" href={canList?"/farmer/create":session?"/browse":"/register"}>{canList?t("Đăng tin"):session?t("Xem tất cả"):t("Đăng ký bán")}</Link></div>:
      <div className="product-grid">{featured.items.slice(0,8).map(item=><ListingCardView key={item.id} item={item}/>)}</div>}
   </section>
   <section className="ecosystem" aria-labelledby="ecosystem-heading">
     <div className="section-title">
       <div>
         <p className="eyebrow">{t("Hệ sinh thái mở")}</p>
         <h2 id="ecosystem-heading">{t("Hệ sinh thái AgriCycle")}</h2>
         <p className="ecosystem-sub">{t("Khác biệt với sàn bán lẻ đại trà — kết nối trọn vòng đời phụ phẩm nông nghiệp từ đồng ruộng tới nhà máy.")}</p>
       </div>
     </div>
     <div className="ecosystem-grid">
       {ecosystem.map(({href,icon:Icon,title,desc})=><Link key={href} href={href} className="surface eco-card">
         <div className="eco-icon"><Icon/></div>
         <h3>{title}</h3>
         <p>{desc}</p>
         <span className="eco-more">{t("Xem chi tiết tính năng")} <MoveUpRight size={16}/></span>
       </Link>)}
     </div>
   </section>
   <div className="home-bottom">
    <section className="surface"><h2>{t("Nông dân xanh tháng này")}</h2>{top.length===0?<p className="my-4 text-sm text-muted-foreground">{t("Chưa có giao dịch hoàn thành trong tháng này.")}</p>:<ol>{top.map(r=><li key={r.rnk} className="flex justify-between border-b py-3 tabular-nums"><span>{r.rnk}. {r.display_name}</span><span>{formatKg(r.co2e_kg)} kg CO₂e</span></li>)}</ol>}
    <Link href="/leaderboard" className="text-link">{t("Xem bảng xếp hạng")} <MoveUpRight/></Link></section>
    <section className="surface"><h2>{t("Giá trị của phụ phẩm")}</h2><p className="my-4 text-muted-foreground">{t("Số liệu CO₂e là ước tính dựa trên khối lượng giao thành công và hệ số của từng danh mục.")}</p>
     <div className="flex flex-wrap gap-4">
       <Link href="/phuong-phap-tinh" className="text-link">{t("Cách tính CO₂e")} <MoveUpRight/></Link>
       <Link href="/prices" className="text-link">{t("Bảng giá phụ phẩm")} <MoveUpRight/></Link>
       <Link href="/economics" className="text-link">{t("Phân tích hiệu quả kinh tế")} <MoveUpRight/></Link>
     </div></section>
   </div>
 </div>
}
