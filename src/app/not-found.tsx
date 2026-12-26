import {i18n} from "@/lib/i18n/server";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default async function NotFound() {
  const {t:tr}=await i18n();

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-bold">{tr("Không tìm thấy trang")}</h1>
      <p className="text-sm text-muted-foreground">{tr("Trang bạn tìm không tồn tại hoặc đã bị gỡ.")}</p>
      <Link href="/browse" className={buttonVariants()}>{tr("Về chợ")}</Link>
    </div>
  );
}
