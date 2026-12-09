import { STATUS_CLASS, STATUS_LABEL } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/lib/types";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const s = status as OrderStatus;
  return (
    <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-medium", STATUS_CLASS[s] ?? "bg-gray-100 text-gray-800", className)}>
      {STATUS_LABEL[s] ?? status}
    </span>
  );
}
