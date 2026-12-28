"use server";
import { revalidatePath } from "next/cache";
import { guard, text } from "@/lib/guard";
import { addReview, claimPaid, markReceived, orderById } from "@/lib/orders";
import { UserError } from "@/lib/user-error";

async function load(id: string) {
  const o = await orderById(id);
  if (!o) throw new UserError("Order not found.");
  return o;
}

/** Tells the owner to check. It does not mark the order as paid. */
export async function sayPaid(id: string) {
  return guard(async () => { await claimPaid((await load(id)).id); revalidatePath(`/o/${id}`); });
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
