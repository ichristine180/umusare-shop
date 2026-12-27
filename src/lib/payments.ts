import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { db, shopRef, type Shop } from "./firebase";
import { PAYPACK_PERCENT, percentOf } from "./fees";
import { rwandaPhone, rwf, showPhone } from "./format";
import { markPaid, type NewOrderDoc, type Order } from "./orders";
import { findOutcome, move, PaypackError, type Outcome } from "./paypack";
import { UserError } from "./user-error";
import { sendAlert } from "./whatsapp";

/**
 * Money in: the customer gets a Mobile Money request on their phone. Paypack tells us how it ended through
 * /api/paypack, and we also ask, in case that message is lost.
 * Money out: what is left after Paypack's fee adds up in shop.balance. Once it reaches the smallest amount Paypack
 * sends, all of it goes to shop.payout_phone.
 */
export const isTestPayment = () => (process.env.PAYMENT_PROVIDER || "mock") === "mock";

export const MIN_PAYOUT = 10_000;
const MINUTE = 60_000;

type Payment = {
  kind: "in" | "out"; shop_id: string; order_id: string | null; phone: string; amount: number;
  /** What Paypack took. For money out, it takes this from our Paypack balance, not from the shop's money. */
  fee: number;
  ref: string | null;
  /** unsure: we never heard whether money was sent. A person must look before anything more is sent. */
  status: "pending" | "successful" | "failed" | "unsure";
  created_at: number; check_at: number;
};
const payments = () => db().collection("payments");
const newId = () => randomUUID().replaceAll("-", ""); // also the idempotency key, at most 32 characters
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* Money in */

/** Asks the customer's phone to approve the payment. */
export async function requestPayment(o: Order, phone: string) {
  const id = newId(), ref = payments().doc(id);
  await db().runTransaction(async (tx) => {
    const order = (await tx.get(db().collection("orders").doc(o.id))).data() as NewOrderDoc;
    const before = (await tx.get(payments().where("order_id", "==", o.id))).docs.map((d) => d.data() as Payment);
    if (order.paid_at) throw new UserError("This order is already paid.");
    const open = before.find((p) => p.status === "pending" && p.created_at > Date.now() - 3 * MINUTE);
    if (open) throw new UserError(`We already sent a request to ${showPhone(open.phone)}. Approve it there, or wait 3 minutes to send a new one.`);
    tx.set(ref, {
      kind: "in", shop_id: o.shop_id, order_id: o.id, phone, amount: order.total, fee: 0, ref: null,
      status: "pending", created_at: Date.now(), check_at: Date.now() + 10_000,
    } satisfies Payment);
  });
  try {
    await ref.update({ ref: await move("cashin", id, phone, o.total) });
  } catch (e) {
    console.error(`Payment ${id} for order ${o.id}: ${message(e)}`);
    // Not knowing is fine here: checkPayment asks again with the same key.
    if (!(e instanceof PaypackError) || !e.refused) return;
    await ref.update({ status: "failed" });
    throw new UserError("Mobile Money did not accept the request. Check the number and try again.");
  }
}

/** The newest request for an order, for the customer's page. */
export async function lastRequest(orderId: string) {
  const s = await payments().where("order_id", "==", orderId).get();
  const p = s.docs.map((d) => ({ ...(d.data() as Payment), id: d.id })).sort((a, b) => b.created_at - a.created_at)[0];
  return p ? { id: p.id, phone: p.phone, status: p.status, open: p.status === "pending" && p.created_at > Date.now() - 3 * MINUTE } : null;
}

/** Records how a payment ended. Safe to call more than once. */
async function settle(id: string, r: Outcome) {
  const ref = payments().doc(id);
  const p = (await ref.get()).data() as Payment;
  if (p.kind === "out") return settlePayout(id, r);
  if (p.status === "successful") return;
  if (!r.ok) return void (await ref.update({ status: "failed" }));
  const o = await markPaid(p.order_id!, { ref: p.ref!, amount: r.amount });
  const fee = r.fee > 0 ? Math.ceil(r.fee) : percentOf(r.amount, PAYPACK_PERCENT);
  await db().runTransaction(async (tx) => {
    if (((await tx.get(ref)).data() as Payment).status === "successful") return;
    tx.update(ref, { status: "successful", fee });
    tx.update(shopRef(p.shop_id), { balance: FieldValue.increment(r.amount - fee), version: FieldValue.increment(1) });
    if (o.payment_ref !== p.ref)
      tx.update(db().collection("orders").doc(o.id), { paid_extra: FieldValue.increment(r.amount) });
  });
  await sendAlert(o.id);
  await payOut(p.shop_id);
}

/* Money out */

