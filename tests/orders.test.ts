import assert from "node:assert/strict";
import { before, test } from "node:test";
import { db, getShop, shopRef, type Shop } from "../src/lib/firebase";
import { matchesOrder, rwandaPhone } from "../src/lib/format";
import {
  addReview, assignRider, cancelOrder, claimPaid, createOrder, expireUnpaid, isLate, markDelivered, markPaid, markReceived,
  orderById, orderByRiderToken, saveRiderPosition, setReviewHidden, startTrip,
} from "../src/lib/orders";
import { getProduct, saveProduct } from "../src/lib/products";
import { momoCode, momoDial } from "../src/lib/momo";

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Run with npm test, which starts the emulator.");

let shop: Shop;
const HOUR = 3600_000;
const rider = { id: "250780000009", name: "Eric", phone: "250780000009" };

before(async () => {
  const id = `t${Date.now()}`;
  await shopRef(id).set({ name: "Test", notify_phone: "250780000001", contact_phone: "250780000001", delivery_fee: 1000,
    late_after_hours: 24, last_order_number: 0, rating_sum: 0, rating_count: 0, version: 0 });
  shop = (await getShop(id))!;
});
const product = async (qty: number) => (await getProduct(shop.id, await saveProduct(shop.id, null, {
  name: "Dress", description: "", price: 18000, media: [], variants: [{ size: "M", colour: "", qty, was: 0 }],
})))!;
let phone = 250780100000;
const order = (p: { id: string; variants: { id: string }[] }, qty = 1) => createOrder(shop, {
  name: "Aline", phone: String(++phone), address: "Kimironko", items: [{ productId: p.id, variantId: p.variants[0].id, qty }] });
const stock = async (id: string) => (await getProduct(shop.id, id))!.stock;
const paid = async (qty = 1) => { const p = await product(5), o = await order(p, qty); return { p, o: await markPaid(o.id, { ref: "x", amount: o.total }) }; };

test("the last piece can only be sold once, even at the same moment", async () => {
  const p = await product(1);
  const r = await Promise.allSettled([order(p), order(p), order(p)]);
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(await stock(p.id), 0);
});

test("totals come from the server and numbers go up", async () => {
  const p = await product(5), a = await order(p, 2), b = await order(p);
  assert.equal(a.total, 37000);
  assert.equal(b.number, a.number + 1);
  assert.equal(await stock(p.id), 2);
});

test("a repeated payment changes nothing", async () => {
  const { p, o } = await paid();
  const again = await markPaid(o.id, { ref: "y", amount: o.total });
  assert.equal(again.payment_ref, "x");
  assert.equal(await stock(p.id), 4);
});

test("too little money does not mark an order paid", async () => {
  const o = await order(await product(1));
  await assert.rejects(markPaid(o.id, { ref: "x", amount: o.total - 1 }));
  assert.equal((await orderById(o.id))!.status, "pending_payment");
});

test("unpaid clothes go back on sale once", async () => {
  const p = await product(1), o = await order(p);
  await Promise.all([expireUnpaid(Date.now() + 3 * HOUR), expireUnpaid(Date.now() + 3 * HOUR)]);
  assert.equal((await orderById(o.id))!.status, "expired");
  assert.equal(await stock(p.id), 1);
});

test("late money keeps the order, and flags it when the piece is gone", async () => {
  const p = await product(1), first = await order(p);
  await expireUnpaid(Date.now() + 3 * HOUR);
  await order(p);
  const late = await markPaid(first.id, { ref: "x", amount: first.total });
  assert.equal(late.status, "paid");
  assert.equal(late.stock_problem, true);
  await cancelOrder(first.id);
  assert.equal(await stock(p.id), 0, "cancelling must not invent stock");
});

test("cancelling a paid order returns the clothes", async () => {
  const { p, o } = await paid(2);
  assert.equal(await stock(p.id), 3);
  await cancelOrder(o.id);
  assert.equal(await stock(p.id), 5);
  await assert.rejects(cancelOrder(o.id));
});

test("editing quantities does not undo a sale made meanwhile", async () => {
  const p = await product(5);
  await order(p);
  await saveProduct(shop.id, p.id, { ...p, variants: [{ size: "M", colour: "", qty: 7, was: 5 }] });
  assert.equal(await stock(p.id), 6);
});

