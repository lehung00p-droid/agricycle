"use client";
export const dynamic = 'force-dynamic';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Role = "farmer" | "buyer";

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createClient();
  
  const [role, setRole] = useState<Role>("farmer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: "", text: "" });

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { 
          data: { 
            full_name: fullName.trim(), 
            phone: phone.trim(), 
            role 
          },
          // Chuyển hướng về trang login sau khi bấm link trong email xác nhận
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (error) {
        setMessage({ type: "error", text: `Đăng ký thất bại: ${error.message}` });
        return;
      }

      // Nếu bật xác nhận email, data.session sẽ là null. 
      // Ta chỉ cần thông báo người dùng vào email check.
      if (data.user) {
        setMessage({ 
          type: "success", 
          text: "Đăng ký thành công! Vui lòng kiểm tra hộp thư email (cả mục Spam) để bấm vào link xác nhận tài khoản." 
        });
        // Xóa trắng form sau khi đăng ký thành công
        setFullName("");
        setPhone("");
        setEmail("");
        setPassword("");
      }
    } catch (err: any) {
      setMessage({ type: "error", text: `Lỗi kết nối: ${err.message || "Vui lòng thử lại sau."}` });
    } finally {
      setLoading(false); // Luôn tắt vòng quay loading
    }
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-6 border rounded-lg shadow-sm bg-white">
      <h1 className="text-2xl font-bold mb-6 text-center">Tạo tài khoản AgriCycle</h1>
      
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label>Bạn là</Label>
          <select 
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" 
            value={role} 
            onChange={(e) => setRole(e.target.value as Role)}
          >
            <option value="farmer">Nông dân (Bán phẩm nông nghiệp)</option>
            <option value="buyer">Xưởng thu mua (Thu mua phẩm)</option>
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="fullName">Họ tên</Label>
          <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="Nguyễn Văn A" />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="phone">Số điện thoại</Label>
          <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="0987654321" />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="email@gmail.com" />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Mật khẩu</Label>
          <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        </div>

        {message.text && (
          <p className={`text-sm font-semibold p-3 rounded-md ${message.type === "error" ? "text-red-600 bg-red-50" : "text-green-700 bg-green-50"}`}>
            {message.text}
          </p>
        )}

        <Button type="submit" disabled={loading} className="mt-2 h-11 text-lg">
          {loading ? "Đang xử lý..." : "Đăng ký"}
        </Button>
      </form>
      
      <div className="mt-6 text-center text-sm text-gray-600">
        Đã có tài khoản? <a href="/login" className="text-green-600 font-semibold hover:underline">Đăng nhập</a>
      </div>
    </div>
  );
}