import {i18n} from "@/lib/i18n/server";

import { Suspense } from "react";
import { LoginForm } from "./login-form";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Đăng nhập") };}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
