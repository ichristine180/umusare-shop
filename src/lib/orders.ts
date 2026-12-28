import { FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { db, shopRef, type Shop } from "./firebase";
import type { Media } from "./media";
import { productsOf, type ProductDoc } from "./products";
import { newToken } from "./token";
import { UserError } from "./user-error";
import { orderParams, queueAlert, sendDueAlerts, whatsappConnected } from "./whatsapp";

export type Status =
  | "pending_payment" | "paid" | "on_the_way" | "delivered" | "received" | "cancelled" | "expired";
export type OrderItem = {
  product_id: string; variant_id: string; name: string; size: string; colour: string; price: number; qty: number;
  picture: Media | null;
};
export type Rider = { id: string; name: string; phone: string };
export type Review = { rating: number; comment: string; hidden: boolean; at: number };

export type NewOrderDoc = {
  shop_id: string; number: number; source: "web" | "manual"; status: Status;
  customer_name: string; customer_phone: string; address: string; note: string;
  dest: { lat: number; lng: number } | null;
  items: OrderItem[]; subtotal: number; delivery_fee: number; total: number;
  payment_ref: string | null; stock_problem: boolean;
  rider: Rider | null; rider_token: string | null;
  position: { lat: number; lng: number; accuracy: number; at: number } | null;
  review: Review | null;
  /** When the customer said they paid. Only the owner can confirm it. */
  claimed_at?: number | null;
  hold_until: number; created_at: number; paid_at: number | null; on_the_way_at: number | null;
  delivered_at: number | null; received_at: number | null; cancelled_at: number | null;
};
/** The id is long and random. It is also the secret part of the customer's tracking link. */
export type Order = NewOrderDoc & { id: string };

export const STATUS_LABEL: Record<Status, string> = {
  pending_payment: "Not paid yet", paid: "Paid, to deliver", on_the_way: "On the way",
  delivered: "Delivered", received: "Received", cancelled: "Cancelled", expired: "Not paid in time",
};

/** Clothes are held this long while the customer pays, and longer once they say they did, so the owner can check. */
const HOLD_HOURS = 2, CHECK_HOURS = 48;

const orders = () => db().collection("orders");
const isToken = (t: string) => /^[\w-]{16,40}$/.test(t);

export async function orderById(id: string): Promise<Order | undefined> {
  if (!isToken(id)) return undefined;
  const s = await orders().doc(id).get();
  return s.exists ? { ...(s.data() as NewOrderDoc), id } : undefined;
}
async function firstOrder(field: string, value: unknown, shopId?: string): Promise<Order | undefined> {
  let q = orders().where(field, "==", value);
  if (shopId) q = q.where("shop_id", "==", shopId);
  const d = (await q.limit(1).get()).docs[0];
  return d && { ...(d.data() as NewOrderDoc), id: d.id };
}
export const orderByRiderToken = async (t: string) => (isToken(t) ? firstOrder("rider_token", t) : undefined);
export const orderByNumber = async (shopId: string, n: number) =>
  Number.isSafeInteger(n) ? firstOrder("number", n, shopId) : undefined;

/** Open orders, longest waiting first. */
export async function openOrders(shopId: string, statuses: Status[]) {
  const s = await orders().where("shop_id", "==", shopId).where("status", "in", statuses).get();
  return s.docs.map((d) => ({ ...(d.data() as NewOrderDoc), id: d.id }))
    .sort((a, b) => (a.paid_at ?? a.created_at) - (b.paid_at ?? b.created_at));
}
export async function recentOrders(shopId: string, statuses: Status[] | null, limit: number) {
  let q = orders().where("shop_id", "==", shopId);
  if (statuses) q = q.where("status", "in", statuses);
  const s = await q.orderBy("created_at", "desc").limit(limit).get();
  return s.docs.map((d) => ({ ...(d.data() as NewOrderDoc), id: d.id }));
}
export async function ordersByPhone(shopId: string, phone: string) {
  const s = await orders().where("shop_id", "==", shopId).where("customer_phone", "==", phone).limit(100).get();
  return s.docs.map((d) => ({ ...(d.data() as NewOrderDoc), id: d.id })).sort((a, b) => b.created_at - a.created_at);
}
export async function countOpen(shopId: string) {
  const c = await orders().where("shop_id", "==", shopId).where("status", "in", ["pending_payment", "paid", "on_the_way"]).count().get();
  return c.data().count;
}

export const isLate = (o: Order, shop: Shop, now = Date.now()) =>
  (o.status === "paid" || o.status === "on_the_way") && o.paid_at != null &&
  now - o.paid_at > shop.late_after_hours * 3600_000;

const bump = (tx: Transaction, shopId: string) => tx.update(shopRef(shopId), { version: FieldValue.increment(1) });

type Loaded = Map<string, { ref: DocumentReference; doc: ProductDoc }>;
/** Firestore needs every read to happen before the first write, so products are loaded up front. */
async function loadProducts(tx: Transaction, shopId: string, ids: string[]): Promise<Loaded> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const snaps = await tx.getAll(...unique.map((id) => productsOf(shopId).doc(id)));
  return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, { ref: s.ref, doc: s.data() as ProductDoc }]));
}
const variantOf = (loaded: Loaded, i: { product_id: string; variant_id: string }) =>
  loaded.get(i.product_id)?.doc.variants.find((v) => v.id === i.variant_id);

