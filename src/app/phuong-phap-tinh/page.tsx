import {i18n} from "@/lib/i18n/server";

import { readCategories } from "@/lib/queries";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Phương pháp tính CO₂e"), description: tr("Cách AgriCycle ước tính lượng phát thải giảm được.") };}
export const revalidate = 3600;

export default async function MethodologyPage() {
  const {t:tr}=await i18n();

  const categories = await readCategories();
  return (
    <article className="prose mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{tr("Phương pháp tính CO₂e")}</h1>
      <p>
        {tr("Khi một sản phẩm được giao thành công, hệ thống ước tính lượng khí nhà kính được tránh phát thải nhờ tái sử dụng phụ phẩm thay vì đốt bỏ hoặc để phân hủy ngoài trời.")}
      </p>
      <h2 className="text-lg font-semibold">{tr("Công thức")}</h2>
      <p className="rounded-lg bg-muted p-3 font-mono text-sm">{tr("CO₂e (kg) = khối lượng (kg) × hệ số của danh mục (kg CO₂e / kg)")}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>{tr("Khối lượng = số lượng × quy đổi đơn vị của danh mục (ví dụ 1 tấn = 1000 kg; 1 bó cành xoài ≈ 10 kg).")}</li>
        <li>{tr("Chỉ tính khi sản phẩm ở trạng thái")} <strong>{tr("Hoàn thành")}</strong>{tr(". Hủy sau đó sẽ được trừ lại.")}</li>
        <li>{tr("Người mua và người bán cùng được ghi nhận lượng CO₂e của giao dịch.")}</li>
        <li>{tr("Giao dịch tự mua của chính mình bị loại; mỗi cặp mua–bán tính tối đa một số đơn mỗi ngày để hạn chế gian lận.")}</li>
      </ul>
      <h2 className="text-lg font-semibold">{tr("Hệ số hiện dùng")}</h2>
      {categories === null ? <p role="alert">{tr("Không tải được hệ số. Vui lòng thử lại sau.")}</p> :
        !categories.length ? <p>{tr("Chưa có hệ số được công bố.")}</p> :
      <table className="w-full text-sm">
        <thead><tr className="border-b text-left"><th className="py-1">{tr("Danh mục")}</th><th className="py-1">{tr("kg CO₂e / kg")}</th></tr></thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.id} className="border-b"><td className="py-1">{c.name}</td><td className="py-1">{Number(c.co2e_factor_kg_per_kg).toFixed(2)}</td></tr>
          ))}
        </tbody>
      </table>}
      <h2 className="text-lg font-semibold">{tr("Phát thải vận chuyển, điều chỉnh & chống ghi nhận trùng")}</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>{tr("Chỉ số trên toàn nền tảng dùng tên gọi thống nhất: CO₂e giảm phát thải ước tính (trừ phần hoàn hủy, chỉ đếm 1 chiều người bán).")}</li>
        <li>{tr("Phát thải vận chuyển ước tính = (khối lượng / 1.000) × cự ly vận đơn (km) × 0,12 kg CO₂e/tấn-km (chỉ tính khi hạng mục hoàn thành có cự ly vận đơn thực tế được lưu).")}</li>
        <li>{tr("Cơ sở dữ liệu khóa duy nhất theo (order_item_id, party, kind) để chống ghi nhận trùng lặp.")}</li>
        <li>{tr("Mọi điều chỉnh thủ công do quản trị viên ghi nhận đều lưu trong sổ chỉ-thêm (append-only) kèm lý do và mã bằng chứng giao nhận.")}</li>
      </ul>
      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <strong>{tr("Lưu ý:")}</strong> {tr("các hệ số trên là giá trị tham khảo, chưa phải kết quả kiểm định khoa học. Con số chỉ mang tính ước tính để khuyến khích hành vi xanh, không dùng làm chứng nhận tín chỉ carbon.")}
      </p>
    </article>
  );
}
