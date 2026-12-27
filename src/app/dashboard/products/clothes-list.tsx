"use client";
import Link from "next/link";
import { useState } from "react";
import { ShareButton } from "@/components/client-bits";
import { Thumb } from "@/components/plain";
import { rwf } from "@/lib/format";
import { collageUrl, type Media } from "@/lib/media";
import { MAX_PICKS, picksPath } from "@/lib/picks";

type Item = { id: string; name: string; price: number; stock: number; hidden: boolean; picture: Media | null };
const NAMED = 5;
const canShare = (p: Item) => p.stock > 0 && !p.hidden;

/** The owner's clothes, with a box to tick on each one that can be shared. Several ticked items share one link. */
export function ClothesList({ shop, site, items }: { shop: string; site: string; items: Item[] }) {
  const [ticked, setTicked] = useState<string[]>([]);
  const free = items.filter(canShare);
  const chosen = free.filter((p) => ticked.includes(p.id));
  const full = chosen.length >= MAX_PICKS;
  const lines = chosen.slice(0, NAMED).map((p) => `${p.name}, ${rwf(p.price)}`);
  if (chosen.length > NAMED) lines.push(`and ${chosen.length - NAMED} more`);
  return (
    <>
      {free.length > 0 && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-soft">Tick the clothes you want to share together.</p>
          <button type="button" className="min-h-11 shrink-0 font-semibold underline"
            onClick={() => setTicked(chosen.length ? [] : free.slice(0, MAX_PICKS).map((p) => p.id))}>{chosen.length ? "Clear" : "Tick all"}</button>
        </div>
      )}
      <ul className={`mt-2 divide-y divide-line ${chosen.length ? "pb-24" : ""}`}>
        {items.map((p) => {
          const on = chosen.includes(p);
          return (
            <li key={p.id} className="flex items-center">
              {free.length > 0 && (
                <label className="-ml-2 flex min-h-24 w-12 shrink-0 cursor-pointer items-center justify-center">
                  {canShare(p) && <input type="checkbox" className="size-6 accent-ink" aria-label={`Share ${p.name}`} checked={on} disabled={full && !on}
                    onChange={() => setTicked(on ? ticked.filter((t) => t !== p.id) : [...ticked, p.id])} />}
                </label>
              )}
              <Link href={`/dashboard/products/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3">
                <Thumb of={p.picture} className="h-20 w-16 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.name}</p>
                  <p>{rwf(p.price)}</p>
                  <p className={p.stock === 0 ? "font-semibold text-alert" : "text-soft"}>{p.stock === 0 ? "Sold out" : `${p.stock} in stock`}{p.hidden ? ", hidden" : ""}</p>
                </div>
                <span aria-hidden className="text-xl text-soft">›</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
            <p className="shrink-0 font-semibold" aria-live="polite">{chosen.length} ticked{full ? " (the most)" : ""}</p>
            <ShareButton className="btn-main flex-1" url={site + picksPath(shop, chosen.map((p) => p.id))} text={`${lines.join("\n")}\nOrder here:`}
              // Cloudinary makes the joined picture on first use, so ask for it before WhatsApp does.
              onShare={() => { const pic = collageUrl(chosen.flatMap((p) => p.picture ?? [])); if (pic) new Image().src = pic; }} />
          </div>
        </div>
      )}
    </>
  );
}
