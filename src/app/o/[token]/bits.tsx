"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { writeCart } from "@/components/cart";

/** Empties the basket once, after this order is paid. A later visit must not empty a new basket. */
export function ClearCart({ shop, orderId }: { shop: string; orderId: string }) {
  useEffect(() => {
    try {
      if (localStorage.getItem(`done:${orderId}`)) return;
      localStorage.setItem(`done:${orderId}`, "1");
      writeCart(shop, []);
    } catch { /* private mode: nothing was stored */ }
  }, [shop, orderId]);
  return null;
}

export function Countdown({ until }: { until: number }) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const ms = until - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) { clearInterval(t); router.refresh(); }
    };
    const t = setInterval(tick, 1000);
    tick();
    return () => clearInterval(t);
  }, [until, router]);
  if (left == null) return null;
  const s = Math.ceil(left / 1000);
  if (s >= 3600) return <strong>{Math.floor(s / 3600)} h {Math.floor((s % 3600) / 60)} min left to pay.</strong>;
  return <strong className="tabular-nums">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")} left to pay.</strong>;
}

export function StarPicker() {
  const [n, setN] = useState(0);
  return (
    <fieldset>
      <legend className="sr-only">Stars</legend>
      <div className="-ml-1 flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <label key={i} className={`grid size-12 cursor-pointer place-items-center rounded-md text-4xl leading-none has-focus-visible:outline-3 has-focus-visible:outline-[#2f7de1] ${i <= n ? "text-rust" : "text-mist"}`}>
            <input type="radio" name="rating" value={i} className="sr-only" checked={n === i} onChange={() => setN(i)} aria-label={`${i} ${i === 1 ? "star" : "stars"}`} />★
          </label>
        ))}
      </div>
    </fieldset>
  );
}
