import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareButton } from "@/components/client-bits";
import { ActionForm, Submit } from "@/components/form";
import { LiveOrder } from "@/components/live";
import { PushSwitch } from "@/components/push";
import { Stars, Thumb } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { orderNo, rwf, showPhone, waLink, when } from "@/lib/format";
import { momoDial, showMomo } from "@/lib/momo";
import { orderById, type Order } from "@/lib/orders";
import { pushKey } from "@/lib/push";
import { ClearCart, Countdown, StarPicker } from "./bits";
import { addCustomerPhone, confirmReceived, removeCustomerPhone, review, sayPaid } from "./actions";

export const metadata = { title: "Your order", robots: { index: false } };

function headline(o: Order) {
  if (o.status === "pending_payment" && o.claimed_at) return "Checking your payment";
  switch (o.status) {
    case "pending_payment": return "Pay to confirm your order";
    case "expired": return "This order ran out of time";
    case "paid": return "Paid. We're preparing your order";
    case "on_the_way": return "Your order is on the way";
    case "delivered": return "Did you receive your order?";
    case "received": return "Order received";
    case "cancelled": return "This order was cancelled";
  }
}

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const o = await orderById((await params).token);
  if (!o) notFound();
  const shop = (await getShop(o.shop_id))!;
  // The hold may be over before the clean-up has run.
  if (o.status === "pending_payment" && o.hold_until < Date.now()) o.status = "expired";
  const key = o.status === "pending_payment" ? await pushKey() : null;
  const dial = shop.pay_code ? momoDial(shop.pay_code, o.total) : null;
  const ask = waLink(shop.contact_phone, `Hello, I am asking about order ${orderNo(o.number)}.`);
  const steps: [string, number | null][] = [["Paid", o.paid_at], ["On the way", o.on_the_way_at], ["Delivered", o.delivered_at], ["You confirmed", o.received_at]];
  const canReceive = o.status === "on_the_way" || o.status === "delivered";
  const last = steps.findLastIndex(([, t]) => t);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-ink text-white">
        <div className="mx-auto max-w-xl px-4 pt-3 pb-6">
          <Link href={`/s/${shop.id}`} className="inline-flex min-h-11 items-center font-semibold text-mist">{shop.name}</Link>
          <h1>{headline(o)}</h1>
          <p className="mt-1 text-mist">Order {orderNo(o.number)}, {rwf(o.total)}</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 space-y-7 px-4 py-6">
        {(o.claimed_at || (o.status !== "pending_payment" && o.status !== "expired")) && <ClearCart shop={shop.id} orderId={o.id} />}

        {o.status === "pending_payment" && (
          <section className="space-y-4">
            {o.claimed_at
              ? <div className="rounded-lg bg-good-soft p-4"><h2>Thank you</h2><p className="mt-1">{shop.name} is checking your payment. This page changes by itself when it is confirmed.</p></div>
              : <p>We are keeping your clothes for you. <Countdown until={o.hold_until} /></p>}
            {!o.claimed_at && (shop.pay_code ? (
              <>
                <div className="rounded-lg border border-line p-4">
                  <p>Send <b>{rwf(o.total)}</b> with Mobile Money to</p>
                  <p className="mt-1 text-3xl font-bold select-all">{showMomo(shop.pay_code)}</p>
                  <p className="text-soft">Name: <b className="text-ink">{shop.pay_name}</b></p>
                  {dial && <><a className="btn-main mt-4 w-full" href={`tel:${dial.replace("#", "%23")}`}>Pay with MTN MoMo</a>
                    <p className="hint">Or dial <span className="font-medium text-ink select-all">{dial}</span></p></>}
                </div>
                <ActionForm action={sayPaid.bind(null, o.id)} confirm={`Did you send ${rwf(o.total)}?`}><Submit className={dial ? "btn-line w-full" : "btn-main w-full"}>I have paid</Submit></ActionForm>
              </>
            ) : <p>Ask {shop.name} on WhatsApp how to pay {rwf(o.total)}. They confirm your order when the money arrives.</p>)}
            <PushSwitch name={`order:${o.id}`} publicKey={key!} add={addCustomerPhone.bind(null, o.id)} remove={removeCustomerPhone.bind(null, o.id)}
              onText="We will tell you when it is confirmed.">Get a notification when your payment is confirmed.</PushSwitch>
          </section>
        )}
        {o.status === "expired" && <section><p>The clothes went back on sale because we did not get the payment in time. If you already paid, tell the shop on WhatsApp.</p>
          <Link href={`/s/${shop.id}/cart`} className="btn-main mt-4 w-full">Order again</Link></section>}
        {o.status === "cancelled" && <p>{o.paid_at ? "You paid for this order. Contact the shop about your money." : "You have not been charged."}</p>}

        {o.paid_at && o.status !== "cancelled" && (
          <ol>
            {steps.map(([label, t], i) => (
              <li key={label} className="relative flex gap-3 pb-5 last:pb-0">
                {i < steps.length - 1 && <span aria-hidden className={`absolute top-6 left-[0.6875rem] h-full w-0.5 ${i < last ? "bg-brand" : "bg-line"}`} />}
                <span aria-hidden className={`relative z-1 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 text-sm font-bold ${i <= last ? "border-brand bg-brand text-ink" : "border-line bg-white"}`}>{i <= last ? "✓" : ""}</span>
                <span className={i <= last ? "font-semibold" : "text-soft"}>{label}{t && <span className="block text-sm font-normal text-soft">{when(t)}</span>}</span>
              </li>
            ))}
          </ol>
        )}

        <LiveOrder key={o.status} id={o.id} status={o.status} dest={o.dest} />

        {o.rider && (o.status === "paid" || o.status === "on_the_way") && (
          <section className="flex items-center justify-between gap-3 rounded-lg bg-tint p-4">
            <div><p className="text-soft">Your rider</p><p className="text-lg font-bold">{o.rider.name}</p><p>{showPhone(o.rider.phone)}</p></div>
            <a className="btn-line" href={`tel:+${o.rider.phone}`}>Call</a>
          </section>
        )}

        {canReceive && (
          <section>
            <ActionForm action={confirmReceived.bind(null, o.id)} confirm="Do you have everything you ordered?"><Submit>I received it</Submit></ActionForm>
            <p className="hint">Tap this only when the clothes are in your hands.</p>
          </section>
        )}

        {o.status === "received" && (o.review ? (
          <section className="rounded-lg bg-tint p-4"><h2>Thank you for your review</h2><Stars rating={o.review.rating} />{o.review.comment && <p>{o.review.comment}</p>}</section>
        ) : (
          <section className="rounded-lg bg-tint p-4">
            <h2>How was it?</h2>
            <ActionForm action={review.bind(null, o.id)} className="mt-2 space-y-3">
              <StarPicker />
              <div><label className="label" htmlFor="comment">Tell us more (optional)</label><textarea id="comment" name="comment" rows={3} maxLength={500} className="field" /></div>
              <Submit busy="Sending…">Send review</Submit>
              <p className="hint">Your first name and review may be shown in the shop.</p>
            </ActionForm>
          </section>
        ))}

        <section>
          <h2>Your order</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {o.items.map((i) => (
              <li key={i.variant_id} className="flex items-center gap-3 py-2.5"><Thumb of={i.picture} className="h-16 w-13 rounded" />
                <div className="min-w-0 flex-1"><p className="font-semibold">{i.name}</p><p className="text-soft">{[i.size, i.colour, i.qty > 1 && `Qty ${i.qty}`].filter(Boolean).join(", ")}</p></div>
                <p>{rwf(i.price * i.qty)}</p></li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between text-soft"><span>Delivery</span><span>{rwf(o.delivery_fee)}</span></p>
          <p className="flex justify-between font-bold"><span>Total</span><span>{rwf(o.total)}</span></p>
          <p className="mt-3 text-soft">To {o.customer_name}, {o.address}</p>
        </section>

        <section className="grid gap-2 sm:grid-cols-2">
          <a className="btn-line" href={ask} target="_blank" rel="noopener">Ask the shop on WhatsApp</a>
          {o.paid_at && <ShareButton label="Save this link" text={`My ${shop.name} order ${orderNo(o.number)}:`} url={`${process.env.APP_URL || "http://localhost:3000"}/o/${o.id}`} />}
        </section>
      </main>
    </div>
  );
}
