import { after } from "next/server";
import { orderById, runUpkeep } from "@/lib/orders";

/** Live status. The order's id is long and random, so having it is the permission to see this. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const o = await orderById((await params).token);
  if (!o) return Response.json({ error: "Not found" }, { status: 404 });
  after(runUpkeep);
  const p = o.status === "on_the_way" ? o.position : null;
  return Response.json({ status: o.status, now: Date.now(), rider: p && { lat: p.lat, lng: p.lng, at: p.at } },
    { headers: { "Cache-Control": "no-store" } });
}
