import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { LiveOrder } from "@/components/live";
import { Back, Stars, StatusTag, Thumb } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { ago, mapsLink, orderNo, rwf, showPhone, waLink, when } from "@/lib/format";
import { isLate, orderByNumber } from "@/lib/orders";
import { listRiders } from "@/lib/riders";
import { alertFor } from "@/lib/whatsapp";
import { cancel, giveToRider, setDelivered, setOnTheWay, setPaid } from "../../actions";

export default async function OrderPage({ params }: { params: Promise<{ number: string }> }) {
  const { shop } = await requireOwner();
  const number = Number((await params).number);
  const o = await orderByNumber(shop.id, number);
  if (!o) notFound();
  const [riders, alert] = await Promise.all([listRiders(shop.id), alertFor(o.id)]);
  const base = process.env.APP_URL || "http://localhost:3000";
  const trackUrl = `${base}/o/${o.id}`;
  const review = o.review;
  const open = o.status === "paid" || o.status === "on_the_way";
  const riderText = o.rider && `Hello ${o.rider.name}, delivery ${orderNo(o.number)} for ${shop.name}.\nTo: ${o.customer_name}, ${showPhone(o.customer_phone)}, ${o.address}\nOpen this link, tap Start trip, and keep it open: ${base}/r/${o.rider_token}`;
  const customerText = `Hello ${o.customer_name}, this is ${shop.name}. Follow your order ${orderNo(o.number)} here, and confirm when you receive it: ${trackUrl}`;

  const steps: [string, number | null][] = [
    ["Ordered", o.created_at], ["Paid", o.paid_at], ["On the way", o.on_the_way_at], ["Delivered", o.delivered_at],
    ["Customer confirmed", o.received_at], ["Cancelled", o.cancelled_at],
  ];

  return (
    <div className="space-y-5">
      <div>
        <Back href="/dashboard">To deliver</Back>
        <div className="flex items-start justify-between gap-3"><h1>Order {orderNo(o.number)}</h1><StatusTag status={o.status} /></div>
        {isLate(o, shop) && <p className="mt-1 font-semibold text-alert">Late. Paid {ago(o.paid_at!)}.</p>}
        {o.stock_problem && open && (
          <p className="mt-2 rounded-md bg-alert-soft px-4 py-3 text-alert">This was paid after the 15 minutes ran out, and the item had already sold. Call the customer to offer another one or send the money back.</p>
        )}
        {!!o.paid_extra && (
          <p className="mt-2 rounded-md bg-alert-soft px-4 py-3 text-alert">The customer paid twice. Send {rwf(o.paid_extra)} back to them.</p>
        )}
      </div>

      <section className="rounded-lg bg-tint p-4">
        <h2>{o.customer_name}</h2>
        <p>{showPhone(o.customer_phone)}</p>
        <p>{o.address}</p>
        {o.note && <p className="mt-2 border-t border-line pt-2">Note: {o.note}</p>}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <a className="btn-line btn-small" href={`tel:+${o.customer_phone}`}>Call</a>
          <a className="btn-line btn-small" href={waLink(o.customer_phone, customerText)} target="_blank" rel="noopener">WhatsApp</a>
          <a className="btn-line btn-small" href={mapsLink(o)} target="_blank" rel="noopener">Map</a>
        </div>
        <p className="hint">The WhatsApp button writes a message with the customer&apos;s tracking link.</p>
      </section>

      <LiveOrder key={o.status} id={o.id} status={o.status} dest={o.dest} request={null} />

      {o.status === "pending_payment" || o.status === "expired" ? (
        <ActionForm action={setPaid.bind(null, o.number)} confirm={`Did you receive ${rwf(o.total)} for this order?`}>
          <Submit>I received the money</Submit>
        </ActionForm>
      ) : null}

      {open && (
        <section>
          <h2>Delivery</h2>
          {o.rider && (
            <div className="mt-2 rounded-lg border border-line p-4">
              <p><span className="font-semibold">{o.rider.name}</span>, {showPhone(o.rider.phone)}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a className="btn-main btn-small" href={waLink(o.rider.phone, riderText!)} target="_blank" rel="noopener">Send link</a>
                <a className="btn-line btn-small" href={`tel:+${o.rider.phone}`}>Call rider</a>
              </div>
              <p className="hint">The link opens the rider&apos;s delivery page on WhatsApp. No login needed.</p>
            </div>
          )}
          {riders.length === 0 ? (
            <Link href="/dashboard/riders" className="btn-line mt-3 w-full">Add a rider</Link>
          ) : (
            <details open={!o.rider} className="mt-3">
              <summary className={o.rider ? "min-h-11 content-center font-medium underline" : "sr-only"}>Give it to another rider</summary>
              <ActionForm action={giveToRider.bind(null, o.number)} className="flex flex-wrap gap-2">
                <select name="rider" aria-label="Rider" required defaultValue="" className="field min-w-40 flex-1">
                  <option value="" disabled>Choose a rider</option>
                  {riders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <Submit className="btn-main">Give to rider</Submit>
              </ActionForm>
            </details>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {o.status === "paid" && <ActionForm action={setOnTheWay.bind(null, o.number)}><Submit className="btn-line w-full">On the way</Submit></ActionForm>}
            <ActionForm action={setDelivered.bind(null, o.number)} className={o.status === "paid" ? "" : "col-span-2"}><Submit className="btn-line w-full">Delivered</Submit></ActionForm>
          </div>
          <p className="hint">Use these two if the rider does not have a smartphone.</p>
        </section>
      )}

      <section>
        <h2>Items</h2>
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {o.items.map((i) => (
            <li key={i.variant_id} className="flex items-center gap-3 py-2.5">
              <Thumb of={i.picture} className="h-16 w-13 rounded-md" />
              <div className="min-w-0 flex-1"><p className="font-medium">{i.name}</p>
                <p className="text-soft">{[i.size, i.colour, `Qty ${i.qty}`].filter(Boolean).join(", ")}</p></div>
              <p>{rwf(i.price * i.qty)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between text-soft"><span>Delivery</span><span>{rwf(o.delivery_fee)}</span></p>
        {!!o.pay_fee && <p className="flex justify-between text-soft"><span>Mobile Money fee</span><span>{rwf(o.pay_fee)}</span></p>}
        <p className="flex justify-between font-semibold"><span>Total</span><span>{rwf(o.total)}</span></p>
      </section>

      {review && <section className="rounded-lg bg-tint p-4"><h2>Review</h2><Stars rating={review.rating} />{review.comment && <p>{review.comment}</p>}</section>}

      <section>
        <h2>History</h2>
        <ul className="mt-1">{steps.filter(([, t]) => t).map(([l, t]) => <li key={l} className="flex justify-between py-1"><span>{l}</span><span className="text-soft">{when(t!)}</span></li>)}</ul>
        {o.payment_ref && <p className="text-soft">Payment: {o.payment_ref}</p>}
        {alert && <p className={alert.status === "failed" ? "text-alert" : "text-soft"}>
          WhatsApp alert: {{ sent: "sent", pending: "trying to send", failed: `failed (${alert.error})`, not_connected: "not sent, WhatsApp is not connected yet" }[alert.status]}</p>}
      </section>

      {(open || o.status === "pending_payment") && (
        <ActionForm action={cancel.bind(null, o.number)}
          confirm={o.paid_at ? `Cancel this order? The clothes go back on sale. You must return ${rwf(o.total)} to the customer yourself.` : "Cancel this order? The clothes go back on sale."}>
          <Submit className="btn-danger w-full">Cancel order</Submit>
        </ActionForm>
      )}
    </div>
  );
}
