import Link from "next/link";
import { Leaf, Recycle, Sprout, Truck } from "lucide-react";
import { getCategories, getLeaderboard, getPlatformImpact, searchListings } from "@/lib/queries";
import { formatKg } from "@/lib/format";
import { ListingCardView } from "@/components/listing-card";
import { buttonVariants } from "@/components/ui/button";

export const revalidate = 300;

export default async function HomePage() {
  const [impact, featured, categories, top] = await Promise.all([
    getPlatformImpact(),
    searchListings({ sort: "new", page: 1 }),
    getCategories(),
    getLeaderboard("month", "seller", 3),
  ]);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-primary/10 px-6 py-12 text-center">
        <h1 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight md:text-4xl">
          Chợ phụ phẩm nông nghiệp – biến phế phẩm thành giá trị
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
          Rơm rạ, trấu, bã cà phê, vỏ trái cây… kết nối trực tiếp nông dân với người cần dùng, đồng thời ước tính lượng CO₂e giảm được.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/browse" className={buttonVariants({ size: "lg" })}>Đi chợ ngay</Link>
          <Link href="/register" className={buttonVariants({ size: "lg", variant: "outline" })}>Đăng ký bán</Link>
        </div>
      </section>

      <section aria-label="Tác động" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { icon: Leaf, label: "CO₂e ước tính giảm", value: `${formatKg(impact.totalCo2e, 0)} kg` },
          { icon: Recycle, label: "Sản phẩm đã giao", value: String(impact.completedItems) },
          { icon: Sprout, label: "Nông dân tham gia", value: String(impact.farmers) },
          { icon: Truck, label: "Người mua", value: String(impact.buyers) },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border p-4 text-center">
            <s.icon className="mx-auto size-6 text-primary" aria-hidden />
            <p className="mt-2 text-2xl font-bold">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </section>
      <p className="-mt-6 text-center text-xs text-muted-foreground">
        Số liệu là ước tính theo hệ số tham khảo. <Link className="underline" href="/phuong-phap-tinh">Xem phương pháp tính</Link>.
      </p>

      {categories.length > 0 && (
        <section aria-label="Danh mục" className="flex flex-wrap justify-center gap-2">
          {categories.map((c) => (
            <Link key={c.id} href={`/browse?category=${c.id}`} className="rounded-full border px-4 py-1.5 text-sm hover:bg-muted">
              {c.name}
            </Link>
          ))}
        </section>
      )}

      <section aria-label="Mới đăng">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">Mới đăng</h2>
          <Link href="/browse" className="text-sm text-primary hover:underline">Xem tất cả →</Link>
        </div>
        {featured.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có sản phẩm nào.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {featured.items.slice(0, 8).map((item, i) => (
              <ListingCardView key={item.id} item={item} priority={i < 4} />
            ))}
          </div>
        )}
      </section>

      {top.length > 0 && (
        <section aria-label="Bảng xếp hạng" className="rounded-xl border p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-bold">Nông dân xanh tháng này</h2>
            <Link href="/leaderboard" className="text-sm text-primary hover:underline">Xem bảng xếp hạng →</Link>
          </div>
          <ol className="space-y-1 text-sm">
            {top.map((r) => (
              <li key={r.rnk} className="flex justify-between">
                <span>{r.rnk}. {r.display_name}</span>
                <span className="font-medium text-green-700">{formatKg(r.co2e_kg, 1)} kg CO₂e</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
