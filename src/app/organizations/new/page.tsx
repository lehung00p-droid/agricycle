import { requireSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { NewOrgForm } from "./new-org-form";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Tạo tổ chức") };
}

export default async function NewOrganizationPage() {
  await requireSession(undefined, "/organizations/new");
  const { t } = await i18n();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <p className="eyebrow">{t("Hệ sinh thái B2B")}</p>
        <h1>{t("Tạo tổ chức")}</h1>
      </div>
      <NewOrgForm />
    </div>
  );
}
