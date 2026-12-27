import Link from "next/link";
import type { ReactNode } from "react";
import { Empty } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { isLate, openOrders, type Order } from "@/lib/orders";
import { listProducts } from "@/lib/products";
import { OrderCard } from "./order-card";

export default async function ToDeliver() {
  const { shop } = await requireOwner();
  const all = await openOrders(shop.id, ["paid", "on_the_way", "delivered"]);
  const open = all.filter((o) => o.status !== "delivered");
  const late = open.filter((o) => isLate(o, shop));
  const rest = open.filter((o) => !late.includes(o));
  const unconfirmed = all.filter((o) => o.status === "delivered");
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
      {open.length === 0 && (
        <div className="mt-6">
          {noClothes
            ? <Empty title="Start by adding your clothes"><p>Add a photo, price and sizes. Then share the link on your WhatsApp status.</p>
                <Link href="/dashboard/products/new" className="btn-main mt-4">Add the first item</Link></Empty>
            : <Empty title="All paid orders are delivered"><p>New paid orders appear here by themselves.</p></Empty>}
        </div>
      )}
      {group("Late", late, `Paid more than ${shop.late_after_hours} hours ago.`)}
      {group("Needs a rider", rest.filter((o) => o.status === "paid" && !o.rider))}
      {group("Given to a rider", rest.filter((o) => o.status === "paid" && o.rider))}
      {group("On the way", rest.filter((o) => o.status === "on_the_way"))}
      {group("Waiting for the customer to confirm", unconfirmed, "Delivered, but the customer has not tapped “I received it” yet.")}
    </>
  );
}
