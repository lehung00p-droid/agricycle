import {i18n} from "@/lib/i18n/server";

import { RegisterForm } from "./register-form";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Đăng ký") };}

export default function RegisterPage() {
  return <RegisterForm />;
}
