import { orderById } from "@/lib/orders";
import { checkPayment, isTestPayment, lastRequest } from "@/lib/payments";
import { runUpkeep } from "@/lib/upkeep";

/** Live status. The order's id is long and random, so having it is the permission to see this. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  let o = await orderById((await params).token);
  if (!o) return Response.json({ error: "Not found" }, { status: 404 });
  await runUpkeep();
  let request = null;
  if (!isTestPayment() && !o.paid_at) {
    request = await lastRequest(o.id);
    if (request?.status === "pending") {
      await checkPayment(request.id);
      [o, request] = [(await orderById(o.id))!, await lastRequest(o.id)];
    }
  }
  const p = o.status === "on_the_way" ? o.position : null;
  return Response.json({ status: o.status, request: request && request.id + request.status + request.open, now: Date.now(), rider: p && { lat: p.lat, lng: p.lng, at: p.at } },
    { headers: { "Cache-Control": "no-store" } });
}
