import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { HEAD, POST } from "../src/app/api/paypack/route";
import { customerFee } from "../src/lib/fees";
import { db, getShop, shopRef, type Shop } from "../src/lib/firebase";
import { createOrder, markPaid, orderById } from "../src/lib/orders";
import { checkMoney, checkPayment, lastRequest, payOut, recentPayouts, requestPayment } from "../src/lib/payments";
import { saveProduct, getProduct } from "../src/lib/products";

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Run with npm test, which starts the emulator.");

/** Stands in for Paypack. No real money. */
type Tx = { ref: string; kind: string; amount: number; client: string; key: string; status: string; fee: number };
const paypack = { txs: [] as Tx[], logins: 0, answer: "ok" as "ok" | "refuse" | "lose", expired: false };
const server = createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c)).on("end", () => {
    const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    const url = new URL(req.url!, "http://x");
    if (url.pathname.endsWith("/authorize")) { paypack.logins++; paypack.expired = false; return send(200, { access: "token", refresh: "r" }); }
    if (paypack.expired || req.headers.authorization !== "Bearer token") return send(401, {});
    if (url.pathname.endsWith("/events/transactions")) {
      const t = paypack.txs.find((t) => t.ref === url.searchParams.get("ref"));
      return send(200, { transactions: t ? [{ data: { ...t, status: "pending" } }, ...(t.status === "pending" ? [] : [{ data: t }])] : [] });
    }
    if (paypack.answer === "refuse") return send(400, { message: "no" });
    const b = JSON.parse(raw), key = String(req.headers["idempotency-key"]);
    let t = paypack.txs.find((t) => t.key === key);
    if (!t) paypack.txs.push(t = { ref: `ref-${key}`, kind: url.pathname.endsWith("cashin") ? "CASHIN" : "CASHOUT", amount: b.amount, client: b.number, key, status: "pending", fee: 0 });
    if (paypack.answer === "lose") return req.socket.destroy();
    send(200, { ref: t.ref, status: "pending", amount: t.amount, kind: t.kind });
  });
});
const last = () => paypack.txs.at(-1)!;
const payouts = () => paypack.txs.filter((t) => t.kind === "CASHOUT");
const webhook = (t: Tx, secret = "hook") => {
  const body = JSON.stringify({ event_id: "e", event_kind: "transaction:processed", data: t });
  return POST(new Request("http://x/api/paypack", { method: "POST", body, headers: { "X-Paypack-Signature": createHmac("sha256", secret).update(body).digest("base64") } }));
};
const finish = (t: Tx, status = "successful") => { t.status = status; t.fee = t.kind === "CASHIN" && status === "successful" ? t.amount * 0.025 : 0; return webhook(t); };

let shop: Shop, phone = 250780200000;
const order = async (price: number) => {
  const id = await saveProduct(shop.id, null, { name: "Dress", description: "", price, media: [], variants: [{ size: "M", colour: "", qty: 5, was: 0 }] });
  const p = (await getProduct(shop.id, id))!;
  return createOrder(shop, { name: "Aline", phone: String(++phone), address: "Remera", items: [{ productId: id, variantId: p.variants[0].id, qty: 1 }] });
};
const pay = async (price: number) => { const o = await order(price); await requestPayment(o, o.customer_phone); return { o, t: last() }; };
const balance = async () => (await getShop(shop.id))!.balance ?? 0;
const due = async (id: string, minutesOld = 0) => {
  const ref = db().collection("payments").doc(id), p = (await ref.get()).data()!;
  await ref.update({ check_at: 0, created_at: p.created_at - minutesOld * 60_000 });
};

before(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  Object.assign(process.env, { PAYMENT_PROVIDER: "paypack", PAYPACK_URL: `http://127.0.0.1:${(server.address() as { port: number }).port}/api`,
    PAYPACK_CLIENT_ID: "id", PAYPACK_CLIENT_SECRET: "secret", PAYPACK_WEBHOOK_SECRET: "hook" });
  const id = `pay${Date.now()}`;
  await shopRef(id).set({ name: "Test", notify_phone: "250780000001", contact_phone: "250780000001", delivery_fee: 0,
    late_after_hours: 24, last_order_number: 0, rating_sum: 0, rating_count: 0, version: 0 });
  shop = (await getShop(id))!;
});
after(async () => { await db().recursiveDelete(shopRef(shop.id)); await db().recursiveDelete(db().collection("payments")); server.close(); });

test("the customer pays half of Paypack's fee on top, and it is never rounded down", async () => {
  assert.equal(customerFee(20_000), 250);
  assert.equal(customerFee(19_500), 244);
  const o = await order(8000);
  assert.equal(o.pay_fee, 100); assert.equal(o.total, 8100);
});

