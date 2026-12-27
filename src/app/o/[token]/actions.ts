"use server";
import { revalidatePath } from "next/cache";
import { rwandaPhone } from "@/lib/format";
import { guard, text } from "@/lib/guard";
import { addReview, markPaid, markReceived, orderById } from "@/lib/orders";
import { isTestPayment, requestPayment } from "@/lib/payments";
import { UserError } from "@/lib/user-error";
import { sendAlert } from "@/lib/whatsapp";

async function load(id: string) {
  const o = await orderById(id);
  if (!o) throw new UserError("Order not found.");
  return o;
}

export async function pay(id: string, d: FormData) {
  return guard(async () => {
    const o = await load(id);
    if (o.status !== "pending_payment" || o.hold_until < Date.now()) throw new UserError("This order ran out of time. Please order again.");
    if (!isTestPayment()) {
      const phone = rwandaPhone(text(d, "phone"));
      if (!phone) throw new UserError("Enter a phone number like 078 123 4567.");
      await requestPayment(o, phone);
      return revalidatePath(`/o/${id}`);
    }
    await markPaid(o.id, { ref: `TEST-${o.id}`, amount: o.total });
    await sendAlert(o.id);
    revalidatePath(`/o/${id}`);
  });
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
