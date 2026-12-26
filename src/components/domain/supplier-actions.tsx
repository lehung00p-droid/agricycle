"use client";

import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { toggleFavoriteSupplier } from "@/modules/organizations/actions";

export function FavoriteSupplierButton({
  farmerId,
  organizationId,
  initialFavorited,
}: {
  farmerId?: string;
  organizationId?: string;
  initialFavorited: boolean;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [favorited, setFavorited] = useState(initialFavorited);
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      className="ac-btn quiet"
      disabled={pending}
      aria-pressed={favorited}
      onClick={() =>
        start(async () => {
          const res = await toggleFavoriteSupplier({ farmerId, organizationId });
          if (!res.ok) {
            toast(res.error);
            return;
          }
          setFavorited(res.data!.favorited);
          toast(res.data!.favorited ? t("Đã lưu nhà cung cấp yêu thích.") : t("Đã bỏ yêu thích."));
        })
      }
    >
      <Heart className={favorited ? "fill-current text-destructive" : ""} aria-hidden />
      {favorited ? t("Đã yêu thích") : t("Yêu thích")}
    </button>
  );
}
