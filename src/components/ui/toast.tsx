"use client";
import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from "react";
import {CheckCircle2,X} from "lucide-react";
import {useI18n} from "@/lib/i18n/client";
const ToastContext=createContext<(message:string)=>void>(()=>{});
export const useToast=()=>useContext(ToastContext);
export function ToastProvider({children}:{children:ReactNode}){
  const {t}=useI18n();
  const [msg,set]=useState<{text:string}|null>(null);
  const notify=useCallback((text:string)=>set({text}),[]);
  useEffect(()=>{if(msg){const timer=setTimeout(()=>set(null),5000);return ()=>clearTimeout(timer)}},[msg]);
  return <ToastContext.Provider value={notify}>{children}
    <div role="status" aria-live="polite">{msg&&<div className="ac-toast"><CheckCircle2/>{msg.text}<button aria-label={t("Đóng")} className="icon-btn" onClick={()=>set(null)}><X/></button></div>}</div>
  </ToastContext.Provider>
}