/** sign -1 takes clothes out of stock, +1 puts them back. */
function moveStock(tx: Transaction, loaded: Loaded, items: OrderItem[], sign: 1 | -1) {
  for (const i of items) {
    const v = variantOf(loaded, i);
    if (v) v.qty += sign * i.qty;
  }
  for (const { ref, doc } of loaded.values()) tx.update(ref, { variants: doc.variants });
}

/** Reads an order, lets fn decide the change, and saves it. Nothing else can change the order in between. */
function change<T>(id: string, fn: (o: Order, tx: Transaction) => Promise<Partial<NewOrderDoc> | null> | Partial<NewOrderDoc> | null) {
  return db().runTransaction(async (tx) => {
    const ref = orders().doc(id);
    const s = await tx.get(ref);
    if (!s.exists) throw new UserError("Order not found.");
    const o = { ...(s.data() as NewOrderDoc), id };
    const patch = await fn(o, tx);
    if (!patch) return o;
    tx.update(ref, patch);
    bump(tx, o.shop_id);
    return { ...o, ...patch };
  });
}

export type NewOrder = {
  name: string; phone: string; address: string; note?: string; dest?: { lat: number; lng: number } | null;
  items: { productId: string; variantId: string; qty: number }[];
  source?: "web" | "manual"; deliveryFee?: number;
};

