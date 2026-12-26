import Link from "next/link";
import type {ReactNode} from "react";
export function DataTable({caption,head,children}:{caption:string;head:string[];children:ReactNode}){
 return <div role="region" aria-label={caption} className="table-scroll" tabIndex={0}><table>
  <caption className="sr-only">{caption}</caption>
  <thead><tr>{head.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
  <tbody>{children}</tbody></table></div>
}
export function Tabs({label,tabs}:{label:string;tabs:{href:string;active:boolean;title:ReactNode}[]}){
 return <nav className="ac-tabs" aria-label={label}>{tabs.map(tab=>
 <Link key={tab.href} href={tab.href} aria-current={tab.active?"page":undefined}>{tab.title}</Link>)}</nav>
}
export function StateBadge({tone="neutral",children}:{tone?:"warning"|"success"|"danger"|"neutral";children:ReactNode}){
 return <span className={"chip "+tone}>{children}</span>
}
export function ErrorState({message,href,retry}:{message:string;href:string;retry:string}){
 return <div role="alert" className="ac-error">{message}<Link prefetch={false} href={href} className="ac-btn quiet">{retry}</Link></div>
}
