"use client";
import { useEffect,useRef,useId,useState, type ReactNode } from "react";
import { X, SlidersHorizontal } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
export function Modal({title,onClose,children,sheet=false}:{title:string;onClose:()=>void;children:ReactNode;sheet?:boolean}){
  const ref=useRef<HTMLDialogElement>(null), id=useId();
  const {t}=useI18n();
  useEffect(()=>{
    const el=ref.current!, prev=document.body.style.overflow;
    el.showModal();document.body.style.overflow="hidden";
    return ()=>{el.close();document.body.style.overflow=prev};
  },[]);
  return <dialog ref={ref} className={sheet?"ac-dialog sheet":"ac-dialog"} aria-labelledby={id}
    onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current)onClose()}}>
    <div className="space-y-5 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-semibold" id={id}>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t("Đóng")}><X/></button>
      </div>{children}
    </div>
  </dialog>
}
export function Drawer({children,title}:{children:ReactNode;title:string}){
  const [open,set]=useState(false);
  return <><button type="button" className="ac-btn quiet" aria-haspopup="dialog" onClick={()=>set(true)}><SlidersHorizontal/>{title}</button>
  {open&&<Modal sheet title={title} onClose={()=>set(false)}>{children}</Modal>}</>
}
export function ConfirmDialog({title,children,onClose,onConfirm,busy=false}:{title:string;children:ReactNode;onClose:()=>void;onConfirm:()=>void;busy?:boolean}){
  const {t}=useI18n();
  return <Modal title={title} onClose={()=>{if(!busy)onClose()}}>{children}
    <div className="flex flex-wrap justify-end gap-3">
      <button type="button" className="ac-btn quiet" disabled={busy} onClick={onClose}>{t("Quay lại")}</button>
      <button type="button" className="ac-btn" disabled={busy} onClick={onConfirm}>{busy?t("Đang xử lý…"):t("Xác nhận")}</button>
    </div>
  </Modal>
}
