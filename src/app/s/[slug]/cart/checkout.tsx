"use client";
import Link from "next/link";
import { useCart, writeCart } from "@/components/cart";
import { LocationField } from "@/components/client-bits";
import { ActionForm, Submit } from "@/components/form";
import { Empty, Thumb } from "@/components/plain";
import { customerFee } from "@/lib/fees";
import { rwf } from "@/lib/format";
import { placeOrder } from "../actions";

export function Checkout({ shop, deliveryFee }: { shop: string; deliveryFee: number }) {
  const cart = useCart(shop);
  if (!cart.length) return <div className="mt-5"><Empty title="Your basket is empty"><Link className="btn-main mt-3" href={`/s/${shop}`}>See the clothes</Link></Empty></div>;
  const subtotal = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = customerFee(subtotal + deliveryFee);
  const setQty = (id: string, qty: number) => writeCart(shop, qty ? cart.map((l) => (l.variantId === id ? { ...l, qty } : l)) : cart.filter((l) => l.variantId !== id));
  return (
    <>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {cart.map((l) => {
          const label = [l.name, l.size, l.colour].filter(Boolean).join(", ");
          return (
            <li key={l.variantId} className="flex gap-3 py-3">
              <Thumb of={l.picture} className="h-24 w-19 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3"><p className="font-semibold">{l.name}</p><p className="shrink-0">{rwf(l.price * l.qty)}</p></div>
                <p className="text-soft">{[l.size, l.colour].filter(Boolean).join(", ")}</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <button type="button" className="chip text-xl" aria-label={l.qty === 1 ? `Remove ${label}` : `One less ${label}`} onClick={() => setQty(l.variantId, l.qty - 1)}>−</button>
                  <span className="min-w-8 text-center font-semibold" aria-live="polite">{l.qty}</span>
                  <button type="button" className="chip text-xl" aria-label={`One more ${label}`} disabled={l.qty >= 20} onClick={() => setQty(l.variantId, l.qty + 1)}>+</button>
                  <button type="button" className="ml-auto min-h-11 px-2 text-soft underline" aria-label={`Remove ${label}`} onClick={() => setQty(l.variantId, 0)}>Remove</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <dl className="mt-3 space-y-1">
        <div className="flex justify-between text-soft"><dt>Clothes</dt><dd>{rwf(subtotal)}</dd></div>
        <div className="flex justify-between text-soft"><dt>Delivery</dt><dd>{rwf(deliveryFee)}</dd></div>
        <div className="flex justify-between text-soft"><dt>Mobile Money fee</dt><dd>{rwf(fee)}</dd></div>
        <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{rwf(subtotal + deliveryFee + fee)}</dd></div>
      </dl>
      <h2 className="mt-8">Where should we deliver?</h2>
      <ActionForm action={placeOrder.bind(null, shop)} className="mt-3 space-y-4">
        <input type="hidden" name="items" value={JSON.stringify(cart.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })))} />
        <div><label className="label" htmlFor="name">Your name</label><input id="name" name="name" autoComplete="name" required className="field" /></div>
        <div><label className="label" htmlFor="phone">Phone number</label><input id="phone" name="phone" type="tel" autoComplete="tel" required className="field" placeholder="078 123 4567" /><p className="hint">The rider calls this number.</p></div>
        <div><label className="label" htmlFor="address">Place</label><input id="address" name="address" autoComplete="street-address" required className="field" placeholder="Kimironko, near the market" /></div>
        <LocationField />
        <div><label className="label" htmlFor="note">Note for the shop (optional)</label><input id="note" name="note" className="field" /></div>
        <Submit busy="Saving your order…">Continue to payment</Submit>
      </ActionForm>
    </>
  );
}
