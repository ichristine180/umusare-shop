import Link from "next/link";
import { Empty } from "@/components/ui";
import { rwandaPhone } from "@/lib/format";
import { requireOwner } from "@/lib/auth";
import { orderByNumber, ordersByPhone, recentOrders, type Order, type Status } from "@/lib/orders";
import { OrderCard } from "../order-card";

const TABS: Record<string, { label: string; statuses: Status[] | null }> = {
  all: { label: "All", statuses: null },
  unpaid: { label: "Not paid", statuses: ["pending_payment", "expired"] },
  done: { label: "Delivered", statuses: ["delivered", "received"] },
  cancelled: { label: "Cancelled", statuses: ["cancelled"] },
};

const NAME_SEARCH = 300;

export default async function Orders({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  const { shop } = await requireOwner();
  const { show = "all", q = "" } = await searchParams;
  const tab = Object.hasOwn(TABS, show) ? show : "all";
  const words = q.trim().toLowerCase(), phone = rwandaPhone(words);
  let orders: Order[];
  if (!words) orders = await recentOrders(shop.id, TABS[tab].statuses, 100);
  else if (phone) orders = await ordersByPhone(shop.id, phone);
  else if (/^#?\d{1,7}$/.test(words)) orders = [await orderByNumber(shop.id, Number(words.replace("#", "")))].filter((o) => o != null);
  else orders = (await recentOrders(shop.id, null, NAME_SEARCH)).filter((o) => o.customer_name.toLowerCase().includes(words));
  return (
    <>
      <header className="flex items-center justify-between"><h1>Orders</h1>
        <Link href="/dashboard/orders/new" className="btn-main btn-small">Add order</Link></header>
      <form className="mt-4 flex gap-2">
        <input name="q" type="search" defaultValue={q} aria-label="Search orders" placeholder="Name, phone or order number" className="field" />
        <button className="btn-line">Search</button>
      </form>
      <nav className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Filter orders">
        {Object.entries(TABS).map(([k, t]) => (
          <Link key={k} href={`?show=${k}`} aria-current={k === tab && !words ? "page" : undefined}
            className={`chip whitespace-nowrap ${k === tab && !words ? "border-ink bg-ink text-white" : ""}`}>{t.label}</Link>
        ))}
      </nav>
      <div className="mt-3 space-y-2.5">
        {orders.map((o) => <OrderCard key={o.id} o={o} shop={shop} />)}
        {!orders.length && <Empty title={words ? "No order matches that" : "No orders here"}>
          {words && <p>Names are searched in the last {NAME_SEARCH} orders. A phone or order number finds any order.</p>}</Empty>}
      </div>
    </>
  );
}
