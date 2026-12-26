import Link from "next/link";
import {ClipboardCheck,PackageOpen,Scale,Search} from "lucide-react";
import {DataTable,Tabs,StateBadge,ErrorState} from "@/components/ui/data";
import {EmptyState,Select} from "@/components/ui/form";
import {Input} from "@/components/ui/input";
import {requireSession} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {i18n} from "@/lib/i18n/server";
import {logger} from "@/lib/logger";
import type {Queue} from "./types";
import {Review} from "./review";

const path="/admin/reconciliation";
export async function generateMetadata(){return {title:(await i18n()).t("Đối soát & nhập kho")}}
export default async function ReconciliationPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 await requireSession(["admin"],path);
 const {t,money,formatDateTime,unit}=await i18n();
 const sp=await searchParams,stock=sp.tab==="stock",q=String(sp.q??"").trim().slice(0,80);
 const filter=!stock&&["over","under","approval"].includes(String(sp.filter))?String(sp.filter):"all";
 const page=Math.min(100000,Math.max(1,parseInt(String(sp.page),10)||1));
 const route=stock?path+"?tab=stock":path;
 const pageUrl=(p:number)=>path+"?"+new URLSearchParams({q,filter,tab:stock?"stock":"payment",page:String(p)});
 const {data,error}=await (await createClient()).rpc("admin_queue",{p_stock:stock,p_search:q,p_filter:filter,p_page:page});
 if(error||!data){
   logger.error("reconciliation.queue",error);
   return <ErrorState message={t("Không tải được hàng đợi.")} href={route} retry={t("Thử lại")}/>;
 }
 const queue=data as Queue;
 return <section className="recon space-y-6">
  <div><p className="eyebrow">{t("Tài chính và vận hành")}</p><h1>{t("Đối soát & nhập kho")}</h1></div>
  <div className="queue-metrics">
   {[[Scale,t("Hồ sơ mở"),queue.cases,path],[ClipboardCheck,t("Chờ duyệt"),queue.approvals,path+"?filter=approval"],
   [PackageOpen,t("Chờ nhập kho"),queue.returns,path+"?tab=stock"]].map(tuple=>{
     const [Icon,title,n,url]=tuple as [typeof Scale,string,number,string];
     return <Link key={url} href={url} className="surface"><Icon/><strong>{n}</strong><span>{title}</span></Link>})}
  </div>
  <Tabs label={t("Tác vụ đang chờ")} tabs={[{href:path,active:!stock,title:t("Hồ sơ đối soát")},{href:path+"?tab=stock",active:stock,title:t("Nhập kho")}]}/>
  <form className="queue-filters flex flex-wrap gap-2" action={path} key={pageUrl(page)}>
   {stock&&<input type="hidden" name="tab" value="stock"/>}
   <Input name="q" aria-label={t("Tìm kiếm")} className="w-auto flex-1" placeholder={stock?t("Mã đơn hoặc sản phẩm"):t("Mã đơn hoặc biên nhận")} maxLength={80} defaultValue={q}/>
   {!stock&&<Select name="filter" className="w-auto" aria-label={t("Lọc theo trạng thái")} defaultValue={filter}>
    <option value="all">{t("Tất cả")}</option><option value="over">{t("Thu thừa")}</option>
    <option value="under">{t("Thu thiếu")}</option><option value="approval">{t("Chờ duyệt")}</option>
   </Select>}
   <button type="submit" className="ac-btn"><Search/>{t("Lọc")}</button>
   {(q||filter!=="all")&&<Link href={route} className="ac-btn quiet">{t("Xóa bộ lọc")}</Link>}
  </form>
  {!queue.items.length?<EmptyState title={t("Không có hồ sơ phù hợp")} action={<Link className="ac-btn quiet" href={route}>{t("Xóa bộ lọc")}</Link>}/>:
  <DataTable caption={t("Đối soát")} head={stock?[t("Mã đơn"),t("Sản phẩm"),t("Số lượng trả"),t("Thao tác")]:[t("Mã đơn"),t("Phải thu"),t("Chênh lệch"),t("Trạng thái"),t("Thao tác")]}>
    {queue.items.map(row=><tr key={row.id}>
     <td><strong>#{row.order_id.slice(0,8).toUpperCase()}</strong><small>{formatDateTime(row.opened_at)}</small></td>
     {"quantity" in row?<><td>{row.title}</td><td>{row.quantity} {unit(row.unit??"")}</td></>:<>
       <td>{money(row.due)}</td><td>{BigInt(row.delta)>BigInt(0)?"+":""}{money(row.delta)}
       <small>{BigInt(row.delta)>BigInt(0)?t("Thu thừa"):BigInt(row.delta)<BigInt(0)?t("Thu thiếu"):t("Khớp tiền")}</small></td>
       <td><StateBadge tone={row.decision?"neutral":BigInt(row.delta)<BigInt(0)?"danger":"warning"}>{row.decision?t("Chờ duyệt"):t("Đang giữ")}</StateBadge></td>
     </>}
     <td><Review row={row}/></td>
    </tr>)}
  </DataTable>}
  <nav className="split-row text-sm" aria-label={t("Phân trang")}>
   <span>{queue.total} {t("Kết quả")} · {t("Trang")} {page}</span>
   {page>1&&<Link className="ac-btn quiet" href={pageUrl(page-1)}>{t("← Trước")}</Link>}
   {page*12<queue.total&&<Link className="ac-btn quiet" href={pageUrl(page+1)}>{t("Sau →")}</Link>}
  </nav>
 </section>
}
