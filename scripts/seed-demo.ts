/** Fills a demo shop with sample clothes and orders, for showing the app. */
import { db, getShop } from "../src/lib/firebase";
import { addReview, assignRider, createOrder, markDelivered, markPaid, markReceived } from "../src/lib/orders";
import { saveProduct } from "../src/lib/products";
import { ridersOf } from "../src/lib/riders";
import { createOwner } from "./create-owner";

const HOUR = 3600_000;
async function main() {
  if (await getShop("demo")) throw new Error("The demo shop already exists.");
  await createOwner({ shop: "Demo Boutique", slug: "demo", phone: "0780000001", password: "demo-shop-1" });
  const shop = (await getShop("demo"))!;
  const add = (name: string, price: number, picture: string, description: string, sizes: string[], colours: string[], qty: number) =>
    saveProduct(shop.id, null, { name, price, description, media: [{ kind: "image", id: `/demo/${picture}.webp` }],
      variants: sizes.flatMap((size) => (colours.length ? colours : [""]).map((colour) => ({ size, colour, qty, was: 0 }))) });
  const p: string[] = [];
  p.push(await add("Pleated midi skirt", 15000, "skirt", "Elastic waist. Falls below the knee.", ["S", "M", "L"], ["Navy"], 4));
  p.push(await add("Linen shirt", 14000, "shirt", "Light and loose. Wash cold.", ["M", "L", "XL"], ["White"], 3));
  p.push(await add("Kitenge maxi dress", 32000, "maxi", "Handmade in Kigali, fully lined.", ["M"], [], 1));
  p.push(await add("Wrap dress", 18000, "wrap", "Soft crepe with a tie waist.", ["S", "M", "L"], ["Orange", "Navy"], 3));
  p.push(await add("Wide trousers", 20000, "trousers", "High waist, side pockets.", ["36", "38", "40"], ["Sand"], 2));
  p.push(await add("Evening dress", 45000, "evening", "Floor length.", ["S", "M"], ["Rust"], 2));
  const riders = [{ name: "Eric", phone: "250780000011" }, { name: "Patrick", phone: "250780000012" }];
  for (const r of riders) await ridersOf(shop.id).doc(r.phone).set(r);

  const order = async (product: number, name: string, tail: string, address: string, hoursAgo: number) => {
    const d = (await db().doc(`shops/demo/products/${p[product]}`).get()).data()!;
    const o = await createOrder(shop, { name, phone: `2507800001${tail}`, address, items: [{ productId: p[product], variantId: d.variants[1]?.id ?? d.variants[0].id, qty: 1 }] });
    await markPaid(o.id, { ref: `TEST-${o.number}`, amount: o.total });
    await db().doc(`orders/${o.id}`).update({ created_at: Date.now() - hoursAgo * HOUR - 120_000, paid_at: Date.now() - hoursAgo * HOUR });
    return o.id;
  };
  const done = await order(0, "Diane Uwase", "21", "Remera, Giporoso", 70);
  await assignRider(done, { ...riders[0], id: riders[0].phone });
  await markDelivered(done);
  await db().doc(`orders/${done}`).update({ delivered_at: Date.now() - 66 * HOUR });
  await markReceived(done);
  await addReview(done, 5, "Arrived the same day and fits well.");
  await order(3, "Aline Mukamana", "22", "Kimironko, near the market", 31);
  const given = await order(4, "Grace Ingabire", "23", "Kacyiru, opposite the hospital", 5);
  await assignRider(given, { ...riders[1], id: riders[1].phone });
  await order(1, "Sandrine Keza", "24", "Nyamirambo, by the stadium", 1);
  console.log("Demo shop ready.\n  Shop:  /s/demo\n  Login: 0780000001 / demo-shop-1");
}
main().catch((e) => { console.error(e.message); process.exit(1); });