export async function createOrder(shop: Shop, input: NewOrder): Promise<Order> {
  const source = input.source ?? "web";
  await expireUnpaid();
  if (source === "web") {
    const c = await orders().where("shop_id", "==", shop.id).where("customer_phone", "==", input.phone)
      .where("status", "==", "pending_payment").count().get();
    if (c.data().count >= 3) throw new UserError("You already have 3 unpaid orders. Pay for one of them first, or wait 2 hours.");
  }
  const wanted = new Map<string, { product_id: string; variant_id: string; qty: number }>();
  for (const i of input.items) {
    const w = wanted.get(i.variantId) ?? { product_id: i.productId, variant_id: i.variantId, qty: 0 };
    wanted.set(i.variantId, { ...w, qty: w.qty + i.qty });
  }
  if (!wanted.size) throw new UserError("Choose at least one item.");

  return db().runTransaction(async (tx) => {
    const fresh = (await tx.get(shopRef(shop.id))).data() as Shop;
    const loaded = await loadProducts(tx, shop.id, [...wanted.values()].map((w) => w.product_id));
    const items = [...wanted.values()].map((w): OrderItem => {
      const p = loaded.get(w.product_id)?.doc, v = variantOf(loaded, w);
      if (!p || !v || p.deleted || (p.hidden && source === "web"))
        throw new UserError("One of the items is no longer for sale. Remove it and try again.");
      if (v.qty < w.qty) {
        const label = [p.name, v.size, v.colour].filter(Boolean).join(", ");
        throw new UserError(v.qty === 0 ? `${label} has just sold out.` : `Only ${v.qty} left of ${label}.`);
      }
      return { ...w, name: p.name, size: v.size, colour: v.colour, price: p.price, picture: p.media[0] ?? null };
    });
    const now = Date.now();
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const delivery_fee = input.deliveryFee ?? fresh.delivery_fee;
    const number = fresh.last_order_number + 1;
    const doc: NewOrderDoc = {
      shop_id: shop.id, number, source, status: "pending_payment",
      customer_name: input.name, customer_phone: input.phone, address: input.address, note: input.note ?? "",
      dest: input.dest ?? null, items, subtotal, delivery_fee, total: subtotal + delivery_fee,
      payment_ref: null, stock_problem: false, rider: null, rider_token: null, position: null, review: null,
      claimed_at: null, hold_until: now + HOLD_HOURS * 3600_000, created_at: now,
      paid_at: null, on_the_way_at: null, delivered_at: null, received_at: null, cancelled_at: null,
    };
    const ref = orders().doc(newToken());
    moveStock(tx, loaded, items, -1);
    tx.update(shopRef(shop.id), { last_order_number: number, version: FieldValue.increment(1) });
    tx.set(ref, doc);
    // The owner types manual orders in, so there is nothing to tell them.
    if (source === "web" && whatsappConnected()) queueAlert(tx, ref.id, shop.id, fresh.notify_phone, orderParams(doc));
    return { ...doc, id: ref.id };
  });
}

/**
 * Records a payment. Safe to call twice for one payment.
 * If the money arrives after the hold ran out, the order still counts as paid: we take the stock
 * again, and flag the order when someone else already bought the piece.
 */
export function markPaid(orderId: string, payment: { ref: string; amount: number }) {
  return change(orderId, async (o, tx) => {
    if (o.paid_at) return null;
    if (payment.amount < o.total) throw new Error(`Order ${orderId}: got ${payment.amount}, expected ${o.total}`);
    let stock_problem = false;
    if (o.status !== "pending_payment") {
      const loaded = await loadProducts(tx, o.shop_id, o.items.map((i) => i.product_id));
      if (o.items.every((i) => (variantOf(loaded, i)?.qty ?? 0) >= i.qty)) moveStock(tx, loaded, o.items, -1);
      else stock_problem = true;
    }
    return { status: "paid", paid_at: Date.now(), payment_ref: payment.ref, stock_problem, cancelled_at: null };
  });
}

/** The customer says they paid. The order stays unpaid until the owner confirms it. */
export const claimPaid = (orderId: string) => change(orderId, (o) => {
  if (o.claimed_at || o.paid_at) return null;
  if (o.status !== "pending_payment") throw new UserError("This order is closed. If you paid, tell the shop on WhatsApp.");
  return { claimed_at: Date.now(), hold_until: Date.now() + CHECK_HOURS * 3600_000 };
});

/** Puts clothes back on sale when nobody paid in time. */
export async function expireUnpaid(now = Date.now()) {
  const old = await orders().where("status", "==", "pending_payment").where("hold_until", "<", now).limit(50).get();
  await Promise.all(old.docs.map((d) => change(d.id, async (o, tx) => {
    if (o.status !== "pending_payment") return null;
    moveStock(tx, await loadProducts(tx, o.shop_id, o.items.map((i) => i.product_id)), o.items, 1);
    return { status: "expired" };
  })));
}

const closedTrip = { position: null } as const;

export const cancelOrder = (orderId: string) => change(orderId, async (o, tx) => {
  if (!["pending_payment", "paid", "on_the_way"].includes(o.status)) throw new UserError("This order can't be cancelled any more.");
  if (!o.stock_problem) moveStock(tx, await loadProducts(tx, o.shop_id, o.items.map((i) => i.product_id)), o.items, 1);
  return { status: "cancelled", cancelled_at: Date.now(), rider_token: null, ...closedTrip };
});

