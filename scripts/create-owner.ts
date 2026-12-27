/**
 * Creates a shop and its owner's login, or gives an existing owner a new password.
 *   npm run create-owner -- --shop "Shop name" --phone 0781234567
 * Options: --slug my-shop  --password "..."  --notify 078...  --fee 1500
 */
import { randomInt } from "node:crypto";
import { parseArgs } from "node:util";
import { loginEmail } from "../src/lib/auth";
import { adminAuth, getShop, shopRef, type Shop } from "../src/lib/firebase";
import { rwandaPhone } from "../src/lib/format";

export async function createOwner(v: { shop: string; phone: string; slug?: string; password?: string; notify?: string; fee?: number }) {
  const phone = rwandaPhone(v.phone), notify = rwandaPhone(v.notify ?? v.phone);
  if (!phone || !notify) throw new Error("Use a phone number like 0781234567.");
  const id = v.slug ?? v.shop.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const password = v.password ?? Array.from({ length: 10 }, () => letters[randomInt(letters.length)]).join("");

  const email = loginEmail(phone);
  const user = await adminAuth().getUserByEmail(email).catch(() => null);
  if (user && user.customClaims?.shop !== id) throw new Error(`${v.phone} already belongs to the shop "${user.customClaims?.shop}". Pass --slug ${user.customClaims?.shop} to reset that password.`);
  const isNew = !(await getShop(id));
  if (!isNew && !user) throw new Error(`The address "${id}" is taken. Choose another with --slug.`);
  if (isNew) {
    const { id: _, ...doc }: Shop = {
      id, name: v.shop, notify_phone: notify, contact_phone: phone, delivery_fee: v.fee ?? 1500, late_after_hours: 24,
      last_order_number: 0, rating_sum: 0, rating_count: 0, version: 0,
    };
    await shopRef(id).set(doc);
  }
  if (user) await adminAuth().updateUser(user.uid, { password });
  else await adminAuth().setCustomUserClaims((await adminAuth().createUser({ email, password })).uid, { shop: id });
  return { id, phone, password, isNew };
}

if (process.argv[1]?.endsWith("create-owner.ts")) {
  const { values } = parseArgs({ options: { shop: { type: "string" }, phone: { type: "string" }, slug: { type: "string" }, password: { type: "string" }, notify: { type: "string" }, fee: { type: "string" } } });
  if (!values.shop || !values.phone) {
    console.error('Usage: npm run create-owner -- --shop "Shop name" --phone 0781234567');
    process.exit(1);
  }
  createOwner({ ...values, shop: values.shop, phone: values.phone, fee: values.fee ? Number(values.fee) : undefined }).then((r) => {
    console.log(`${r.isNew ? "Shop created" : "Password changed"}.\n  Log in:   ${process.env.APP_URL || "http://localhost:3000"}/login\n  Phone:    ${values.phone}\n  Password: ${r.password}\n  Shop:     ${process.env.APP_URL || "http://localhost:3000"}/s/${r.id}`);
  }, (e) => { console.error(e.message); process.exit(1); });
}
