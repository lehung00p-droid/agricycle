import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-bold">Không tìm thấy trang</h1>
      <p className="text-sm text-muted-foreground">Trang bạn tìm không tồn tại hoặc đã bị gỡ.</p>
      <Link href="/browse" className={buttonVariants()}>Về chợ</Link>
    </div>
  );
}
