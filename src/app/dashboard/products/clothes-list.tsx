"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ShareButton } from "@/components/client-bits";
import { Thumb } from "@/components/plain";
import { rwf } from "@/lib/format";
import type { Media } from "@/lib/media";

type Item = { id: string; name: string; price: number; stock: number; hidden: boolean; picture: Media | null };
const KEEP = "clothes-to-share";
const canShare = (p: Item) => p.stock > 0 && !p.hidden;

/**
 * The owner's clothes, with a box to tick on each one that can be shared. A web page can give WhatsApp only one link
 * at a time, so ticked items are shared one after another and each becomes its own status with its photo and link.
 */
export function ClothesList({ shop, site, items }: { shop: string; site: string; items: Item[] }) {
  const [{ ticked, sent }, setPicks] = useState<{ ticked: string[]; sent: string[] }>({ ticked: [], sent: [] });
  // Phones may close this page while WhatsApp is open, so the place in the row is kept.
  useEffect(() => {
    try { const kept = JSON.parse(sessionStorage.getItem(KEEP) ?? ""); if (kept.shop === shop) setPicks({ ticked: kept.ticked, sent: kept.sent }); } catch {}
  }, [shop]);
  function save(ticked: string[], sent: string[]) {
    setPicks({ ticked, sent });
    try { sessionStorage.setItem(KEEP, JSON.stringify({ shop, ticked, sent })); } catch {}
  }
  const free = items.filter(canShare);
  const chosen = free.filter((p) => ticked.includes(p.id));
  const left = chosen.filter((p) => !sent.includes(p.id));
  const next = left[0], done = chosen.length - left.length;
  const last = chosen.find((p) => p.id === sent.at(-1));
  const link = (p: Item) => ({ url: `${site}/s/${shop}/p/${p.id}`, text: `${p.name}, ${rwf(p.price)}. Order here:`,
    onShared: () => save(ticked, [...sent.filter((s) => s !== p.id), p.id]) });
  return (
    <>
      {free.length > 0 && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-soft">Tick the clothes you want to share.</p>
          <button type="button" className="min-h-11 shrink-0 font-semibold underline"
            onClick={() => save(chosen.length ? [] : free.map((p) => p.id), [])}>{chosen.length ? "Clear" : "Tick all"}</button>
        </div>
      )}
      <ul className={`mt-2 divide-y divide-line ${chosen.length ? "pb-36" : ""}`}>
        {items.map((p) => {
          const on = chosen.includes(p);
          return (
            <li key={p.id} className="flex items-center">
              {free.length > 0 && (
                <label className="-ml-2 flex min-h-24 w-12 shrink-0 cursor-pointer items-center justify-center">
                  {canShare(p) && <input type="checkbox" className="size-6 accent-ink" aria-label={`Share ${p.name}`} checked={on}
                    onChange={() => save(on ? ticked.filter((t) => t !== p.id) : [...ticked, p.id], sent.filter((s) => s !== p.id))} />}
                </label>
              )}
              <Link href={`/dashboard/products/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3">
                <Thumb of={p.picture} className="h-20 w-16 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.name}</p>
                  <p>{rwf(p.price)}</p>
                  <p className={p.stock === 0 ? "font-semibold text-alert" : "text-soft"}>{p.stock === 0 ? "Sold out" : `${p.stock} in stock`}{p.hidden ? ", hidden" : ""}</p>
                  {on && sent.includes(p.id) && <p className="font-semibold text-good">✓ Shared</p>}
                </div>
                <span aria-hidden className="text-xl text-soft">›</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white">
          <div className="mx-auto max-w-2xl px-4 py-3">
            <div className="flex items-center justify-between gap-3" aria-live="polite">
              <p className="min-w-0"><b>{done ? `${done} of ${chosen.length} shared.` : `${chosen.length} ticked.`}</b>{" "}
                <span className="text-soft">{!next ? "All done." : done ? `Next: ${next.name}` : chosen.length > 1 ? "Each one becomes its own status." : ""}</span></p>
              {last && <ShareButton {...link(last)} label="Repeat last" className="-my-2 min-h-11 shrink-0 text-soft underline" />}
            </div>
            {next
              ? <ShareButton {...link(next)} className="btn-main mt-2 w-full"
                  label={chosen.length === 1 ? "Share on WhatsApp" : done ? `Share next (${done + 1} of ${chosen.length})` : `Share on WhatsApp (1 of ${chosen.length})`} />
              : <button type="button" className="btn-line mt-2 w-full" onClick={() => save([], [])}>Finish</button>}
          </div>
        </div>
      )}
    </>
  );
}
