import { z } from "zod";
import { saveRiderPosition } from "@/lib/orders";

const Position = z.object({
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(100_000),
});

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const p = Position.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "Bad position" }, { status: 400 });
  // 410 tells the rider's phone to stop sharing: the trip ended or went to someone else.
  return (await saveRiderPosition((await params).token, p.data))
    ? Response.json({ ok: true }) : Response.json({ error: "Trip closed" }, { status: 410 });
}
