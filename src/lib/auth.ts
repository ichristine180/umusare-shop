import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, getShop, type Shop } from "./firebase";
import { removePhoneById } from "./push";

const COOKIE = "session";
/** Which saved phone this is, so logging out also stops its notifications. */
export const PUSH_COOKIE = "phone";
const DAY = 86400_000;
const LIFETIME = 14 * DAY; // the longest Firebase allows; renewSession() extends it while the app is in use

/** Owners log in with their phone number. Firebase wants an email, so each number maps to one. */
export const loginEmail = (phone: string) => `${phone}@owner.umusare.invalid`;

async function identity(method: string, body: object) {
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const base = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : "https://identitytoolkit.googleapis.com";
  const res = await fetch(`${base}/v1/accounts:${method}?key=${process.env.FIREBASE_WEB_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ ...body, returnSecureToken: true }),
  });
  const json = await res.json();
  if (res.ok) return { idToken: json.idToken as string };
  return { problem: String(json.error?.message ?? res.status) };
}

/** Returns an error message, or null when the password is right and the session cookie is set. */
export async function signIn(phone: string, password: string): Promise<string | null> {
  const r = await identity("signInWithPassword", { email: loginEmail(phone), password });
  if (r.idToken) {
    await setSession(r.idToken);
    return null;
  }
  if (r.problem!.startsWith("TOO_MANY_ATTEMPTS")) return "Too many tries. Wait a few minutes, then try again.";
  if (/^(INVALID_|EMAIL_NOT_FOUND|MISSING_PASSWORD)/.test(r.problem!)) return "Wrong phone number or password.";
  if (r.problem!.startsWith("USER_DISABLED")) return "This account is switched off.";
  throw new Error(`Firebase login failed: ${r.problem}`);
}

async function setSession(idToken: string) {
  const cookie = await adminAuth().createSessionCookie(idToken, { expiresIn: LIFETIME });
  (await cookies()).set(COOKIE, cookie, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: LIFETIME / 1000,
    secure: (process.env.APP_URL || "").startsWith("https:"),
  });
}

const verified = cache(async () => {
  const cookie = (await cookies()).get(COOKIE)?.value;
  return cookie ? adminAuth().verifySessionCookie(cookie, true).catch(() => null) : null;
});

/** Called when the dashboard opens, so someone who uses the app never gets logged out. */
export async function renewSession() {
  const token = await verified();
  if (!token || Date.now() - token.iat * 1000 < DAY) return;
  const r = await identity("signInWithCustomToken", { token: await adminAuth().createCustomToken(token.uid) });
  if (r.idToken) await setSession(r.idToken);
}

export async function signOut() {
  const jar = await cookies(), phone = jar.get(PUSH_COOKIE)?.value;
  if (phone && /^[0-9a-f]{64}$/.test(phone)) await removePhoneById(phone);
  jar.delete(PUSH_COOKIE);
  jar.delete(COOKIE);
}

export type Owner = { userId: string; phone: string; shop: Shop };

export const currentOwner = cache(async (): Promise<Owner | null> => {
  const token = await verified();
  if (!token || typeof token.shop !== "string") return null;
  const shop = await getShop(token.shop);
  return shop ? { userId: token.uid, phone: (token.email ?? "").split("@")[0], shop } : null;
});

/** Every dashboard page and every owner action starts with this. */
export async function requireOwner(): Promise<Owner> {
  return (await currentOwner()) ?? redirect("/login");
}
