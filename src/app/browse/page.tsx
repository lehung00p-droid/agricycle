import {i18n} from "@/lib/i18n/server";
import {Drawer} from "@/components/ui/dialog";
import {Tabs} from "@/components/ui/data";
import {Grid2X2, Map as MapIcon, Expand, Columns2, SlidersHorizontal, X} from "lucide-react";

import Link from "next/link";
import { getCategories, getListingCoords, searchListings, PAGE_SIZE } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { locateListing } from "@/lib/geo";

import { DynamicMap } from "@/components/map/dynamic-map";
import { ListingCardView } from "@/components/listing-card";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Select, Alert } from "@/components/ui/form";
import { UNITS } from "@/lib/validation";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return {
  title: tr("Chợ phụ phẩm nông nghiệp"),
  description: tr("Tìm mua rơm rạ, trấu, bã cà phê, phân chuồng và nhiều phụ phẩm nông nghiệp khác trực tiếp từ nông dân."),
};}

const MAP_LIMIT = 200;

type SP = { [k: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const num = (v: string | undefined) => {
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export default async function BrowsePage({ searchParams: searchParamsPromise }: { searchParams: Promise<SP> }) {
  const {t:tr,formatVND}=await i18n();

  const searchParams = await searchParamsPromise;
  const q = one(searchParams.q)?.slice(0, 100) ?? "";
  const category = one(searchParams.category) ?? "";
  const region = one(searchParams.region)?.slice(0, 60) ?? "";
  const min = num(one(searchParams.min));
  const max = num(one(searchParams.max));
  const maxMoisture = num(one(searchParams.maxMoisture));
  const desiredQty = num(one(searchParams.desiredQty) ?? one(searchParams.minQty));
  const minStock = num(one(searchParams.minStock));
  const maxMoq = num(one(searchParams.maxMoq));
  const unitFilter = one(searchParams.unit) ?? "";
  const verifiedOnly = one(searchParams.verified) === "1";
  const sortRaw = one(searchParams.sort);
  const sort = sortRaw === "price_asc" || sortRaw === "price_desc" ? sortRaw : "new";
  const isMap = one(searchParams.view) === "map";
  const full = isMap && one(searchParams.full)==="1";
  const page = isMap ? 1 : Math.max(1, Math.floor(Number(one(searchParams.page)) || 1));

  const [categories, { items, total, error }] = await Promise.all([
    getCategories(),
    searchListings({ q, category: category || undefined, region, min, max, maxMoisture, desiredQty, minStock, maxMoq, unit: unitFilter || undefined, verifiedOnly, sort, page, pageSize: isMap ? MAP_LIMIT : undefined }),
  ]);

  const [coords, hubRows] = isMap
    ? await Promise.all([
        getListingCoords(items.map((i) => i.id)),
        (await createClient()).from("collection_hubs").select("id, name, region, area_lat, area_lng, capacity_tons").eq("verified", true).limit(50),
      ])
    : [new Map(), { data: [] as { id: string; name: string; region: string; area_lat: number; area_lng: number; capacity_tons: number | null }[] }];
  const points = isMap
    ? [
        ...items.flatMap((it) => {
          const loc = locateListing(coords?.get(it.id));
          if (!loc) return [];
          return [{
            id: it.id,
            kind: "seller" as const,
            lat: loc.lat,
            lng: loc.lng,
            title: it.title + tr("· Khu vực gần đúng"),
            subtitle: `${formatVND(it.price)} / ${it.unit}${it.region ? ` · ${it.region}` : ""}`,
            href: `/browse/${it.id}`,
          }];
        }),
        ...((hubRows.data ?? []).map((h) => ({
          id: `hub-${h.id}`,
          kind: "hub" as const,
          lat: Number(h.area_lat),
          lng: Number(h.area_lng),
          title: String(h.name),
          subtitle: `${h.region}${h.capacity_tons ? ` · ${h.capacity_tons} t` : ""}`,
          href: "/logistics",
        }))),
      ]
    : [];

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number, map = isMap) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (category) u.set("category", category);
    if (region) u.set("region", region);
    if (min !== undefined) u.set("min", String(min));
    if (max !== undefined) u.set("max", String(max));
    if (maxMoisture !== undefined) u.set("maxMoisture", String(maxMoisture));
    if (desiredQty !== undefined) u.set("desiredQty", String(desiredQty));
    if (minStock !== undefined) u.set("minStock", String(minStock));
    if (maxMoq !== undefined) u.set("maxMoq", String(maxMoq));
    if (unitFilter) u.set("unit", unitFilter);
    if (verifiedOnly) u.set("verified", "1");
    if (sort !== "new") u.set("sort", sort);
    if (map) u.set("view", "map");
    else if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return `/browse${s ? `?${s}` : ""}`;
  };

  const hasAdvancedFilters =
    min !== undefined ||
    max !== undefined ||
    maxMoisture !== undefined ||
    desiredQty !== undefined ||
    minStock !== undefined ||
    maxMoq !== undefined ||
    Boolean(unitFilter) ||
    verifiedOnly;

  const withoutKey = (dropKey: string) => {
    const u = new URLSearchParams();
    if (q && dropKey !== "q") u.set("q", q);
    if (category && dropKey !== "category") u.set("category", category);
    if (region && dropKey !== "region") u.set("region", region);
    if (min !== undefined && dropKey !== "min") u.set("min", String(min));
    if (max !== undefined && dropKey !== "max") u.set("max", String(max));
    if (maxMoisture !== undefined && dropKey !== "maxMoisture") u.set("maxMoisture", String(maxMoisture));
    if (desiredQty !== undefined && dropKey !== "desiredQty") u.set("desiredQty", String(desiredQty));
    if (minStock !== undefined && dropKey !== "minStock") u.set("minStock", String(minStock));
    if (maxMoq !== undefined && dropKey !== "maxMoq") u.set("maxMoq", String(maxMoq));
    if (unitFilter && dropKey !== "unit") u.set("unit", unitFilter);
    if (verifiedOnly && dropKey !== "verified") u.set("verified", "1");
    if (sort !== "new") u.set("sort", sort);
    if (isMap) u.set("view", "map");
    const s = u.toString();
    return `/browse${s ? `?${s}` : ""}`;
  };

  const catName = categories.find((c) => c.id === category)?.name;
  const activeChips: { key: string; label: string }[] = [
    ...(q ? [{ key: "q", label: `${tr("Từ khóa")}: ${q}` }] : []),
    ...(catName ? [{ key: "category", label: catName }] : []),
    ...(region ? [{ key: "region", label: `${tr("Khu vực")}: ${region}` }] : []),
    ...(min !== undefined ? [{ key: "min", label: `${tr("Giá từ")}: ${formatVND(min)}` }] : []),
    ...(max !== undefined ? [{ key: "max", label: `${tr("Giá đến")}: ${formatVND(max)}` }] : []),
    ...(maxMoisture !== undefined ? [{ key: "maxMoisture", label: `${tr("Độ ẩm")} ≤ ${maxMoisture}%` }] : []),
    ...(desiredQty !== undefined ? [{ key: "desiredQty", label: `${tr("Số lượng cần mua")}: ${desiredQty}` }] : []),
    ...(minStock !== undefined ? [{ key: "minStock", label: `${tr("Tồn tối thiểu")}: ${minStock}` }] : []),
    ...(maxMoq !== undefined ? [{ key: "maxMoq", label: `${tr("MOQ tối đa")}: ${maxMoq}` }] : []),
    ...(unitFilter ? [{ key: "unit", label: `${tr("Đơn vị")}: ${unitFilter}` }] : []),
    ...(verifiedOnly ? [{ key: "verified", label: tr("Đã xác minh") }] : []),
  ];

  const filters=(
    <form method="get" action="/browse" className="filter-stack" role="search">
      {isMap && <input type="hidden" name="view" value="map" />}
      <div className="filter-primary-row">
        <Input name="q" defaultValue={q} placeholder={tr("Tìm: rơm, bã cà phê...")} aria-label={tr("Từ khóa")} />
        <Select name="category" defaultValue={category} aria-label={tr("Danh mục")}>
          <option value="">{tr("Mọi danh mục")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Input name="region" defaultValue={region} placeholder={tr("Khu vực")} aria-label={tr("Khu vực")} />
        <Select name="sort" defaultValue={sort} aria-label={tr("Sắp xếp")}>
          <option value="new">{tr("Mới nhất")}</option>
          <option value="price_asc">{tr("Giá tăng dần")}</option>
          <option value="price_desc">{tr("Giá giảm dần")}</option>
        </Select>
        <button type="submit" className={buttonVariants({ size: "lg" })}>{tr("Lọc")}</button>
      </div>
      <details className="filter-advanced" open={hasAdvancedFilters}>
        <summary>
          <SlidersHorizontal className="size-4" aria-hidden />
          {tr("Bộ lọc B2B nâng cao")}
        </summary>
        <div className="filter-bar-advanced">
          <div className="flex gap-2">
            <Input name="min" type="number" min={0} defaultValue={min} placeholder={tr("Giá từ")} aria-label={tr("Giá thấp nhất")} />
            <Input name="max" type="number" min={0} defaultValue={max} placeholder={tr("Giá đến")} aria-label={tr("Giá cao nhất")} />
          </div>
          <div className="flex gap-2">
            <Input name="maxMoisture" type="number" min={0} max={100} defaultValue={maxMoisture} placeholder={tr("Độ ẩm %")} aria-label={tr("Độ ẩm tối đa (%)")} />
            <Input name="desiredQty" type="number" min={1} defaultValue={desiredQty} placeholder={tr("Cần mua")} aria-label={tr("Số lượng cần mua")} />
          </div>
          <div className="flex gap-2">
            <Input name="minStock" type="number" min={1} defaultValue={minStock} placeholder={tr("Tồn tối thiểu")} aria-label={tr("Tồn kho tối thiểu")} />
            <Input name="maxMoq" type="number" min={1} defaultValue={maxMoq} placeholder={tr("MOQ tối đa")} aria-label={tr("MOQ tối đa")} />
          </div>
          <div className="flex gap-2">
            <Select name="unit" defaultValue={unitFilter} aria-label={tr("Đơn vị")}>
              <option value="">{tr("Mọi đơn vị")}</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" name="verified" value="1" defaultChecked={verifiedOnly} />
            {tr("Chỉ nhà cung cấp xác minh")}
          </label>
          <Link href={isMap?"/browse?view=map":"/browse"} className="text-link justify-start">{tr("Xóa bộ lọc")}</Link>
        </div>
      </details>
    </form>
  );
  return (
    <div className="market space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr("Chợ phụ phẩm nông nghiệp")}</h1>
          {!error && <p className="text-sm text-muted-foreground">{total} {tr("tin đăng phù hợp")}</p>}
        </div>
        <Tabs label={tr("Chế độ xem")} tabs={[
           {href:qs(1,false),active:!isMap,title:<><Grid2X2/> {tr("Danh sách")}</>},
           {href:qs(1,true),active:isMap,title:<><MapIcon/> {tr("Bản đồ")}</>}
         ]}/>
      </div>
      <div className="market-filters">{filters}</div>
      <div className="mobile-filters">
       <form method="get" role="search" className="min-w-0 flex-1">
        {isMap&&<input type="hidden" name="view" value="map"/>}
        <Input name="q" defaultValue={q} aria-label={tr("Từ khóa")} placeholder={tr("Tìm phụ phẩm…")}/>
       </form>
       <Drawer title={tr("Bộ lọc")}>{filters}</Drawer>
      </div>

      {activeChips.length > 0 && (
        <div className="active-filter-chips" aria-label={tr("Bộ lọc đang áp dụng")}>
          {activeChips.map((chip) => (
            <Link key={chip.key} href={withoutKey(chip.key)} className="active-filter-chip">
              <span>{chip.label}</span>
              <X className="size-3.5 shrink-0" aria-hidden />
            </Link>
          ))}
          <Link href={isMap ? "/browse?view=map" : "/browse"} className="text-link px-2 text-sm">
            {tr("Xóa tất cả")}
          </Link>
        </div>
      )}

      {error && <Alert kind="error">{tr("Không tải được danh sách. Vui lòng thử lại sau.")}</Alert>}

      {!error && !isMap && items.length === 0 ? (
        <EmptyState
          title={tr("Không tìm thấy tin đăng phù hợp")}
          hint={tr("Thử bỏ bớt bộ lọc hoặc dùng từ khóa khác.")}
          action={<Link href="/browse" className={buttonVariants({ variant: "outline" })}>{tr("Xóa bộ lọc")}</Link>}
        />
      ) : isMap ? (
        <div className={full?"map-full":"market-split"}>
          <div className="map-frame">
            <DynamicMap overview points={points} label={tr("Bản đồ các điểm đăng bán phụ phẩm")} />
            <Link href={full?qs(1,true):qs(1,true)+"&full=1"} className="ac-btn map-expand" aria-label={full?tr("Chia đôi"):tr("Mở rộng bản đồ")}>{full?<Columns2/>:<Expand/>}</Link>
          </div>
          <div className="map-caption">
            {!error && (coords === null ? tr("Không tải được vị trí. Vui lòng thử lại.") :
              <>{tr("Có")} {points.filter((p) => p.kind === "seller").length}/{items.length} {tr("tin trong trang này chia sẻ khu vực gần đúng. Xem danh sách để thấy cả tin không có vị trí.")}{points.some((p) => p.kind === "hub") && <> · +{points.filter((p) => p.kind === "hub").length} {tr("điểm tập kết")}</>}</>)}
            {total>MAP_LIMIT&&<> · {MAP_LIMIT}/{total}</>}
          </div>
          {!full&&<div className="map-results">
            {items.map(item=><ListingCardView key={item.id} item={item}/>)}
            {!error&&!items.length&&<EmptyState title={tr("Không tìm thấy tin đăng phù hợp")} action={<Link className="ac-btn quiet" href="/browse?view=map">{tr("Xóa bộ lọc")}</Link>}/>}
          </div>}
        </div>
      ) : (
        <ul className="product-grid">
          {items.map((it, i) => (
            <li key={it.id} className="min-w-0">
              <ListingCardView item={it} priority={i < 4} />
            </li>
          ))}
        </ul>
      )}

      {!isMap && pages > 1 && (
        <nav aria-label={tr("Phân trang")} className="flex items-center justify-center gap-3">
          {page > 1 ? (
            <Link href={qs(page - 1)} className={buttonVariants({ variant: "outline" })}>{tr("← Trước")}</Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">{tr("Trang")} {page} / {pages}</span>
          {page < pages ? (
            <Link href={qs(page + 1)} className={buttonVariants({ variant: "outline" })}>{tr("Sau →")}</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
