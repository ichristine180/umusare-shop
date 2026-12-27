import Link from "next/link";
import type { ReactNode } from "react";
import { STATUS_LABEL, type Status } from "@/lib/orders";

export { Empty, Thumb } from "./plain";

const TONE: Record<Status, string> = {
  pending_payment: "bg-tint text-soft", paid: "bg-peach text-ink", on_the_way: "bg-ink text-white",
  delivered: "bg-good-soft text-good", received: "bg-good-soft text-good", cancelled: "bg-tint text-soft", expired: "bg-tint text-soft",
};
export function StatusTag({ status }: { status: Status }) {
  return <span className={`inline-block shrink-0 rounded-md px-2 py-1 text-sm font-semibold whitespace-nowrap ${TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function Back({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-medium text-soft">‹ {children}</Link>;
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="text-lg tracking-wide text-rust">
      {"★".repeat(rating)}<span className="text-line">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

export function TestModeNote() {
  return <p className="bg-peach px-4 py-2 text-center text-sm font-medium text-ink">Test version. No real money is taken.</p>;
}
