"use client";
export const dynamic = 'force-dynamic';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input"; // Thêm import Input

type Listing = {
  id: string;
  title: string;
  description: string;
  price: number;
  unit: string;
  image_url: string | null;
  created_at: string;
};

export default function BrowsePage() {
  const router = useRouter();
  const supabase = createClient();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(""); // State lưu từ khóa tìm kiếm

  useEffect(() => {
    const fetchListings = async () => {
      const { data } = await supabase.from("listings").select("*").order("created_at", { ascending: false });
      if (data) setListings(data);
      setLoading(false);
    };
    fetchListings();
  }, [supabase]);

  // Hàm lọc sản phẩm dựa trên từ khóa tìm kiếm
  const filteredListings = listings.filter((item) =>
    item.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) return <div className="p-8 text-center">Đang tải danh sách nông sản...</div>;

  return (
    <div className="max-w-4xl mx-auto mt-10 p-6">
      <h1 className="text-3xl font-bold mb-8 text-center">Chợ Nông Sản</h1>
      
      {/* Thanh tìm kiếm */}
      <div className="mb-8 max-w-md mx-auto">
        <Input
          type="text"
          placeholder="🔍 Tìm kiếm nông sản (VD: gạo, cà phê...)"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-12 text-lg rounded-full px-6 shadow-sm"
        />
      </div>

      {filteredListings.length === 0 ? (
        <p className="text-center text-gray-500 text-lg mt-10">
          {searchQuery ? `Không tìm thấy sản phẩm nào có tên chứa "${searchQuery}".` : "Chưa có nông sản nào được đăng bán."}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredListings.map((item) => (
            <Card 
              key={item.id} 
              className="flex flex-col cursor-pointer hover:shadow-lg transition-shadow overflow-hidden"
              onClick={() => router.push(`/browse/${item.id}`)}
            >
              {item.image_url && (
                <img 
                  src={item.image_url} 
                  alt={item.title} 
                  className="w-full h-48 object-cover"
                />
              )}
              <CardHeader>
                <CardTitle>{item.title}</CardTitle>
                <CardDescription>{item.description || "Không có mô tả"}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto">
                <p className="text-xl font-bold text-green-600">{item.price.toLocaleString("vi-VN")} VNĐ / {item.unit}</p>
                <p className="text-xs text-gray-400 mt-2">Đăng ngày: {new Date(item.created_at).toLocaleDateString("vi-VN")}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}