test("a signed message from Paypack marks the order paid once, and the shop gets what is left", async () => {
  const { o, t } = await pay(4000);
  assert.equal(t.amount, 4050); assert.match(t.client, /^078\d{7}$/); assert.ok(t.key.length <= 32);
  assert.equal(HEAD().status, 200);
  t.status = "successful"; t.fee = 101.25;
  assert.equal((await webhook(t, "wrong")).status, 401);
  assert.equal((await orderById(o.id))!.status, "pending_payment");
  await Promise.all([webhook(t), webhook(t)]); await webhook(t);
  const paid = (await orderById(o.id))!;
  assert.equal(paid.status, "paid"); assert.equal(paid.payment_ref, t.ref); assert.equal(paid.paid_extra, undefined);
  assert.equal(await balance(), 4050 - 102);
});

test("a second request waits for the first, and a failed one can be tried again", async () => {
  const { o, t } = await pay(1000), before = await balance();
  await assert.rejects(requestPayment(o, o.customer_phone), /already sent/);
  await finish(t, "failed");
  assert.equal((await orderById(o.id))!.status, "pending_payment");
  assert.equal((await lastRequest(o.id))!.status, "failed");
  paypack.expired = true; // the login ran out: the app logs in again by itself
  await requestPayment(o, "250730000001");
  assert.equal(last().client, "0730000001");
  // Paypack's message never comes, so the app asks.
  last().status = "successful"; last().fee = 25;
  const { id } = (await lastRequest(o.id))!;
  await checkPayment(id);
  assert.equal((await orderById(o.id))!.status, "pending_payment", "not time to ask yet");
  await due(id); await checkPayment(id);
  assert.equal((await orderById(o.id))!.status, "paid");
  assert.equal(await balance(), before + 1013 - 25);
  await assert.rejects(requestPayment(o, o.customer_phone), /already paid/);
});

test("a refused or lost request never blocks the customer or charges twice", async () => {
  const o = await order(1000), n = paypack.txs.length;
  paypack.answer = "refuse";
  await assert.rejects(requestPayment(o, o.customer_phone), /did not accept/);
  paypack.answer = "lose";
  await requestPayment(o, o.customer_phone);
  paypack.answer = "ok";
  const { id } = (await lastRequest(o.id))!;
  await due(id); await checkPayment(id); // asks again with the same key
  assert.equal(paypack.txs.length, n + 1);
  await finish(last());
  assert.equal((await orderById(o.id))!.status, "paid");
});

test("money for an order that is already paid is counted and shown to give back", async () => {
  const { o, t } = await pay(1000);
  await markPaid(o.id, { ref: "Confirmed by owner", amount: o.total });
  await finish(t);
  assert.equal((await orderById(o.id))!.paid_extra, o.total);
});

test("payouts wait for a number and 10,000 RWF, then send everything once", async () => {
  await shopRef(shop.id).update({ balance: 9999 });
  await payOut(shop.id);
  await shopRef(shop.id).update({ payout_phone: "250788000001" });
  await payOut(shop.id);
  assert.equal(payouts().length, 0);
  const { t } = await pay(20_000);
  t.status = "successful"; t.fee = 506.25;
  await Promise.all([webhook(t), webhook(t)]); await checkMoney();
  assert.equal(payouts().length, 1);
  assert.equal(last().amount, 9999 + 20_250 - 507); assert.equal(last().client, "0788000001");
  assert.equal(await balance(), 0);
  // More money comes while the first payout is on its way.
  await shopRef(shop.id).update({ balance: 15_000 });
  await payOut(shop.id);
  assert.equal(payouts().length, 1);
  await finish(last()); await finish(last());
  assert.equal(await balance(), 15_000);
  await checkMoney();
  assert.equal(payouts().length, 2);
  // Paypack fails it, for example because our account there is empty.
  await finish(last(), "failed"); await finish(last(), "failed");
  assert.equal(await balance(), 15_000);
  await payOut(shop.id);
  assert.equal(payouts().length, 2, "waits an hour first");
  paypack.answer = "refuse";
  await shopRef(shop.id).update({ payout_after: 0 });
  await payOut(shop.id);
  paypack.answer = "ok";
  assert.equal(await balance(), 15_000);
});

test("a payout whose answer is lost is never sent again", async () => {
  await shopRef(shop.id).update({ payout_after: 0 });
  const n = payouts().length;
  paypack.answer = "lose";
  await payOut(shop.id);
  paypack.answer = "ok";
  assert.equal(payouts().length, n + 1);
  const [p] = await recentPayouts(shop.id, 1);
  assert.equal(p.status, "unsure");
  await shopRef(shop.id).update({ balance: 50_000 });
  await due(p.id, 120); await checkPayment(p.id); await checkMoney(); await payOut(shop.id);
  assert.equal(payouts().length, n + 1);
  // Paypack's message settles it, and the next payout can go.
  await finish(last());
  assert.equal((await recentPayouts(shop.id, 9)).find((x) => x.id === p.id)!.status, "successful");
  await checkMoney();
  assert.equal(last().amount, 50_000);
});
