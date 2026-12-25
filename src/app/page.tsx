import Link from "next/link";
import { Leaf, Recycle, Sprout, Truck } from "lucide-react";
import { readCategories, getLeaderboard, getPlatformImpact, searchListings } from "@/lib/queries";
import { formatKg } from "@/lib/format";
import { ListingCardView } from "@/components/listing-card";
import { buttonVariants } from "@/components/ui/button";

export const revalidate = 300;

export default async function HomePage() {
  const [impact, featured, categories, top] = await Promise.all([
    getPlatformImpact(),
    searchListings({ sort: "new", page: 1 }),
    readCategories(),
    getLeaderboard("month", "seller", 3),
  ]);

  return (
    <div className="space-y-8 sm:space-y-10">
      <section className="rounded-2xl bg-gradient-to-br from-primary/15 via-primary/10 to-transparent px-4 py-8 text-center sm:px-6 sm:py-12">
        <h1 className="mx-auto max-w-2xl text-2xl font-bold tracking-tight text-balance sm:text-3xl md:text-4xl">
          Chợ phụ phẩm nông nghiệp – biến phế phẩm thành giá trị
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
          Rơm rạ, trấu, bã cà phê, vỏ trái cây… kết nối trực tiếp nông dân với người cần dùng, đồng thời ước tính lượng CO₂e giảm được.
        </p>
        <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
          <Link href="/browse" className={buttonVariants({ size: "lg" })}>Đi chợ ngay</Link>
          <Link href="/register" className={buttonVariants({ size: "lg", variant: "outline" })}>Đăng ký bán</Link>
        </div>
      </section>

      {!impact ? <p role="alert">Không tải được thống kê. Vui lòng thử lại sau.</p> :
      <section aria-label="Tác động" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { icon: Leaf, label: "CO₂e ước tính giảm", value: `${formatKg(impact.totalCo2e, 0)} kg` },
          { icon: Recycle, label: "Sản phẩm đã giao", value: String(impact.completedItems) },
          { icon: Sprout, label: "Nông dân tham gia", value: String(impact.farmers) },
          { icon: Truck, label: "Người mua", value: String(impact.buyers) },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border p-3 text-center transition duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-4">
            <s.icon className="mx-auto size-6 text-primary" aria-hidden />
            <p className="mt-2 text-2xl font-bold">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </section>}
      <p className="-mt-5 text-center text-xs text-muted-foreground sm:-mt-6">
        Số liệu là ước tính theo hệ số tham khảo. <Link className="underline" href="/phuong-phap-tinh">Xem phương pháp tính</Link>.
      </p>

      {categories === null ? <p role="alert">Không tải được danh mục.</p> : categories.length > 0 && (
        <section
          aria-label="Danh mục"
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:justify-center md:overflow-visible md:px-0"
        >
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/browse?category=${c.id}`}
              className="shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary"
            >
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
        {featured.error ? <p role="alert">Không tải được sản phẩm. Vui lòng thử lại sau.</p> : featured.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có sản phẩm nào.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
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
