"use client";
import {useI18n} from "@/lib/i18n/client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressImage, ImageError } from "@/lib/image-compress";
import { MAX_IMAGES } from "@/lib/validation";
import { Alert } from "@/components/ui/form";

export interface UploadedImage {
  path: string;
  url: string;
}

/** Tải nhiều ảnh lên bucket `listings`, tên file {user_id}/{uuid}.jpg (RLS storage chỉ cho phép đúng thư mục). */
export function ImageUploader({
  userId,
  value,
  onChange,
}: {
  userId: string;
  value: UploadedImage[];
  onChange: (v: UploadedImage[]) => void;
}) {
  const {t:tr}=useI18n();

  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const room = MAX_IMAGES - value.length;
    if (room <= 0) {
      setError(`${tr("Tối đa")} ${MAX_IMAGES} ${tr("ảnh")}.`);
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const added: UploadedImage[] = [];
    try {
      for (const file of Array.from(files).slice(0, room)) {
        const blob = await compressImage(file);
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error: err } = await supabase.storage.from("listings").upload(path, blob, {
          contentType: "image/jpeg",
          cacheControl: "31536000",
        });
        if (err) throw new ImageError(tr("Tải ảnh lên thất bại. Vui lòng thử lại."));
        added.push({ path, url: supabase.storage.from("listings").getPublicUrl(path).data.publicUrl });
      }
      if (files.length > room) setError(`${tr("Chỉ nhận thêm")} ${room} ${tr("ảnh")} (tối đa ${MAX_IMAGES}).`);
    } catch (e) {
      setError(e instanceof ImageError ? e.message : tr("Không thể xử lý ảnh."));
    } finally {
      onChange([...value, ...added]);
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const move = (i: number) => {
    if (i <= 0) return;
    const next = [...value];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={busy || value.length >= MAX_IMAGES}
        onChange={(e) => handleFiles(e.target.files)}
        aria-label={tr("Chọn ảnh sản phẩm")}
      />
      <p className="text-xs text-muted-foreground">
        {tr("Tối đa")} {MAX_IMAGES} {tr("ảnh JPG/PNG/WebP, mỗi ảnh ≤ 5 MB (tự nén). Ảnh đầu tiên là ảnh bìa.")}
      </p>
      {busy && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {tr("Đang xử lý ảnh...")}
        </p>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((img, i) => (
            <li key={img.path} className="relative size-24 overflow-hidden rounded-lg ring-1 ring-foreground/10">
              <Image src={img.url} alt={`${tr("Ảnh")} ${i + 1}`} fill sizes="96px" className="object-cover" unoptimized />
              {i === 0 && <span className="absolute left-1 top-1 rounded bg-primary px-1 text-[10px] text-primary-foreground">{tr("Bìa")}</span>}
              <button
                type="button"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
                aria-label={`${tr("Xóa ảnh")} ${i + 1}`}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white"
              >
                <X className="size-3" />
              </button>
              {i > 0 && (
                <button
                  type="button"
                  onClick={() => move(i)}
                  aria-label={`${tr("Đưa ảnh")} ${i + 1} ${tr("lên trước")}`}
                  className="absolute bottom-1 left-1 rounded-full bg-black/70 p-0.5 text-white"
                >
                  <ArrowLeft className="size-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
