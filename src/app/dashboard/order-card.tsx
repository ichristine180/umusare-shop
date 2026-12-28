import Link from "next/link";
import { StatusTag, Thumb } from "@/components/ui";
import type { Shop } from "@/lib/firebase";
import { ago, itemLabel, orderNo, rwf } from "@/lib/format";
import { isLate, type Order } from "@/lib/orders";

export function OrderCard({ o, shop }: { o: Order; shop: Shop }) {
  const late = isLate(o, shop);
  return (
    <Link href={`/dashboard/orders/${o.number}`}
      className={`flex gap-3 rounded-lg border p-3 transition-colors hover:bg-tint ${late ? "border-alert" : "border-line"}`}>
      <Thumb of={o.items[0]?.picture} className="h-24 w-19 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-lg leading-tight font-semibold break-words">{o.customer_name}</p>
          <span className="shrink-0 font-semibold text-soft">{orderNo(o.number)}</span>
        </div>
        <p className="line-clamp-2">{o.items.map(itemLabel).join("; ")}</p>
        <p className="truncate text-soft">{o.address}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <StatusTag status={o.status} />
          <span className={late ? "font-semibold text-alert" : "text-soft"}>
            {late && "Late. "}{o.paid_at ? `Paid ${ago(o.paid_at)}` : `${rwf(o.total)}, ${ago(o.created_at)}`}
          </span>
        </div>
        {o.claimed_at && o.status === "pending_payment" && <p className="mt-1 text-sm font-semibold text-rust">Says they paid {ago(o.claimed_at)}</p>}
        {o.stock_problem && o.status === "paid" && <p className="mt-1 text-sm font-semibold text-alert">Paid, but out of stock</p>}
      </div>
    </Link>
  );
}
