"use client";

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: "", text: "" });

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    const { error } = await supabase.from("listings").insert({
      farmer_id: user.id,
      title: title.trim(),
      description: description.trim(),
      price: parseFloat(price),
      unit: unit,
    });

    if (error) {
      setMessage({ type: "error", text: `Đăng bán thất bại: ${error.message}` });
    } else {
      setMessage({ type: "success", text: "Đăng bán thành công!" });
      setTitle("");
      setDescription("");
      setPrice("");
    }
    setLoading(false);
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-6 border rounded-lg shadow-sm">
      <h1 className="text-2xl font-bold mb-6">Đăng bán Nông sản</h1>
      
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="title">Tên nông sản</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="VD: Gạo ST25, Xoài cát Hòa Lộc..." />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="description">Mô tả (Tùy chọn)</Label>
          <Input id="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mô tả chất lượng, nguồn gốc..." />
        </div>

        <div className="flex gap-4">
          <div className="flex flex-col gap-2 flex-1">
            <Label htmlFor="price">Giá bán</Label>
            <Input id="price" type="number" value={price} onChange={(e) => setPrice(e.target.value)} required placeholder="VD: 25000" />
          </div>
          <div className="flex flex-col gap-2 w-24">
            <Label htmlFor="unit">Đơn vị</Label>
            <select 
              id="unit" 
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" 
              value={unit} 
              onChange={(e) => setUnit(e.target.value)}
            >
              <option value="kg">kg</option>
              <option value="tấn">tấn</option>
              <option value="bó">bó</option>
              <option value="trái">trái</option>
            </select>
          </div>
        </div>

        {message.text && (
          <p className={`text-sm ${message.type === "error" ? "text-red-500" : "text-green-500"}`}>
            {message.text}
          </p>
        )}

        <Button type="submit" disabled={loading}>
          {loading ? "Đang xử lý..." : "Đăng bán ngay"}
        </Button>
      </form>
      
      <div className="mt-6 text-center">
        <Button variant="outline" onClick={() => router.push("/dashboard")}>
          Quay lại Dashboard
        </Button>
      </div>
    </div>
  );
}