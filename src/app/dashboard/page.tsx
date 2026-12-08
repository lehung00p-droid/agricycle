"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Leaf, Loader2, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Profile = { name: string; role: string | null };

const ROLE_LABEL: Record<string, string> = {
  farmer: "Nông dân",
  buyer: "Xưởng thu mua",
};

export default function DashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    const supabase = createClient();

    async function load() {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: row } = await supabase
        .from("users")
        .select("full_name, role")
        .eq("id", user.id)
        .maybeSingle();

      setProfile({
        name: row?.full_name ?? user.user_metadata?.full_name ?? user.email ?? "bạn",
        role: row?.role ?? user.user_metadata?.role ?? null,
      });
    }

    load();
  }, [router]);

  async function handleLogout() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-lg text-center">
        <CardHeader className="items-center">
          <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Leaf className="size-6" />
          </div>
          <CardTitle className="text-2xl">Chào mừng đến với AgriCycle</CardTitle>
          <CardDescription className="text-base">
            Xin chào, <span className="font-semibold text-foreground">{profile.name}</span>
            {profile.role && ` (${ROLE_LABEL[profile.role] ?? profile.role})`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button variant="outline" onClick={handleLogout}>
            <LogOut />
            Đăng xuất
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
