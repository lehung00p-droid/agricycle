import { english } from "./catalog";
export type Locale = "vi" | "en";
export type Message = keyof typeof english;
export const localeOf = (value?: string): Locale => value === "en" ? "en" : "vi";

export function dictionary(locale: Locale) {
  const lang = locale === "vi" ? "vi-VN" : "en-GB";
  const number = (n: number, digits=0) => new Intl.NumberFormat(lang,{maximumFractionDigits:digits}).format(n);
  const date = (d: Date | string, time=false) => new Intl.DateTimeFormat(lang,{
    timeZone:"Asia/Ho_Chi_Minh",dateStyle:"medium", ...(time ? {timeStyle:"short"} as const : {}),
  }).format(new Date(d));
  const t = (key: Message): string => locale === "vi" ? key : english[key];
  // For known UI strings returned by validation, DB enums and server actions only.
  const label = (key:string):string => Object.hasOwn(english,key) ? t(key as Message) : key;
  return { money:(v:string)=>new Intl.NumberFormat(lang).format(BigInt(v))+"\u00a0₫", locale, t, label, number, unit:label,
    formatDate:(d:Date|string)=>date(d), formatDateTime:(d:Date|string)=>date(d,true),
    formatVND:(n:number)=>number(Math.round(n))+"\u00a0₫", formatKg:(n:number,digits=1)=>number(n,digits) };
}
