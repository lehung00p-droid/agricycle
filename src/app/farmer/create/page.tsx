"use client";
export const dynamic = 'force-dynamic';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function CreateListingPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("kg");
  const [imageFile, setImageFile] = useState<File | null>(null); // State lưu file ảnh

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: "", text: "" });

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    let uploadedImageUrl = null;

    // 1. Nếu có chọn ảnh, tiến hành upload lên Supabase Storage
    if (imageFile) {
      const fileExt = imageFile.name.split('.').pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`; // Tạo tên file độc nhất
      
      const { error: uploadError } = await supabase.storage
        .from("listings")
        .upload(fileName, imageFile);

      if (uploadError) {
        setMessage({ type: "error", text: `Lỗi tải ảnh: ${uploadError.message}` });
        setLoading(false);
        return;
      }

      // Lấy đường dẫn công khai của ảnh
      const { data: publicUrlData } = supabase.storage
        .from("listings")
        .getPublicUrl(fileName);
        
      uploadedImageUrl = publicUrlData.publicUrl;
    }

    // 2. Lưu thông tin sản phẩm vào Database
    const { error } = await supabase.from("listings").insert({
      farmer_id: user.id,
      title: title.trim(),
      description: description.trim(),
      price: parseFloat(price),
      unit: unit,
      image_url: uploadedImageUrl, // Lưu đường dẫn ảnh
    });

    if (error) {
      setMessage({ type: "error", text: `Đăng bán thất bại: ${error.message}` });
    } else {
      setMessage({ type: "success", text: "Đăng bán thành công!" });
      setTitle("");
      setDescription("");
      setPrice("");
      setImageFile(null); // Reset ảnh
    }
    setLoading(false);
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-6 border rounded-lg shadow-sm">
      <h1 className="text-2xl font-bold mb-6">Đăng bán Nông sản</h1>
      
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="title">Tên nông sản</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="VD: Gạo ST25..." />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="description">Mô tả (Tùy chọn)</Label>
          <Input id="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mô tả chất lượng..." />
        </div>

        <div className="flex gap-4">
          <div className="flex flex-col gap-2 flex-1">
            <Label htmlFor="price">Giá bán</Label>
            <Input id="price" type="number" value={price} onChange={(e) => setPrice(e.target.value)} required placeholder="25000" />
          </div>
          <div className="flex flex-col gap-2 w-24">
            <Label htmlFor="unit">Đơn vị</Label>
            <select id="unit" className="flex h-10 w-full rounded-md border px-3 py-2 text-sm" value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="kg">kg</option>
              <option value="tấn">tấn</option>
              <option value="bó">bó</option>
              <option value="trái">trái</option>
            </select>
          </div>
        </div>

        {/* Thêm ô chọn ảnh */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="image">Ảnh sản phẩm (Tùy chọn)</Label>
          <Input 
            id="image" 
            type="file" 
            accept="image/*" 
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                setImageFile(e.target.files[0]);
              }
            }} 
          />
        </div>

        {message.text && (
          <p className={`text-sm ${message.type === "error" ? "text-red-500" : "text-green-500"}`}>{message.text}</p>
        )}

        <Button type="submit" disabled={loading}>{loading ? "Đang xử lý..." : "Đăng bán ngay"}</Button>
      </form>
      
      <div className="mt-6 text-center">
        <Button variant="outline" onClick={() => router.push("/dashboard")}>Quay lại Dashboard</Button>
      </div>
    </div>
  );
}