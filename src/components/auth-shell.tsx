"use client";
import Image from "next/image";
import {Mark} from "./domain/brand";
import {useI18n} from "@/lib/i18n/client";
export function AuthShell({title,description,children}:{title:string;description?:string;children:React.ReactNode}){
 const {t}=useI18n();
 return <div className="auth-grid"><div className="auth-photo"><Image src="/images/mango/hero-xoai-cam-lam.jpg" alt="" priority fill sizes="50vw"/>
 <div><Mark/>{t("Nông nghiệp tuần hoàn")}</div></div>
 <section><div className="eyebrow">AgriCycle</div><h1>{title}</h1>{description&&<p className="text-muted-foreground">{description}</p>}
 <div className="mt-7 flex flex-col gap-5">{children}</div></section></div>
}
