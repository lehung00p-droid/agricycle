import {requireSession} from "@/lib/auth";
export const metadata = { robots: { index:false,follow:false } };
export default async function AdminLayout({children}:{children:React.ReactNode}){
 await requireSession(["admin"],"/admin");
 return children;
}
