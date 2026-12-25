import type { Metadata } from "next";
import Link from "next/link";
import { getCategories, getListingCoords, searchListings, PAGE_SIZE } from "@/lib/queries";
import { locateListing } from "@/lib/geo";
import { formatVND } from "@/lib/format";
import { DynamicMap } from "@/components/map/dynamic-map";
import { ListingCardView } from "@/components/listing-card";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Select, Alert } from "@/components/ui/form";

export const metadata: Metadata = {
  title: "Chợ phụ phẩm nông nghiệp",
  description: "Tìm mua rơm rạ, trấu, bã cà phê, phân chuồng và nhiều phụ phẩm nông nghiệp khác trực tiếp từ nông dân.",
};

const MAP_LIMIT = 200;

type SP = { [k: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const num = (v: string | undefined) => {
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export default async function BrowsePage({ searchParams: searchParamsPromise }: { searchParams: Promise<SP> }) {
  const searchParams = await searchParamsPromise;
  const q = one(searchParams.q)?.slice(0, 100) ?? "";
  const category = one(searchParams.category) ?? "";
  const region = one(searchParams.region)?.slice(0, 60) ?? "";
  const min = num(one(searchParams.min));
  const max = num(one(searchParams.max));
  const sortRaw = one(searchParams.sort);
  const sort = sortRaw === "price_asc" || sortRaw === "price_desc" ? sortRaw : "new";
  const isMap = one(searchParams.view) === "map";
  const page = isMap ? 1 : Math.max(1, Math.floor(Number(one(searchParams.page)) || 1));

  const [categories, { items, total, error }] = await Promise.all([
    getCategories(),
    searchListings({ q, category: category || undefined, region, min, max, sort, page, pageSize: isMap ? MAP_LIMIT : undefined }),
  ]);

  const coords = isMap ? await getListingCoords(items.map((i) => i.id)) : new Map();
  const points = isMap
    ? items.flatMap((it) => {
        const loc = locateListing(coords?.get(it.id));
        if (!loc) return [];
        return {
          id: it.id,
          kind: "seller" as const,
          lat: loc.lat,
          lng: loc.lng,
          title: it.title + " · Khu vực gần đúng",
          subtitle: `${formatVND(it.price)} / ${it.unit}${it.region ? ` · ${it.region}` : ""}`,
          href: `/browse/${it.id}`,
        };
      })
    : [];

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number, map = isMap) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (category) u.set("category", category);
    if (region) u.set("region", region);
    if (min !== undefined) u.set("min", String(min));
    if (max !== undefined) u.set("max", String(max));
    if (sort !== "new") u.set("sort", sort);
    if (map) u.set("view", "map");
    else if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return `/browse${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Chợ phụ phẩm nông nghiệp</h1>
          {!error && <p className="text-sm text-muted-foreground">{total} tin đăng phù hợp</p>}
        </div>
        <nav aria-label="Chế độ xem" className="flex gap-2">
          <Link href={qs(1, false)} aria-current={!isMap ? "page" : undefined} className={buttonVariants({ variant: isMap ? "outline" : "default" })}>
            Danh sách
          </Link>
          <Link href={qs(1, true)} aria-current={isMap ? "page" : undefined} className={buttonVariants({ variant: isMap ? "default" : "outline" })}>
            🗺️ Bản đồ
          </Link>
        </nav>
      </div>

      <form method="get" action="/browse" className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-6" role="search">
        {isMap && <input type="hidden" name="view" value="map" />}
        <Input name="q" defaultValue={q} placeholder="Tìm: rơm, bã cà phê..." aria-label="Từ khóa" className="sm:col-span-2 lg:col-span-2" />
        <Select name="category" defaultValue={category} aria-label="Danh mục">
          <option value="">Mọi danh mục</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Input name="region" defaultValue={region} placeholder="Khu vực" aria-label="Khu vực" />
        <div className="flex gap-2">
          <Input name="min" type="number" min={0} defaultValue={min} placeholder="Giá từ" aria-label="Giá thấp nhất" />
          <Input name="max" type="number" min={0} defaultValue={max} placeholder="đến" aria-label="Giá cao nhất" />
        </div>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
          <Select name="sort" defaultValue={sort} aria-label="Sắp xếp">
            <option value="new">Mới nhất</option>
            <option value="price_asc">Giá tăng dần</option>
            <option value="price_desc">Giá giảm dần</option>
          </Select>
          <button type="submit" className={buttonVariants({ size: "lg" })}>Lọc</button>
        </div>
      </form>

      {error && <Alert kind="error">Không tải được danh sách. Vui lòng thử lại sau.</Alert>}

      {!error && !isMap && items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy tin đăng phù hợp"
          hint="Thử bỏ bớt bộ lọc hoặc dùng từ khóa khác."
          action={<Link href="/browse" className={buttonVariants({ variant: "outline" })}>Xóa bộ lọc</Link>}
        />
      ) : isMap ? (
        <div className="space-y-2">
          <div className="h-[70vh] min-h-80 overflow-hidden rounded-xl border">
            <DynamicMap points={points} label="Bản đồ các điểm đăng bán phụ phẩm" />
          </div>
          <p className="text-xs text-muted-foreground">
            {!error && (coords === null ? "Không tải được vị trí. Vui lòng thử lại." :
              <>Có {points.length}/{items.length} tin trong trang này chia sẻ khu vực gần đúng. Xem danh sách để thấy cả tin không có vị trí.</>)}
            {total > MAP_LIMIT && ` Đang hiển thị ${MAP_LIMIT}/${total} tin; hãy lọc để thu hẹp.`}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((it, i) => (
            <li key={it.id} className="min-w-0">
              <ListingCardView item={it} priority={i < 4} />
            </li>
          ))}
        </ul>
      )}

      {!isMap && pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3">
          {page > 1 ? (
            <Link href={qs(page - 1)} className={buttonVariants({ variant: "outline" })}>← Trước</Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">Trang {page} / {pages}</span>
          {page < pages ? (
            <Link href={qs(page + 1)} className={buttonVariants({ variant: "outline" })}>Sau →</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
