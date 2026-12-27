"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Media } from "@/lib/media";

export type CartLine = { productId: string; variantId: string; name: string; size: string; colour: string; price: number; qty: number; picture: Media | null };

const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();
const seen = new Map<string, { raw: string | null; lines: CartLine[] }>();
const key = (shop: string) => `cart:${shop}`;

function read(shop: string): CartLine[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(key(shop)); } catch { return seen.get(shop)?.lines ?? EMPTY; }
  const old = seen.get(shop);
  if (old && old.raw === raw) return old.lines;
  let lines = EMPTY;
  try { lines = raw ? JSON.parse(raw) : EMPTY; } catch { /* damaged: start empty */ }
  seen.set(shop, { raw, lines });
  return lines;
}
export function writeCart(shop: string, lines: CartLine[]) {
  const raw = JSON.stringify(lines);
  seen.set(shop, { raw, lines });
  try { localStorage.setItem(key(shop), raw); } catch { /* private mode: kept until the page closes */ }
  listeners.forEach((f) => f());
}
/** The basket is kept on the customer's phone. Prices are checked again by the server. */
export function useCart(shop: string) {
  return useSyncExternalStore(
    (f) => { listeners.add(f); addEventListener("storage", f); return () => { listeners.delete(f); removeEventListener("storage", f); }; },
    () => read(shop), () => EMPTY);
}

export function CartLink({ shop }: { shop: string }) {
  const n = useCart(shop).reduce((s, l) => s + l.qty, 0);
  return (
    <Link href={`/s/${shop}/cart`} className="inline-flex min-h-11 items-center gap-2 font-semibold">
      Basket <span className={`min-w-6 rounded-full px-1.5 text-center text-sm leading-6 ${n ? "bg-brand text-ink" : "bg-white/15"}`}>{n}</span>
    </Link>
  );
}
