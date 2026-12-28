import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { Leaf, Plus, PackageCheck, QrCode, Sparkles, Handshake, FileSpreadsheet, Truck, ShieldCheck, ClipboardList, BarChart3, Store, Scale, Layers, CalendarDays, TrendingUp, Calculator } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLeaderboard } from "@/lib/queries";
import { shortId } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import type { OrderStatus } from "@/lib/types";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Tổng quan") };}

/** Mốc đầu ngày/tuần/tháng theo giờ Việt Nam (UTC+7), trả về ISO UTC. */
function vnBoundaries(now = new Date()) {
  const vn = new Date(now.getTime() + 7 * 3600_000);
  const day = Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate());
  const dow = (vn.getUTCDay() + 6) % 7; // thứ Hai = 0
  const toIso = (ms: number) => new Date(ms - 7 * 3600_000).toISOString();
  return {
    today: toIso(day),
    week: toIso(day - dow * 86400_000),
    month: toIso(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1)),
  };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function QuickActions({ items, title }: { title: string; items: { href: string; icon: typeof Leaf; label: string; desc: string }[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="quick-actions-grid">
        {items.map(({ href, icon: Icon, label, desc }) => (
          <Link key={href} href={href} className="quick-action-card">
            <Icon aria-hidden />
            <div>
              <strong>{label}</strong>
              <span>{desc}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function myCarbon(uid: string, party: "buyer" | "seller") {
  const supabase = await createClient();
  const { data } = await supabase.from("carbon_ledger").select("co2e_kg").eq("user_id", uid).eq("party", party);
  return (data ?? []).reduce((s, r) => s + Number(r.co2e_kg), 0);
}

async function myRank(party: "buyer" | "seller") {
  const rows = await getLeaderboard("all", party, 100);
  return rows.find((r) => r.is_me)?.rnk ?? null;
}

export default async function DashboardPage() {
  const {t:tr,formatVND,formatKg,label}=await i18n();

  const session = await requireSession(undefined, "/dashboard");
  const { role, full_name } = session.profile;
  const uid = session.user.id;
  const supabase = await createClient();
  const b = vnBoundaries();

  let body: React.ReactNode;

  if (role === "farmer") {
    const [{ data: done }, { count: pending }, { data: low }, carbon, rank] = await Promise.all([
      supabase.from("order_items").select("price, quantity, completed_at").eq("farmer_id", uid).eq("status", "completed").gte("completed_at", b.month),
      supabase.from("order_items").select("id", { count: "exact", head: true }).eq("farmer_id", uid).eq("status", "pending"),
      supabase.from("listings").select("id, title, stock, unit").eq("farmer_id", uid).eq("status", "active").lte("stock", 5).order("stock").limit(5),
      myCarbon(uid, "seller"),
      myRank("seller"),
    ]);
    const sum = (since: string) =>
      (done ?? []).filter((r) => (r.completed_at as string) >= since).reduce((s, r) => s + Number(r.price) * Number(r.quantity), 0);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={tr("Doanh thu hôm nay")} value={formatVND(sum(b.today))} />
          <Stat label={tr("Doanh thu tuần này")} value={formatVND(sum(b.week))} />
          <Stat label={tr("Doanh thu tháng này")} value={formatVND(sum(b.month))} />
          <Stat label={tr("Đơn chờ xác nhận")} value={String(pending ?? 0)} hint={tr("Cần xử lý")} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Stat label={tr("CO₂e đã giảm (người bán)")} value={`${formatKg(carbon, 1)} kg`} hint={rank ? `${tr("Hạng")} ${rank} ${tr("toàn thời gian")}` : tr("Chưa có hạng")} />
          <Card>
            <CardHeader><CardTitle className="text-base">{tr("Sắp hết hàng")}</CardTitle></CardHeader>
            <CardContent className="text-sm">
              {(low ?? []).length === 0 ? (
                <p className="text-muted-foreground">{tr("Tồn kho ổn định.")}</p>
              ) : (
                <ul className="space-y-1">
                  {(low ?? []).map((l) => (
                    <li key={l.id as string} className="flex justify-between">
                      <Link className="hover:underline" href={`/farmer/listings/${l.id}/edit`}>{l.title as string}</Link>
                      <span className="text-destructive">{tr("còn")} {l.stock as number} {label(String(l.unit as string ?? ""))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
        <QuickActions
          title={tr("Lối tắt cho nông dân")}
          items={[
            { href: "/farmer/create", icon: Plus, label: tr("Đăng bán phụ phẩm"), desc: tr("Tạo tin bán mới kèm thông số B2B và giá sỉ.") },
            { href: "/farmer/orders", icon: PackageCheck, label: tr("Xử lý đơn hàng"), desc: tr("Xác nhận đơn, cập nhật vận đơn và giao hàng.") },
            { href: "/farmer/batches", icon: QrCode, label: tr("Lô hàng & QR"), desc: tr("Tạo hộ chiếu nguyên liệu truy xuất nguồn gốc.") },
            { href: "/ai", icon: Sparkles, label: tr("Trợ lý AI nông nghiệp"), desc: tr("Phân loại phụ phẩm và tạo nháp tin bán.") },
            { href: "/seasons", icon: CalendarDays, label: tr("Bản đồ mùa vụ"), desc: tr("Khai báo sản lượng dự kiến theo tháng thu hoạch.") },
            { href: "/prices", icon: TrendingUp, label: tr("Bảng giá phụ phẩm"), desc: tr("Tham khảo giá chào bán và giá giao dịch thật.") },
            { href: "/economics", icon: Calculator, label: tr("Phân tích hiệu quả kinh tế"), desc: tr("Tính lợi nhuận ròng khi thu gom & bán phụ phẩm.") },
            { href: "/demands", icon: Handshake, label: tr("Xem ai đang cần mua"), desc: tr("Theo dõi nhu cầu thu mua số lượng lớn.") },
            { href: "/carbon", icon: BarChart3, label: tr("Carbon ESG"), desc: tr("Theo dõi CO₂e ước tính và xuất báo cáo.") },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Link href="/farmer/orders" className={buttonVariants()}>{tr("Xử lý đơn hàng")}</Link>
          <Link href="/farmer/create" className={buttonVariants({ variant: "outline" })}>{tr("Đăng nông sản")}</Link>
          <Link href="/farmer/listings" className={buttonVariants({ variant: "outline" })}>{tr("Tin đăng của tôi")}</Link>
        </div>
      </>
    );
  } else if (role === "admin") {
    const count = async (table: string, f?: (q: any) => any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      let q = supabase.from(table).select("id", { count: "exact", head: true });
      if (f) q = f(q);
      return (await q).count ?? 0;
    };
    const [users, listings, orders, reports] = await Promise.all([
      count("users"),
      count("listings", (q) => q.eq("status", "active")),
      count("orders"),
      count("reports", (q) => q.eq("status", "open")),
    ]);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={tr("Người dùng")} value={String(users)} />
          <Stat label={tr("Tin đang bán")} value={String(listings)} />
          <Stat label={tr("Tổng đơn hàng")} value={String(orders)} />
          <Stat label={tr("Báo cáo chờ xử lý")} value={String(reports)} />
        </div>
        <QuickActions
          title={tr("Lối tắt quản trị")}
          items={[
            { href: "/admin", icon: ShieldCheck, label: tr("Vào trang quản trị"), desc: tr("Quản lý người dùng, tin đăng và báo cáo.") },
            { href: "/admin/reconciliation", icon: Scale, label: tr("Đối soát thanh toán"), desc: tr("Kiểm tra hồ sơ lệch tiền và hoàn tiền.") },
            { href: "/admin/system", icon: BarChart3, label: tr("Giám sát hệ thống"), desc: tr("Theo dõi vận hành và lịch sử AI.") },
          ]}
        />
        <Link href="/admin" className={buttonVariants()}>{tr("Vào trang quản trị")}</Link>
      </>
    );
  } else {
    const [{ data: recent }, { count: active }, carbon, rank] = await Promise.all([
      supabase.from("orders").select("id, status, total_amount").eq("buyer_id", uid).order("created_at", { ascending: false }).limit(3),
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("buyer_id", uid).in("status", ["pending", "confirmed", "shipping"]),
      myCarbon(uid, "buyer"),
      myRank("buyer"),
    ]);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label={tr("Đơn đang xử lý")} value={String(active ?? 0)} />
          <Stat label={tr("CO₂e bạn đã giúp giảm")} value={`${formatKg(carbon, 1)} kg`} hint={rank ? `${tr("Hạng")} ${rank} ${tr("toàn thời gian")}` : tr("Chưa có hạng")} />
          <Stat label={tr("Đơn gần đây")} value={String((recent ?? []).length)} />
        </div>
        <QuickActions
          title={tr("Lối tắt cho người mua")}
          items={[
            { href: "/browse", icon: Store, label: tr("Chợ phụ phẩm"), desc: tr("Lọc theo độ ẩm, MOQ và giá sỉ bậc thang.") },
            { href: "/sourcing", icon: Layers, label: tr("Ghép cung cầu & Gom hàng"), desc: tr("Phân bổ nhiều nông hộ và so sánh TCO.") },
            { href: "/seasons", icon: CalendarDays, label: tr("Bản đồ mùa vụ"), desc: tr("Xem nguồn cung hiện có và dự báo mùa vụ.") },
            { href: "/prices", icon: TrendingUp, label: tr("Bảng giá phụ phẩm"), desc: tr("Xem trung vị giá chào bán và giao dịch thật.") },
            { href: "/economics", icon: Calculator, label: tr("Phân tích hiệu quả kinh tế"), desc: tr("Tính mức tiết kiệm so với giá tham chiếu của bạn.") },
            { href: "/demands", icon: Handshake, label: tr("Đăng nhu cầu thu mua"), desc: tr("Tìm nguồn nguyên liệu theo yêu cầu riêng.") },
            { href: "/rfq", icon: FileSpreadsheet, label: tr("Yêu cầu báo giá (RFQ)"), desc: tr("Thương lượng giá sỉ nhiều vòng với nhà cung cấp.") },
            { href: "/logistics", icon: Truck, label: tr("Bản đồ & Logistics"), desc: tr("Tìm điểm tập kết và ước tính cước đường chim bay.") },
            { href: "/profile/orders", icon: ClipboardList, label: tr("Đơn hàng của tôi"), desc: tr("Theo dõi trạng thái giao nhận và đánh giá.") },
            { href: "/carbon", icon: BarChart3, label: tr("Carbon ESG"), desc: tr("Xem CO₂e ước tính giảm và xuất CSV/JSON.") },
          ]}
        />
        <section className="surface space-y-3">
          <div className="split-row">
            <h2 className="text-lg font-semibold">{tr("Đơn gần đây")}</h2>
            <Link href="/profile/orders" className="text-link text-sm">{tr("Xem tất cả")}</Link>
          </div>
          {(recent ?? []).length === 0 ? (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>{tr("Bạn chưa có đơn hàng nào.")}</p>
              <Link href="/browse" className={buttonVariants({ variant: "outline", size: "sm" })}>{tr("Đi chợ nông sản")}</Link>
            </div>
          ) : (
            <div className="grid gap-2">
              {(recent ?? []).map((o) => (
                <Link key={o.id as string} href={`/profile/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 hover:border-primary">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold">#{shortId(String(o.id))}</span>
                    <StatusBadge status={o.status as OrderStatus} />
                  </div>
                  <strong className="text-primary tabular-nums">{formatVND(Number(o.total_amount))}</strong>
                </Link>
              ))}
            </div>
          )}
        </section>
        <div className="flex flex-wrap gap-2">
          <Link href="/browse" className={buttonVariants()}>{tr("Đi chợ nông sản")}</Link>
          <Link href="/profile/orders" className={buttonVariants({ variant: "outline" })}>{tr("Đơn hàng của tôi")}</Link>
          <Link href="/leaderboard" className={buttonVariants({ variant: "outline" })}>{tr("Bảng xếp hạng")}</Link>
        </div>
      </>
    );
  }

  const [{ data: myOrgs }, { data: favs }] = await Promise.all([
    supabase
      .from("organization_members")
      .select("role, organizations(id, slug, name, verification_status)")
      .eq("user_id", uid)
      .eq("status", "active"),
    supabase
      .from("favorite_suppliers")
      .select("id, farmer_id, organization_id, organizations(name, slug)")
      .eq("buyer_id", uid)
      .limit(10),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Leaf className="size-6 text-primary" aria-hidden /> {tr("Xin chào,")} {full_name || tr("bạn")}</h1>
        <p className="text-sm text-muted-foreground">{tr("Tổng quan tài khoản của bạn.")}</p>
      </div>
      {body}

      <section className="surface space-y-3">
        <div className="split-row">
          <h2 className="text-lg font-semibold">{tr("Tổ chức của tôi")}</h2>
          <Link href="/organizations/new" className="ac-btn quiet">{tr("Tạo tổ chức")}</Link>
        </div>
        {(myOrgs ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr("Chưa có tổ chức nào")}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(myOrgs ?? []).map((m) => {
              const o = m.organizations as unknown as { id: string; slug: string; name: string; verification_status: string } | null;
              if (!o) return null;
              return (
                <Link key={o.id} href={`/organizations/${o.slug}`} className="rounded-xl border p-3 hover:border-primary">
                  <p className="font-semibold">{o.name}</p>
                  <p className="text-xs text-muted-foreground">{String(m.role)} · {tr(o.verification_status === "verified" ? "Đã xác minh" : "Chưa xác minh")}</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {(favs ?? []).length > 0 && (
        <section className="surface space-y-2">
          <h2 className="text-lg font-semibold">{tr("Nhà cung cấp yêu thích")}</h2>
          <ul className="space-y-1 text-sm">
            {(favs ?? []).map((f) => {
              const org = f.organizations as unknown as { name: string; slug: string } | null;
              return (
                <li key={f.id as string}>
                  {org ? (
                    <Link href={`/organizations/${org.slug}`} className="text-primary hover:underline">{org.name}</Link>
                  ) : (
                    <span>{(f.farmer_id as string)?.slice(0, 8)}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
