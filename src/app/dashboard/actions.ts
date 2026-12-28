"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { loginEmail, PUSH_COOKIE, renewSession, requireOwner, signIn } from "@/lib/auth";
import { isOwnMedia, signUpload } from "@/lib/cloudinary";
import { adminAuth, shopRef } from "@/lib/firebase";
import { orderNo, rwandaPhone } from "@/lib/format";
import { guard, text, wholeNumber } from "@/lib/guard";
import {
  assignRider, cancelOrder, createOrder, markDelivered, markPaid, orderByNumber, setReviewHidden as saveReviewHidden, startTrip,
} from "@/lib/orders";
import { momoCode } from "@/lib/momo";
import { getProduct, productsOf, saveProduct } from "@/lib/products";
import { addPhone, notify, removeOtherPhones, removePhone } from "@/lib/push";
import { getRider, ridersOf } from "@/lib/riders";
import { newToken } from "@/lib/token";
import { UserError } from "@/lib/user-error";
import { alertFor, queueAlert, sendAlert, whatsappConnected } from "@/lib/whatsapp";

const phoneOf = (d: FormData, k = "phone") => {
  const p = rwandaPhone(text(d, k));
  if (!p) throw new UserError("Enter a phone number like 078 123 4567.");
  return p;
};
const required = (d: FormData, k: string, message: string, max?: number) => {
  const v = text(d, k, max);
  if (!v) throw new UserError(message);
  return v;
};
async function ownOrder(number: number) {
  const { shop } = await requireOwner();
  const o = await orderByNumber(shop.id, number);
  if (!o) throw new UserError("Order not found.");
  return { shop, o };
}
const refresh = () => revalidatePath("/dashboard", "layout");

/* Orders */

export async function giveToRider(number: number, d: FormData) {
  return guard(async () => {
    const { shop, o } = await ownOrder(number);
    const rider = await getRider(shop.id, text(d, "rider"));
    if (!rider) throw new UserError("Choose a rider.");
    await assignRider(o.id, rider);
    refresh();
  });
}
export async function setOnTheWay(number: number) {
  return guard(async () => { await startTrip((await ownOrder(number)).o.id); refresh(); });
}
export async function setDelivered(number: number) {
  return guard(async () => { await markDelivered((await ownOrder(number)).o.id); refresh(); });
}
export async function setPaid(number: number) {
  return guard(async () => {
    const { shop, o } = await ownOrder(number);
    await markPaid(o.id, { ref: "Confirmed by owner", amount: o.total });
    if (!o.paid_at) await notify(`order:${o.id}`, {
      title: "Your payment is confirmed", body: `${shop.name} is preparing your order ${orderNo(o.number)}.`, url: `/o/${o.id}`, tag: `order-${o.id}`,
    });
    refresh();
  });
}
export async function cancel(number: number) {
  return guard(async () => { await cancelOrder((await ownOrder(number)).o.id); refresh(); });
}
export async function addManualOrder(d: FormData) {
  return guard(async () => {
    const { shop } = await requireOwner();
    const [productId, variantId] = text(d, "variant").split("/");
    const o = await createOrder(shop, {
      source: "manual",
      name: required(d, "name", "Enter the customer's name.", 80),
      phone: phoneOf(d),
      address: required(d, "address", "Enter where to deliver."),
      note: text(d, "note", 300),
      deliveryFee: wholeNumber(d, "delivery_fee", "Delivery fee", 0, 1_000_000),
      items: [{ productId: productId || "none", variantId: variantId ?? "", qty: wholeNumber(d, "qty", "Quantity", 1, 100) }],
    });
    await markPaid(o.id, { ref: "Added by owner", amount: o.total });
    refresh();
    redirect(`/dashboard/orders/${o.number}`);
  });
}

/* Products */

/** Permission for the owner's phone to send one file straight to Cloudinary. */
export async function startUpload(kind: "image" | "video") {
  const { shop } = await requireOwner();
  return signUpload(shop.id, kind === "video" ? "video" : "image") ?? { error: "Photo storage is not connected yet." };
}

const Media = z.array(z.object({ kind: z.enum(["image", "video"]), id: z.string().max(200) })).max(8);
const Variants = z.array(z.object({
  size: z.string().trim().max(20), colour: z.string().trim().max(30),
  qty: z.number().int().min(0).max(100_000), was: z.number().int().min(0),
})).max(150);

