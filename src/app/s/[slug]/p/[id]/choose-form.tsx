"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCart, writeCart } from "@/components/cart";
import type { Media } from "@/lib/media";
import type { Variant } from "@/lib/products";

export function ChooseForm({ shop, product, variants }: {
  shop: string; product: { id: string; name: string; price: number; picture: Media | null }; variants: Variant[];
}) {
  const router = useRouter();
  const cart = useCart(shop);
  const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))];
  const colours = [...new Set(variants.map((v) => v.colour).filter(Boolean))];
  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : "");
  const [colour, setColour] = useState(colours.length === 1 ? colours[0] : "");
  const [msg, setMsg] = useState("");
  const [added, setAdded] = useState(false);
  const soldOut = variants.every((v) => v.qty === 0);
  const pick = variants.find((v) => v.size === size && v.colour === colour);
  const inCart = cart.find((l) => l.variantId === pick?.id)?.qty ?? 0;

  function add(then?: "basket") {
    if (sizes.length && !size) return setMsg("Choose a size first.");
    if (colours.length && !colour) return setMsg("Choose a colour first.");
    if (!pick || pick.qty === 0) return setMsg("That size and colour is sold out.");
    // "Order now" on something already in the basket just goes to the basket.
    if (!(then && inCart)) {
      if (inCart >= pick.qty) return setMsg(`Only ${pick.qty} left, and ${pick.qty === 1 ? "it is" : "they are"} already in your basket.`);
      const line = { productId: product.id, variantId: pick.id, name: product.name, size, colour, price: product.price, picture: product.picture, qty: inCart + 1 };
      writeCart(shop, inCart ? cart.map((l) => (l.variantId === pick.id ? line : l)) : [...cart, line]);
    }
    setMsg("");
    if (then) router.push(`/s/${shop}/cart`); else setAdded(true);
  }
  if (soldOut) return <p className="mt-5 rounded-md bg-tint px-4 py-3 font-semibold">Sold out</p>;

  const group = (legend: string, options: string[], value: string, set: (v: string) => void, left: (o: string) => boolean) => options.length > 0 && (
    <fieldset className="mt-5">
      <legend className="label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const ok = left(o);
          return (
            <label key={o} className={`chip has-focus-visible:outline-3 has-focus-visible:outline-[#2f7de1] ${value === o ? "border-ink bg-ink text-white" : ok ? "" : "border-line text-soft line-through"}`}>
              <input type="radio" className="sr-only" name={legend} value={o} checked={value === o} disabled={!ok}
                onChange={() => { set(o); setMsg(""); setAdded(false); }} />{o}{!ok && <span className="sr-only"> (sold out)</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
  return (
    <div>
      {group("Size", sizes, size, setSize, (s) => variants.some((v) => v.size === s && (!colour || v.colour === colour) && v.qty > 0))}
      {group("Colour", colours, colour, setColour, (c) => variants.some((v) => v.colour === c && (!size || v.size === size) && v.qty > 0))}
      {pick && pick.qty > 0 && pick.qty <= 3 && <p className="mt-3 font-semibold text-rust">{pick.qty === 1 ? "Only 1 left" : `Only ${pick.qty} left`}</p>}
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-main" onClick={() => add("basket")}>Order now</button>
        <button type="button" className="btn-line" onClick={() => add()}>Add to basket</button>
      </div>
      <div aria-live="polite">
        {msg && <p className="mt-3 rounded-md bg-alert-soft px-4 py-3 font-medium text-alert">{msg}</p>}
        {added && !msg && <p className="mt-3 rounded-md bg-good-soft px-4 py-3 font-medium text-good">Added. <Link className="underline" href={`/s/${shop}/cart`}>Go to basket</Link></p>}
      </div>
    </div>
  );
}
