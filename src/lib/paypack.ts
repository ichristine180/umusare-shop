import { createHmac, timingSafeEqual } from "node:crypto";

/** Paypack's Mobile Money API. https://docs.paypack.rw/quickstart/api-reference */
const url = () => process.env.PAYPACK_URL || "https://payments.paypack.rw/api";

/** refused: Paypack answered no, so no money moved. Otherwise we do not know what happened. */
export class PaypackError extends Error {
  constructor(message: string, readonly refused: boolean) { super(message); }
}

async function call(path: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const res = await fetch(url() + path, {
    ...init, signal: AbortSignal.timeout(20_000), cache: "no-store",
    headers: { Accept: "application/json", "Content-Type": "application/json", ...init.headers },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

let access: string | null = null;
async function login() {
  const { PAYPACK_CLIENT_ID: client_id, PAYPACK_CLIENT_SECRET: client_secret } = process.env;
  if (!client_id || !client_secret) throw new PaypackError("PAYPACK_CLIENT_ID or PAYPACK_CLIENT_SECRET is not set", true);
  const r = await call("/auth/agents/authorize", { method: "POST", body: JSON.stringify({ client_id, client_secret }) })
    .catch((e: Error) => { throw new PaypackError(`Paypack login: ${e.message}`, true); });
  if (typeof r.body?.access !== "string") throw new PaypackError(`Paypack login answered ${r.status}`, true);
  return (access = r.body.access);
}

async function api(path: string, init: RequestInit = {}) {
  const go = (token: string) => call(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
    .catch((e: Error) => { throw new PaypackError(`Paypack: ${e.message}`, false); });
  let r = await go(access ?? await login());
  if (r.status === 401) r = await go(await login());
  if (r.status >= 200 && r.status < 300) return r.body;
  throw new PaypackError(`Paypack answered ${r.status}: ${JSON.stringify(r.body)?.slice(0, 300)}`,
    r.status >= 400 && r.status < 500 && r.status !== 408);
}

/** Starts moving money and returns Paypack's reference. The key stops one request from counting twice. */
export async function move(kind: "cashin" | "cashout", key: string, phone: string, amount: number): Promise<string> {
  const body = await api(`/transactions/${kind}`, {
    method: "POST", body: JSON.stringify({ amount, number: phone.replace(/^250/, "0") }),
    headers: { "Idempotency-Key": key, "X-Webhook-Mode": process.env.PAYPACK_MODE || "production" },
  });
  if (typeof body?.ref !== "string") throw new PaypackError("Paypack gave no reference", false);
  return body.ref;
}

export type Outcome = { ok: boolean; amount: number; fee: number };
type Event = { ref: string; kind: string; status: string; amount: number; fee?: number; client?: string };

const outcome = (e: Event): Outcome | null =>
  /^success/i.test(e.status) ? { ok: true, amount: Number(e.amount), fee: Number(e.fee) || 0 }
    : /^fail/i.test(e.status) ? { ok: false, amount: Number(e.amount), fee: 0 } : null;

/** How a transaction ended, or null while it is still waiting. */
export async function findOutcome(ref: string): Promise<Outcome | null> {
  const body = await api(`/events/transactions?ref=${encodeURIComponent(ref)}`);
  const events = Array.isArray(body?.transactions) ? (body.transactions as { data?: Event }[]) : [];
  for (const { data } of events) {
    const r = data?.ref === ref ? outcome(data) : null;
    if (r) return r;
  }
  return null;
}

/** Reads a message that says it is from Paypack. Returns null when the signature does not match. */
export function readWebhook(raw: string, signature: string | null) {
  const secret = process.env.PAYPACK_WEBHOOK_SECRET;
  if (!secret || !signature) return null;
  const ours = createHmac("sha256", secret).update(raw).digest(), theirs = Buffer.from(signature, "base64");
  if (ours.length !== theirs.length || !timingSafeEqual(ours, theirs)) return null;
  const { data } = JSON.parse(raw) as { data?: Event };
  return data?.ref ? { ref: data.ref, kind: data.kind, client: data.client ?? "", outcome: outcome(data) } : null;
}
