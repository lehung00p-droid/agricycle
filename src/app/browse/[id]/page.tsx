"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const [listing, setListing] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isOwner, setIsOwner] = useState(false); // Trạng thái kiểm tra chủ sở hữu

  useEffect(() => {
    const fetchData = async () => {
      // Lấy thông tin user đang đăng nhập
      const { data: { user } } = await supabase.auth.getUser();

      // Lấy thông tin sản phẩm và người bán
      const { data } = await supabase
        .from("listings")
        .select(`
          *,
          users (
            full_name,
            phone
          )
        `)
        .eq("id", params.id)
        .single();

      if (data) {
        setListing(data);
        // Nếu ID user đang đăng nhập trùng với ID người bán -> Là chủ sở hữu
        if (user && user.id === data.farmer_id) {
          setIsOwner(true);
        }
      }
      setLoading(false);
    };
    fetchData();
  }, [params.id, supabase]);

  const handleDelete = async () => {
    const confirmDelete = confirm("Bạn có chắc chắn muốn xóa sản phẩm này không? Hành động này không thể hoàn tác.");
    if (!confirmDelete) return;

    // Xóa sản phẩm trên Database (RLS đã đảm bảo chỉ chủ sở hữu mới xóa được)
    const { error } = await supabase.from("listings").delete().eq("id", listing.id);

    if (error) {
      alert("Xóa thất bại: " + error.message);
    } else {
      alert("Đã xóa sản phẩm thành công!");
      router.push("/browse"); // Quay về trang chợ
      router.refresh();
    }
  };

  if (loading) return <div className="p-8 text-center">Đang tải chi tiết...</div>;
  if (!listing) return <div className="p-8 text-center text-red-500">Không tìm thấy sản phẩm!</div>;

  return (
    <div className="max-w-2xl mx-auto mt-10 p-6">
      <Card className="overflow-hidden">
        {listing.image_url && (
          <img 
            src={listing.image_url} 
            alt={listing.title} 
            className="w-full h-80 object-cover"
          />
        )}
        <CardHeader>
          <CardTitle className="text-3xl">{listing.title}</CardTitle>
          <CardDescription className="text-lg mt-2">{listing.description || "Không có mô tả"}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6 mt-4">
          
          <div className="bg-green-50 p-4 rounded-lg text-center">
            <p className="text-3xl font-bold text-green-600">
              {listing.price.toLocaleString("vi-VN")} VNĐ / {listing.unit}
            </p>
          </div>

          <div className="border-t pt-4">
            <h3 className="font-semibold text-lg mb-2">Thông tin người bán:</h3>
            <p><strong>Tên:</strong> {listing.users?.full_name} {isOwner && "(Bạn)"}</p>
            <p><strong>Số điện thoại:</strong> {listing.users?.phone || "Chưa cập nhật"}</p>
            <p><strong>Ngày đăng:</strong> {new Date(listing.created_at).toLocaleDateString("vi-VN")}</p>
          </div>

          <div className="flex gap-4 mt-6">
            <Button onClick={() => router.push("/browse")} variant="outline" className="flex-1">
              Quay lại Chợ
            </Button>
            <Button className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
              📞 Gọi cho người bán
            </Button>
          </div>

          {/* Nút Xóa chỉ hiển thị khi là chủ sở hữu */}
          {isOwner && (
            <Button onClick={handleDelete} variant="destructive" className="w-full mt-2">
              🗑️ Xóa sản phẩm này
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}