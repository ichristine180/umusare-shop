import Link from "next/link";
import type { ReactNode } from "react";
import { PushSwitch } from "@/components/push";
import { Empty } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { matchesOrder } from "@/lib/format";
import { isLate, openOrders, type Order } from "@/lib/orders";
import { listProducts } from "@/lib/products";
import { pushKey } from "@/lib/push";
import { addOwnerPhone, removeOwnerPhone } from "./actions";
import { OrderCard } from "./order-card";

export default async function ToDeliver({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { shop } = await requireOwner();
  const { q: asked } = await searchParams;
  const q = typeof asked === "string" ? asked.trim() : "";
  const all = await openOrders(shop.id, ["pending_payment", "paid", "on_the_way", "delivered"]);
  const key = await pushKey();
  const open = all.filter((o) => o.status === "paid" || o.status === "on_the_way");
  const shown = q ? all.filter((o) => matchesOrder(o, q)) : all;
  const late = shown.filter((o) => isLate(o, shop));
  const rest = shown.filter((o) => o.status !== "delivered" && !late.includes(o));
  const unpaid = rest.filter((o) => o.status === "pending_payment").sort((a, b) => Number(!!b.claimed_at) - Number(!!a.claimed_at));
  const unconfirmed = shown.filter((o) => o.status === "delivered");
  const noClothes = open.length === 0 && (await listProducts(shop.id)).length === 0;
  const group = (title: string, orders: Order[], note?: ReactNode) => orders.length > 0 && (
    <section className="mt-6">
      <h2>{title} <span className="font-normal text-soft">({orders.length})</span></h2>
      {note && <p className="text-soft">{note}</p>}
      <div className="mt-2 space-y-2.5">{orders.map((o) => <OrderCard key={o.id} o={o} shop={shop} />)}</div>
    </section>
  );
  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-soft">{shop.name}</p>
          <h1>{open.length === 0 ? "Nothing to deliver" : open.length === 1 ? "1 order to deliver" : `${open.length} orders to deliver`}</h1>
        </div>
        <Link href="/dashboard/orders/new" className="btn-main btn-small shrink-0">Add order</Link>
      </header>
      {(all.length > 0 || q) && (
        <form className="mt-4 flex gap-2">
          <input key={q} name="q" type="search" defaultValue={q} aria-label="Search orders to deliver" placeholder="Order number or customer mobile" className="field" />
          <button className="btn-line">Search</button>
        </form>
      )}
      {q && (
        <p className="mt-2 text-soft">{shown.length === 1 ? "1 order found." : `${shown.length} orders found.`}{" "}
          <Link href="/dashboard" className="underline">Show all</Link></p>
      )}
      {q && shown.length === 0 && (
        <div className="mt-6"><Empty title="No order to deliver matches that">
          <p>It may be finished or cancelled.</p>
          <Link href={`/dashboard/orders?q=${encodeURIComponent(q)}`} className="btn-line mt-4">Search all orders</Link></Empty></div>
      )}
      {!q && open.length === 0 && unpaid.length === 0 && (
        <div className="mt-6">
          {noClothes
            ? <Empty title="Start by adding your clothes"><p>Add a photo, price and sizes. Then share the link on your WhatsApp status.</p>
                <Link href="/dashboard/products/new" className="btn-main mt-4">Add the first item</Link></Empty>
            : <Empty title="All paid orders are delivered"><p>New orders appear here by themselves.</p></Empty>}
        </div>
      )}
      {!q && <div className="mt-4 empty:hidden">
        {!shop.pay_code && <p className="mb-3 rounded-lg bg-peach p-4">Customers can&apos;t see how to pay you yet. <Link href="/dashboard/settings#pay" className="font-semibold underline">Add your MoMo number and name</Link></p>}
        <PushSwitch quiet name={`shop:${shop.id}`} publicKey={key} add={addOwnerPhone} remove={removeOwnerPhone}>Get a notification on this phone for every new order.</PushSwitch>
      </div>}
      {group("Check the payment", unpaid, "Open the order and mark it as paid when the money is in your Mobile Money.")}
      {group("Late", late, `Paid more than ${shop.late_after_hours} hours ago.`)}
      {group("Needs a rider", rest.filter((o) => o.status === "paid" && !o.rider))}
      {group("Given to a rider", rest.filter((o) => o.status === "paid" && o.rider))}
      {group("On the way", rest.filter((o) => o.status === "on_the_way"))}
      {group("Waiting for the customer to confirm", unconfirmed, "Delivered, but the customer has not tapped “I received it” yet.")}
    </>
  );
}
