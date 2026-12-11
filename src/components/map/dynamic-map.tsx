"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/form";

/** Leaflet cần `window` nên chỉ tải ở trình duyệt. */
export const DynamicMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />,
});
