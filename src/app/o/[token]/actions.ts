"use server";
import { revalidatePath } from "next/cache";
import { orderNo, rwf } from "@/lib/format";
import { guard, text } from "@/lib/guard";
import { addReview, claimPaid, markReceived, orderById } from "@/lib/orders";
import { addPhone, notify, removePhone } from "@/lib/push";
import { UserError } from "@/lib/user-error";

async function load(id: string) {
  const o = await orderById(id);
  if (!o) throw new UserError("Order not found.");
  return o;
}

/** Tells the owner to check. It does not mark the order as paid. */
export async function sayPaid(id: string) {
  return guard(async () => {
    const before = await load(id), o = await claimPaid(id);
    if (!before.claimed_at && o.claimed_at) await notify(`shop:${o.shop_id}`, {
      title: `${o.customer_name} says they paid ${rwf(o.total)}`, body: `Check your Mobile Money, then mark order ${orderNo(o.number)} as paid.`,
      url: `/dashboard/orders/${o.number}`, tag: `order-${o.id}`,
    });
    revalidatePath(`/o/${id}`);
  });
}
export async function addCustomerPhone(id: string, subscription: unknown) {
  return guard(async () => {
    if (!(await addPhone(`order:${(await load(id)).id}`, subscription))) throw new UserError("This browser's notifications don't work here.");
  });
}
export async function removeCustomerPhone(id: string, endpoint: string) {
  await removePhone(`order:${id}`, String(endpoint));
}
export async function confirmReceived(id: string) {
  return guard(async () => { await markReceived((await load(id)).id); revalidatePath(`/o/${id}`); });
}
export async function review(id: string, d: FormData) {
  return guard(async () => {
    const rating = Number(d.get("rating"));
    if (![1, 2, 3, 4, 5].includes(rating)) throw new UserError("Tap a star first.");
    await addReview((await load(id)).id, rating, text(d, "comment", 500));
    revalidatePath(`/o/${id}`);
  });
}