test("trip: rider link, position, delivery, receipt, review", async () => {
  const { o } = await paid();
  await assert.rejects(markReceived(o.id), /not been sent/);
  const given = await assignRider(o.id, rider);
  assert.equal(given.rider!.phone, rider.phone);
  const link = given.rider_token!;
  const spot = { lat: -1.95, lng: 30.06, accuracy: 10 };
  assert.equal(await saveRiderPosition(link, spot), false, "not before the trip starts");
  await startTrip(o.id);
  assert.equal(await saveRiderPosition(link, spot), true);

  const moved = await assignRider(o.id, { ...rider, id: "2", name: "Pat" });
  assert.equal(await orderByRiderToken(link), undefined, "the old rider's link stops working");
  assert.equal(moved.position, null);
  await startTrip(o.id);
  await saveRiderPosition(moved.rider_token!, spot);
  const done = await markDelivered(o.id);
  assert.equal(done.position, null, "position is erased after delivery");
  assert.equal(await saveRiderPosition(moved.rider_token!, spot), false);
  await assert.rejects(addReview(o.id, 5, ""), /received first/);
  await markReceived(o.id);
  await addReview(o.id, 4, "Good");
  await assert.rejects(addReview(o.id, 1, ""), /already/);
  assert.equal((await getShop(shop.id))!.rating_count, 1);
  await setReviewHidden(o.id, true);
  assert.equal((await getShop(shop.id))!.rating_sum, 0);
});

test("late means paid longer ago than the shop allows", async () => {
  const { o } = await paid();
  assert.equal(isLate(o, shop, o.paid_at! + 23 * HOUR), false);
  assert.equal(isLate(o, shop, o.paid_at! + 25 * HOUR), true);
});

test("three unpaid orders per phone is the limit", async () => {
  const p = await product(9);
  const again = () => createOrder(shop, { name: "A", phone: "250789999999", address: "Remera", items: [{ productId: p.id, variantId: p.variants[0].id, qty: 1 }] });
  await again(); await again(); await again();
  await assert.rejects(again(), /3 unpaid/);
  await db().recursiveDelete(shopRef(shop.id));
});

test("Rwandan phone numbers in every usual form", () => {
  for (const s of ["0781234567", "+250 781 234 567", "781234567", "00250781234567"]) assert.equal(rwandaPhone(s), "250781234567");
  for (const s of ["", "0601234567", "078123456", "+14155550100"]) assert.equal(rwandaPhone(s), null);
});

test("search finds an order by number or customer mobile", () => {
  const o = { number: 12, customer_phone: "250788123456" };
  for (const q of ["12", "012", "#12", " #012 ", "0788123456", "0788 123 456", "788123456", "+250 788 123 456", "00250788123456", "3456", "0788"])
    assert.ok(matchesOrder(o, q), q);
  for (const q of ["", "1", "#1", "123", "#0788", "0788123457", "Aline", "12a"]) assert.ok(!matchesOrder(o, q), q);
});

test("saying it is paid keeps the clothes but does not mark the order paid", async () => {
  await shopRef(shop.id).set({ ...shop });
  const p = await product(3), o = await order(p);
  const said = await claimPaid(o.id);
  assert.equal(said.status, "pending_payment"); assert.equal(said.paid_at, null);
  await expireUnpaid(Date.now() + 3 * HOUR);
  assert.equal((await orderById(o.id))!.status, "pending_payment");
  await expireUnpaid(Date.now() + 49 * HOUR);
  assert.equal((await orderById(o.id))!.status, "expired");
  assert.equal(await stock(p.id), 3);
  const late = await order(p);
  await expireUnpaid(Date.now() + 3 * HOUR);
  await assert.rejects(claimPaid(late.id), /closed/);
  await db().recursiveDelete(shopRef(shop.id));
});

test("MoMo numbers and codes", () => {
  assert.equal(momoCode("078 123 4567"), "250781234567"); assert.equal(momoCode("12 34 56"), "123456"); assert.equal(momoCode("abc"), null);
  assert.equal(momoDial("250781234567", 22000), "*182*1*1*0781234567*22000#");
  assert.equal(momoDial("123456", 500), "*182*8*1*123456*500#");
  assert.equal(momoDial("250731234567", 500), null);
});