/** Giving the order to someone else makes a new link, so the previous rider's link stops working. */
export const assignRider = (orderId: string, rider: Rider) => change(orderId, (o) => {
  if (o.status !== "paid" && o.status !== "on_the_way") throw new UserError("This order is not waiting for delivery.");
  if (o.rider?.id === rider.id) return null;
  return { rider, rider_token: newToken(), status: "paid", on_the_way_at: null, ...closedTrip };
});

export const startTrip = (orderId: string) => change(orderId, (o) => {
  if (o.status === "on_the_way") return null;
  if (o.status !== "paid") throw new UserError("This delivery is already closed.");
  return { status: "on_the_way", on_the_way_at: Date.now() };
});

/** The rider's position is erased as soon as the trip ends. */
export const markDelivered = (orderId: string) => change(orderId, (o) => {
  if (o.status === "delivered" || o.status === "received") return null;
  if (o.status !== "paid" && o.status !== "on_the_way") throw new UserError("This delivery is already closed.");
  return { status: "delivered", delivered_at: Date.now(), ...closedTrip };
});

export const markReceived = (orderId: string) => change(orderId, (o) => {
  if (o.status === "received") return null;
  if (o.status !== "on_the_way" && o.status !== "delivered") throw new UserError("This order has not been sent out yet.");
  const now = Date.now();
  return { status: "received", received_at: now, delivered_at: o.delivered_at ?? now, ...closedTrip };
});

/** Returns false when the trip is over or belongs to someone else, so the phone can stop sharing. */
export async function saveRiderPosition(riderToken: string, p: { lat: number; lng: number; accuracy: number }) {
  const found = await orderByRiderToken(riderToken);
  if (!found) return false;
  const ref = orders().doc(found.id);
  return db().runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data() as NewOrderDoc;
    if (o.rider_token !== riderToken || o.status !== "on_the_way") return false;
    tx.update(ref, { position: { ...p, at: Date.now() } });
    return true;
  });
}

/* Reviews live inside their order. The shop keeps a running total of the visible ones. */

const rate = (tx: Transaction, shopId: string, sum: number, count: number) =>
  tx.update(shopRef(shopId), { rating_sum: FieldValue.increment(sum), rating_count: FieldValue.increment(count) });

export const addReview = (orderId: string, rating: number, comment: string) => change(orderId, (o, tx) => {
  if (o.status !== "received") throw new UserError("Mark the order as received first.");
  if (o.review) throw new UserError("You already left a review. Thank you.");
  rate(tx, o.shop_id, rating, 1);
  return { review: { rating, comment, hidden: false, at: Date.now() } };
});
export const setReviewHidden = (orderId: string, hidden: boolean) => change(orderId, (o, tx) => {
  if (!o.review || o.review.hidden === hidden) return null;
  rate(tx, o.shop_id, hidden ? -o.review.rating : o.review.rating, hidden ? -1 : 1);
  return { review: { ...o.review, hidden } };
});
export async function reviewedOrders(shopId: string, limit: number) {
  const s = await orders().where("shop_id", "==", shopId).orderBy("review.at", "desc").limit(limit).get();
  return s.docs.map((d) => ({ ...(d.data() as NewOrderDoc), id: d.id }) as Order & { review: Review });
}

/* Upkeep */

const upkeep = globalThis as unknown as { __upkeepAt?: number };
/**
 * Releases unpaid clothes and retries WhatsApp alerts, at most every 30 seconds, so the app
 * needs no scheduled job. Hosting may pause the server once a page has answered, so the
 * background checks (api/pulse, api/track) wait for this. Pages do not, to stay fast.
 */
export async function runUpkeep() {
  if (Date.now() - (upkeep.__upkeepAt ?? 0) < 30_000) return;
  upkeep.__upkeepAt = Date.now();
  await Promise.all([expireUnpaid(), sendDueAlerts()]).catch((e) => console.error("Upkeep failed", e));
}
