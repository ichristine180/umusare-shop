import { currentOwner } from "@/lib/auth";
import { runUpkeep } from "@/lib/upkeep";

/** Tells an open dashboard whether anything changed. */
export async function GET() {
  const owner = await currentOwner();
  if (!owner) return Response.json({ error: "Please log in again." }, { status: 401 });
  await runUpkeep();
  return Response.json({ version: owner.shop.version }, { headers: { "Cache-Control": "no-store" } });
}