export async function storeProduct(id: string | null, d: FormData) {
  return guard(async () => {
    const { shop } = await requireOwner();
    const media = Media.safeParse(JSON.parse(String(d.get("media") || "[]")));
    const variants = Variants.safeParse(JSON.parse(String(d.get("variants") || "[]")));
    if (!media.success || !media.data.every((m) => isOwnMedia(shop.id, m.id))) throw new UserError("Something is wrong with the photos. Remove them and add them again.");
    if (!variants.success || !variants.data.length) throw new UserError("Check the quantities. Each one must be 0 or more.");
    if (!media.data.length) throw new UserError("Add at least one photo or video.");
    const saved = await saveProduct(shop.id, id, {
      name: required(d, "name", "Give the item a name.", 80),
      description: text(d, "description", 1000),
      price: wholeNumber(d, "price", "Price", 1, 100_000_000),
      media: media.data, variants: variants.data,
    });
    refresh();
    redirect(`/dashboard/products${id == null ? `?added=${saved}` : ""}`);
  });
}
export async function setHidden(id: string, hidden: boolean) {
  const { shop } = await requireOwner();
  if (await getProduct(shop.id, id)) await productsOf(shop.id).doc(id).update({ hidden: Boolean(hidden) });
  refresh();
}
export async function deleteProduct(id: string) {
  const { shop } = await requireOwner();
  if (await getProduct(shop.id, id)) await productsOf(shop.id).doc(id).update({ deleted: true });
  refresh();
  redirect("/dashboard/products");
}

/* Riders and reviews */

export async function addRider(d: FormData) {
  return guard(async () => {
    const { shop } = await requireOwner();
    const name = required(d, "name", "Enter the rider's name.", 60), phone = phoneOf(d);
    // The phone number is the id, so the same rider can't be added twice.
    await ridersOf(shop.id).doc(phone).set({ name, phone });
    refresh();
    return { ok: `${name} was added.` };
  });
}
export async function removeRider(id: string) {
  const { shop } = await requireOwner();
  if (await getRider(shop.id, id)) await ridersOf(shop.id).doc(id).delete();
  refresh();
}
export async function setReviewHidden(number: number, hidden: boolean) {
  return guard(async () => { await saveReviewHidden((await ownOrder(number)).o.id, Boolean(hidden)); refresh(); });
}

/* Settings */

export async function saveSettings(d: FormData) {
  return guard(async () => {
    const { shop } = await requireOwner();
    const typed = text(d, "pay_code", 30), pay_code = typed && momoCode(typed), pay_name = text(d, "pay_name", 60);
    if (pay_code === null) throw new UserError("Enter a MoMo number like 078 123 4567, or a MoMoPay code.");
    if (pay_code && !pay_name) throw new UserError("Enter the name customers see when they pay you.");
    await shopRef(shop.id).update({
      pay_code, pay_name,
      name: required(d, "name", "Enter the shop's name.", 60),
      notify_phone: phoneOf(d, "notify_phone"), contact_phone: phoneOf(d, "contact_phone"),
      delivery_fee: wholeNumber(d, "delivery_fee", "Delivery fee", 0, 1_000_000),
      late_after_hours: wholeNumber(d, "late_after_hours", "Hours", 1, 720),
    });
    refresh();
    return { ok: "Saved." };
  });
}
/* Notifications */

export async function addOwnerPhone(subscription: unknown) {
  return guard(async () => {
    const { shop } = await requireOwner();
    const id = await addPhone(`shop:${shop.id}`, subscription);
    if (!id) throw new UserError("This browser's notifications don't work here.");
    (await cookies()).set(PUSH_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 400 * 86400, secure: (process.env.APP_URL || "").startsWith("https:") });
  });
}
export async function removeOwnerPhone(endpoint: string) {
  await removePhone(`shop:${(await requireOwner()).shop.id}`, String(endpoint));
}
export async function sendTestNotification() {
  return guard(async () => {
    const { shop } = await requireOwner();
    const n = await notify(`shop:${shop.id}`, { title: "Test notification", body: "New orders will look like this.", url: "/dashboard", tag: "test" });
    if (!n) throw new UserError("No phone received it. Turn notifications on first.");
    return { ok: `Sent to ${n} ${n === 1 ? "phone" : "phones"}.` };
  });
}

export async function sendTestAlert() {
  return guard(async () => {
    const { shop } = await requireOwner();
    if (!whatsappConnected()) throw new UserError("WhatsApp is not connected yet.");
    const id = `test-${newToken()}`;
    await queueAlert(null, id, shop.id, shop.notify_phone,
      ["#000", "Test item, M", "1 RWF", "Test customer", "078 000 0000", "This is only a test"]);
    await sendAlert(id);
    const n = await alertFor(id);
    return n?.status === "sent" ? { ok: "Sent. Check WhatsApp." } : { error: `WhatsApp refused it: ${n?.error ?? "no answer yet"}` };
  });
}
export async function changePassword(d: FormData) {
  return guard(async () => {
    const { userId, phone, shop } = await requireOwner();
    const next = String(d.get("next") ?? "").slice(0, 200);
    if (next.length < 8) throw new UserError("Use at least 8 characters for the new password.");
    const wrong = await signIn(phone, String(d.get("current") ?? "").slice(0, 200));
    if (wrong) throw new UserError(wrong.startsWith("Wrong") ? "The current password is wrong." : wrong);
    // This logs out every other phone, so log this one in again.
    await adminAuth().updateUser(userId, { password: next, email: loginEmail(phone) });
    await signIn(phone, next);
    await removeOtherPhones(`shop:${shop.id}`, (await cookies()).get(PUSH_COOKIE)?.value);
    return { ok: "Password changed." };
  });
}

export async function keepSignedIn() {
  await renewSession();
}
