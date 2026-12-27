import { after } from "next/server";
import { currentOwner } from "@/lib/auth";
import { runUpkeep } from "@/lib/orders";

/** Tells an open dashboard whether anything changed. */
export async function GET() {
  const owner = await currentOwner();
  if (!owner) return Response.json({ error: "Please log in again." }, { status: 401 });
  after(runUpkeep);
  return Response.json({ version: owner.shop.version }, { headers: { "Cache-Control": "no-store" } });
}
