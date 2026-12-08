"use client";
export const dynamic = 'force-dynamic';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client"; 
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ProfilePage() {
  const router = useRouter();
  const supabase = createClient();
  
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("");
  const [message, setMessage] = useState({ type: "", text: "" });

  useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }
      const { data } = await supabase.from("users").select("full_name, phone, role").eq("id", user.id).single();
      if (data) {
        setFullName(data.full_name || "");
        setPhone(data.phone || "");
        setRole(data.role || "");
      }
      setLoading(false);
    };
    fetchUser();
  }, [router, supabase]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: "", text: "" });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from("users").update({ full_name: fullName.trim(), phone: phone.trim() }).eq("id", user.id);

    if (error) {
      setMessage({ type: "error", text: `Cập nhật thất bại: ${error.message}` });
    } else {
      setMessage({ type: "success", text: "Cập nhật hồ sơ thành công!" });
    }
    setLoading(false);
  };

  if (loading) return <div className="p-8 text-center">Đang tải...</div>;

  return (
    <div className="max-w-md mx-auto mt-10 p-6 border rounded-lg shadow-sm">
      <h1 className="text-2xl font-bold mb-6">Hồ sơ cá nhân</h1>
      <form onSubmit={handleUpdate} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label>Vai trò</Label>
          <Input value={role === "farmer" ? "Nông dân" : "Người mua"} disabled className="bg-gray-100" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="fullName">Họ và tên</Label>
          <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="phone">Số điện thoại</Label>
          <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {message.text && (
          <p className={`text-sm ${message.type === "error" ? "text-red-500" : "text-green-500"}`}>{message.text}</p>
        )}
        <Button type="submit" disabled={loading}>{loading ? "Đang lưu..." : "Lưu thay đổi"}</Button>
      </form>
      <div className="mt-6 text-center">
        <Button variant="outline" onClick={() => router.push("/dashboard")}>Quay lại Dashboard</Button>
      </div>
    </div>
  );
}