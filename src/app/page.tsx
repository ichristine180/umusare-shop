import { redirect } from "next/navigation";
import { db } from "@/lib/firebase";

export const dynamic = "force-dynamic";

/** With one shop, the bare address is that shop. */
export default async function Home() {
  const shops = await db().collection("shops").limit(2).get();
  redirect(shops.size === 1 ? `/s/${shops.docs[0].id}` : "/login");
}
