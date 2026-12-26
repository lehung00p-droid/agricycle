"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState } from "react";
import { Wheat } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export function ImageGallery({ images, title }: { images: string[]; title: string }) {
  const {t:tr}=useI18n();

  const [active, setActive] = useState(0);
  if (images.length === 0) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-muted text-6xl" aria-hidden><Wheat size={48}/></div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted">
        <Image src={images[active]} alt={`${title} – ${tr("ảnh")} ${active + 1}`} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" priority />
      </div>
      {images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto">
          {images.map((src, i) => (
            <li key={src}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`${tr("Xem ảnh")} ${i + 1}`}
                aria-current={i === active}
                className={cn("relative block size-16 overflow-hidden rounded-lg ring-2", i === active ? "ring-primary" : "ring-transparent")}
              >
                <Image src={src} alt="" fill sizes="64px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
