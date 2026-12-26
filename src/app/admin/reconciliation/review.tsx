"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {ArrowUpRight} from "lucide-react";
import {Modal} from "@/components/ui/dialog";
import {useToast} from "@/components/ui/toast";
import {useI18n} from "@/lib/i18n/client";
import type {Message} from "@/lib/i18n";
import {decide} from "./actions";
import type {Ticket} from "./types";

const captions:Record<string,Message>={
 legacy:"Dữ liệu cũ",reference_conflict:"Trùng mã giao dịch",repriced_after_capture:"Hủy sau thanh toán",
 late:"Chuyển khoản trễ",stale_or_unknown_link:"Liên kết cũ hoặc chưa xác định",amount_or_duplicate_transfer:"Lệch tiền hoặc thu bổ sung",
 applied:"Đã áp dụng",review:"Đang đối soát",ready:"Sẵn sàng",creating:"Đang tạo",active:"Đang mở",
 cancel_pending:"Đang chờ hủy",closed:"Đã đóng",paid:"Đã thanh toán",
};
export function Review({row}:{row:Ticket}){
 const {t,formatDateTime,unit,money}=useI18n();
 const [open,set]=useState(false), [error,fail]=useState("");
 const [pending,start]=useTransition(), toast=useToast(), router=useRouter();
 const stock="quantity" in row;
 const blocked=!stock&&(row.expired||BigInt(row.delta)<BigInt(0)||row.gross===null||["legacy","reference_conflict"].includes(row.reason));
 return <>
 <button className="ac-btn quiet" type="button" aria-haspopup="dialog" onClick={()=>{fail("");set(true)}}>{t("Kiểm tra")}<ArrowUpRight/></button>
 {open&&<Modal title={stock?t("Xác nhận nhập kho"):t("Đối soát thanh toán")} onClose={()=>{if(!pending)set(false)}}>
  <div className="break-all text-sm">{t("Mã đơn")} · <code>{row.order_id}</code></div>
  {stock?<p>{row.title} · {row.quantity} {unit(row.unit??"")}</p>:<>
   <dl className="ledger">
    <dt>{t("Lý do giữ")}</dt><dd>{t(captions[row.reason]??"Đang giữ")}</dd>
    <dt>{t("Phải thu")}</dt><dd>{money(row.due)}</dd>
    <dt>{t("Thực thu")}</dt><dd>{row.gross==null?"—":money(row.gross)}</dd>
    <dt>{t("Đã hoàn")}</dt><dd>{money(row.refunded)}</dd>
    <dt>{t("Chênh lệch")}</dt><dd>{money(row.delta)}</dd>
   </dl>
   <h3>{t("Biên nhận")}</h3>
   {!row.receipts.length&&<p>{t("Chưa có")}</p>}
   {row.receipts.map(r=><div className="review-entry" key={r.provider+r.reference}>
    <b>{r.provider} · {r.reference}</b><span>{money(r.amount)} · {t(captions[r.disposition])}</span>
    <small>{formatDateTime(r.received)}</small>
   </div>)}
   <h3>{t("Phiên thanh toán")}</h3>
   {!row.intents.length&&<p>{t("Chưa có")}</p>}
   {row.intents.map(i=><div className="review-entry" key={i.code}><b>v{i.version} · {i.code} · {t(captions[i.state])}</b>
     <span>{money(i.amount)} · {t("Hết hạn")} {formatDateTime(i.expires)}</span>
     <small>{t("Liên kết")} · {i.link??"—"}</small></div>)}
   {row.evidence&&<p className="break-all">{t("Chứng từ")} · <b>{row.evidence}</b></p>}
  </>}
  {blocked?<p className="text-sm">{t("Cần tra soát riêng. Hồ sơ vẫn được giữ.")}</p>:
   !stock&&row.mine?<p>{t("Chờ xác nhận từ quản trị viên khác.")}</p>:
   <form className="space-y-4" onSubmit={e=>{
    e.preventDefault();const evidence=new FormData(e.currentTarget).get("evidence");
    const input=stock?{kind:"receive",id:row.id}:row.decision?{kind:"approve",id:row.decision}:
       {kind:"request",id:row.id,revision:row.revision,evidence};
    start(async()=>{
      try {
        const result=await decide(input);
        if(result!=="ok"){
          fail(result==="invalid"?t("Mã chứng từ không hợp lệ."):result==="duplicate"?t("Mã chứng từ hoặc yêu cầu đã tồn tại."):
          result==="second"?t("Chờ xác nhận từ quản trị viên khác."):t("Hồ sơ thay đổi hoặc không đủ quyền. Tải lại và kiểm tra trước khi thử lại."));
          return;
        }
        set(false);toast(stock?t("Đã nhận hàng trả."):row.decision?t("Đã ghi nhận quyết định."):t("Đã gửi yêu cầu duyệt."));router.refresh();
      }catch{fail(t("Đã có lỗi xảy ra. Vui lòng thử lại."))}
    })
   }}>
    {!stock&&!row.decision&&<label className="block text-sm">{t("Mã chứng từ đã kiểm tra")}
      <input name="evidence" required pattern="[A-Za-z0-9._\\/\\-]{4,80}" maxLength={80} className="my-2 w-full border border-input px-3"/>
      <small>{t("4–80 ký tự, không nhập dữ liệu cá nhân.")}</small></label>}
    <label className="text-sm"><input type="checkbox" required className="size-5 shrink-0"/>
      {stock?t("Xác nhận đã nhận hàng trả và kiểm tra số lượng trước khi nhập kho."):t("Đã đối chiếu chứng từ và số tiền. Thao tác này chỉ ghi nhận quyết định, không chuyển tiền.")}</label>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    <button className="ac-btn w-full" type="submit" disabled={pending}>{pending?t("Đang xử lý…"):stock?t("Nhập lại"):row.decision?t("Duyệt phân bổ"):t("Gửi duyệt")}</button>
   </form>}
 </Modal>}</>
}
