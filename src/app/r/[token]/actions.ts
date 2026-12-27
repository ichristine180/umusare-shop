"use server";
import { revalidatePath } from "next/cache";
import { guard } from "@/lib/guard";
import { markDelivered, orderByRiderToken, startTrip } from "@/lib/orders";
import { UserError } from "@/lib/user-error";

async function load(token: string) {
  const o = await orderByRiderToken(token);
  if (!o) throw new UserError("This delivery was given to someone else. Ask the shop.");
  return o;
}
export async function start(token: string) {
  return guard(async () => { await startTrip((await load(token)).id); revalidatePath(`/r/${token}`); });
}
export async function handOver(token: string) {
  return guard(async () => { await markDelivered((await load(token)).id); revalidatePath(`/r/${token}`); });
}