/** Sends the shop everything it has earned, when there is enough and nothing is on its way already. */
export async function payOut(shopId: string) {
  if (isTestPayment()) return;
  const id = newId(), ref = payments().doc(id);
  const plan = await db().runTransaction(async (tx) => {
    const shop = (await tx.get(shopRef(shopId))).data() as Shop;
    if (!shop.payout_phone || shop.payout_id || (shop.payout_after ?? 0) > Date.now()) return null;
    const amount = shop.balance ?? 0, phone = shop.payout_phone;
    if (amount < MIN_PAYOUT) return null;
    tx.update(shopRef(shopId), { balance: 0, payout_id: id });
    tx.set(ref, {
      kind: "out", shop_id: shopId, order_id: null, phone, amount, fee: 0, ref: null,
      status: "pending", created_at: Date.now(), check_at: Date.now() + 2 * MINUTE,
    } satisfies Payment);
    return { amount, phone };
  });
  if (!plan) return;
  try {
    await ref.update({ ref: await move("cashout", id, plan.phone, plan.amount) });
  } catch (e) {
    console.error(`Payout ${id} of ${rwf(plan.amount)} for ${shopId}: ${message(e)}`);
    if (e instanceof PaypackError && e.refused) await settlePayout(id, { ok: false, amount: plan.amount, fee: 0 });
    else await ref.update({ status: "unsure" });
  }
}

async function settlePayout(id: string, r: Outcome) {
  const ref = payments().doc(id);
  await db().runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data() as Payment;
    if (p.status === "successful" || p.status === "failed") return;
    tx.update(ref, r.ok ? { status: "successful", fee: r.fee } : { status: "failed" });
    tx.update(shopRef(p.shop_id), {
      balance: FieldValue.increment(r.ok ? 0 : p.amount), payout_id: null,
      // After a refusal, such as too little money at Paypack, wait before trying again.
      payout_after: r.ok ? 0 : Date.now() + 60 * MINUTE, version: FieldValue.increment(1),
    });
  });
}

export async function recentPayouts(shopId: string, limit: number) {
  const s = await payments().where("shop_id", "==", shopId).where("kind", "==", "out").get();
  return s.docs.map((d) => ({ ...(d.data() as Payment), id: d.id })).sort((a, b) => b.created_at - a.created_at).slice(0, limit);
}

/* Finding out how it ended */

/** A signed message from Paypack. */
export async function paypackSays(e: { ref: string; kind: string; client: string; outcome: Outcome | null }) {
  if (!e.outcome) return;
  const known = (await payments().where("ref", "==", e.ref).limit(1).get()).docs[0];
  if (known) return settle(known.id, e.outcome);
  // Paypack's answer to a payout got lost, and this message is the first we hear of its reference.
  if (e.kind !== "CASHOUT") return;
  const lost = (await payments().where("status", "==", "unsure").get()).docs.filter((d) => {
    const p = d.data() as Payment;
    return p.amount === e.outcome!.amount && p.phone === rwandaPhone(e.client);
  });
  if (lost.length !== 1) return;
  await lost[0].ref.update({ ref: e.ref });
  await settlePayout(lost[0].id, e.outcome);
}

/** Asks Paypack about one waiting payment, if it is time to. Two servers never ask at once. */
export async function checkPayment(id: string) {
  const ref = payments().doc(id);
  const p = await db().runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data() as Payment | undefined;
    if (!p || p.status !== "pending" || p.check_at > Date.now()) return null;
    const age = Date.now() - p.created_at;
    tx.update(ref, { check_at: Date.now() + (age < 5 * MINUTE ? 8_000 : age < 60 * MINUTE ? MINUTE : 60 * MINUTE) });
    return p;
  });
  if (!p) return;
  const age = Date.now() - p.created_at;
  try {
    if (!p.ref) {
      // Never repeat a payout that may have gone out. A request to a customer is safe to repeat with its key.
      if (p.kind === "out") await ref.update({ status: "unsure" });
      else if (age < 3 * MINUTE) await ref.update({ ref: await move("cashin", id, p.phone, p.amount) });
      else await ref.update({ status: "failed" });
      return;
    }
    const r = await findOutcome(p.ref);
    if (r) await settle(id, r);
    // Nobody approved it. If money does come later, Paypack's message still counts it.
    else if (p.kind === "in" && age > 60 * MINUTE) await ref.update({ status: "failed" });
  } catch (e) {
    console.error(`Checking payment ${id}: ${message(e)}`);
  }
}

export async function checkMoney() {
  if (isTestPayment()) return;
  const [waiting, owed] = await Promise.all([
    payments().where("status", "==", "pending").limit(50).get(), db().collection("shops").where("balance", ">=", MIN_PAYOUT).get(),
  ]);
  await Promise.all([...waiting.docs.map((d) => checkPayment(d.id)), ...owed.docs.map((d) => payOut(d.id))]);
}
