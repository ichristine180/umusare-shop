import type { ReactNode } from "react";
import { thumbUrl, type Media } from "@/lib/media";

export function Thumb({ of, className = "" }: { of: Media | null | undefined; className?: string }) {
  const src = thumbUrl(of);
  return src
    ? <img src={src} alt="" loading="lazy" className={`bg-tint object-cover ${className}`} />
    : <span className={`block bg-good-soft ${className}`} />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg bg-tint px-6 py-10 text-center">
      <h2>{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-sm text-soft">{children}</div>}
    </div>
  );
}
