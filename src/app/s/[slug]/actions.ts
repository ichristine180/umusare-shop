"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getShop } from "@/lib/firebase";
import { itemLabel, orderNo, rwandaPhone, rwf } from "@/lib/format";
import { guard, text } from "@/lib/guard";
import { createOrder } from "@/lib/orders";
import { notify } from "@/lib/push";
import { UserError } from "@/lib/user-error";
import { sendAlert } from "@/lib/whatsapp";

const Items = z.array(z.object({
  productId: z.string().regex(/^\w{1,40}$/), variantId: z.string().max(40), qty: z.number().int().min(1).max(20),
})).min(1).max(30);

export async function placeOrder(slug: string, d: FormData) {
  return guard(async () => {
    const shop = await getShop(slug);
    if (!shop) throw new UserError("This shop is closed.");
    const items = Items.safeParse(JSON.parse(text(d, "items", 10_000) || "[]"));
    if (!items.success) throw new UserError("Your basket is empty.");
    const name = text(d, "name", 80), address = text(d, "address", 200);
    const phone = rwandaPhone(text(d, "phone"));
    if (!name) throw new UserError("Enter your name.");
    if (!phone) throw new UserError("Enter a phone number like 078 123 4567.");
    if (address.length < 4) throw new UserError("Tell us where to deliver.");
    const lat = parseFloat(text(d, "lat")), lng = parseFloat(text(d, "lng"));
    const o = await createOrder(shop, {
      name, phone, address, note: text(d, "note", 300), items: items.data,
      dest: Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null,
    });
    await Promise.all([sendAlert(o.id), notify(`shop:${shop.id}`, {
      title: `New order ${orderNo(o.number)}, ${rwf(o.total)}`, body: `${o.customer_name}: ${o.items.map(itemLabel).join("; ")}. Waiting for payment.`,
      url: `/dashboard/orders/${o.number}`, tag: `order-${o.id}`,
    })]);
    redirect(`/o/${o.id}`);
  });
}
