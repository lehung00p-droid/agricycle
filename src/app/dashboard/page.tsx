"use client";
export const dynamic = 'force-dynamic';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [userInfo, setUserInfo] = useState({ fullName: "", role: "" });

  useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data } = await supabase
        .from("users")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

      if (data) {
        setUserInfo({ fullName: data.full_name, role: data.role });
      }
      setLoading(false);
    };
    fetchUser();
  }, [router, supabase]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) return <div className="p-8 text-center">Đang tải...</div>;

  const isFarmer = userInfo.role === "farmer";

  return (
    <div className="max-w-2xl mx-auto mt-16 p-6">
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-3xl">Chào mừng trở lại, {userInfo.fullName}!</CardTitle>
          <CardDescription className="text-lg">
            Bạn đang đăng nhập với vai trò: <strong>{isFarmer ? "Nông dân" : "Người mua"}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 mt-6">
          
          {/* Các nút dành chung cho cả 2 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button onClick={() => router.push("/browse")} className="h-16 text-lg" variant="outline">
              🌾 Đi chợ Nông sản
            </Button>
            <Button onClick={() => router.push("/profile")} className="h-16 text-lg" variant="outline">
              👤 Hồ sơ cá nhân
            </Button>
          </div>

          {/* Nút chỉ hiện cho Nông dân */}
          {isFarmer && (
            <Button onClick={() => router.push("/farmer/create")} className="h-16 text-lg bg-green-600 hover:bg-green-700 text-white mt-2">
              ➕ Đăng bán Nông sản mới
            </Button>
          )}

          <Button onClick={handleLogout} variant="destructive" className="mt-8">
            Đăng xuất
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}