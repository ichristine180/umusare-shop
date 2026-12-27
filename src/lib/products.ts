import { db, shopRef } from "./firebase";
import type { Media } from "./media";
import { newToken } from "./token";
import { UserError } from "./user-error";

export type Variant = { id: string; size: string; colour: string; qty: number };
export type ProductDoc = {
  name: string; description: string; price: number; hidden: boolean; deleted: boolean; created_at: number;
  media: Media[]; variants: Variant[];
};
export type Product = ProductDoc & { id: string; stock: number };

export const productsOf = (shopId: string) => shopRef(shopId).collection("products");
const fill = (id: string, d: ProductDoc): Product => ({ ...d, id, stock: d.variants.reduce((s, v) => s + v.qty, 0) });

export async function listProducts(shopId: string, opts: { includeHidden?: boolean } = {}) {
  const all = await productsOf(shopId).where("deleted", "==", false).get();
  return all.docs.map((d) => fill(d.id, d.data() as ProductDoc))
    .filter((p) => opts.includeHidden || !p.hidden).sort((a, b) => b.created_at - a.created_at);
}
export async function getProduct(shopId: string, id: string) {
  if (!/^\w{1,40}$/.test(id)) return undefined;
  const d = (await productsOf(shopId).doc(id).get()).data() as ProductDoc | undefined;
  return d && !d.deleted ? fill(id, d) : undefined;
}

export type ProductInput = {
  name: string; description: string; price: number; media: Media[];
  /** was: the quantity shown when the form was opened, so sales made meanwhile are not undone. */
  variants: { size: string; colour: string; qty: number; was: number }[];
};

export async function saveProduct(shopId: string, id: string | null, input: ProductInput): Promise<string> {
  const ref = id ? productsOf(shopId).doc(id) : productsOf(shopId).doc();
  const { name, description, price, media } = input;
  await db().runTransaction(async (tx) => {
    const old = id ? ((await tx.get(ref)).data() as ProductDoc | undefined) : undefined;
    if (id && (!old || old.deleted)) throw new UserError("This product no longer exists.");
    const variants = input.variants.map(({ size, colour, qty, was }): Variant => {
      const v = old?.variants.find((x) => x.size === size && x.colour === colour);
      return v ? { ...v, qty: Math.max(0, v.qty + qty - was) } : { id: newToken().slice(0, 10), size, colour, qty };
    });
    if (old) tx.update(ref, { name, description, price, media, variants });
    else tx.set(ref, { name, description, price, media, variants, hidden: false, deleted: false, created_at: Date.now() } satisfies ProductDoc);
  });
  return ref.id;
}
