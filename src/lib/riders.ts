import { shopRef } from "./firebase";
import type { Rider } from "./orders";

export const ridersOf = (shopId: string) => shopRef(shopId).collection("riders");

export async function listRiders(shopId: string) {
  const s = await ridersOf(shopId).get();
  return s.docs.map((d) => ({ ...(d.data() as Omit<Rider, "id">), id: d.id })).sort((a, b) => a.name.localeCompare(b.name));
}
export async function getRider(shopId: string, id: string): Promise<Rider | undefined> {
  if (!/^\d{9,15}$/.test(id)) return undefined;
  const s = await ridersOf(shopId).doc(id).get();
  return s.exists ? { ...(s.data() as Omit<Rider, "id">), id } : undefined;
}
