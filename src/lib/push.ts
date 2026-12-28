import { createHash } from "node:crypto";
import { generateVAPIDKeys, sendNotification, WebPushError } from "web-push";
import { z } from "zod";
import { db } from "./firebase";

/**
 * Notifications on phones, through the browser's own push service. No account needed.
 * A target is who asked: "shop:<id>" for the owner's phones, "order:<id>" for one customer.
 */
type Keys = { publicKey: string; privateKey: string };
type Saved = { target: string; endpoint: string; keys: { p256dh: string; auth: string }; created_at: number };
const saved = () => db().collection("push");
const MAX_PHONES = 10;

let keys: Promise<Keys> | undefined;
/** Made once and kept in the database, which only this server can read. New keys would silence every phone. */
const loadKeys = () => (keys ??= db().runTransaction(async (tx) => {
  const ref = db().collection("config").doc("push"), old = (await tx.get(ref)).data() as Keys | undefined;
  if (old) return old;
  const made = generateVAPIDKeys();
  tx.set(ref, made);
  return made;
}).catch((e) => { keys = undefined; throw e; }));
export const pushKey = async () => (await loadKeys()).publicKey;

/** Only the browsers' push services, so nobody can make this server call another address. */
const HOSTS = /(^|\.)(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const isPushService = (s: string) => {
  const u = URL.parse(s);
  return u?.protocol === "https:" && (HOSTS.test(u.hostname) || (!!process.env.FIRESTORE_EMULATOR_HOST && u.hostname === "localhost"));
};
export const Subscription = z.object({
  endpoint: z.string().max(1000).refine(isPushService),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
const idOf = (target: string, endpoint: string) => createHash("sha256").update(`${target} ${endpoint}`).digest("hex");

/** Returns the id of the saved phone, or null when the browser sent something unexpected. */
export async function addPhone(target: string, input: unknown): Promise<string | null> {
  const s = Subscription.safeParse(input);
  if (!s.success) return null;
  const id = idOf(target, s.data.endpoint);
  await saved().doc(id).set({ target, ...s.data, created_at: Date.now() } satisfies Saved);
  const all = (await saved().where("target", "==", target).get()).docs.sort((a, b) => b.data().created_at - a.data().created_at);
  await Promise.all(all.slice(MAX_PHONES).map((d) => d.ref.delete()));
  return id;
}
export const removePhone = (target: string, endpoint: string) => saved().doc(idOf(target, endpoint)).delete();
export const removePhoneById = (id: string) => saved().doc(id).delete();
export async function removeOtherPhones(target: string, keep: string | undefined) {
  const all = await saved().where("target", "==", target).get();
  await Promise.all(all.docs.filter((d) => d.id !== keep).map((d) => d.ref.delete()));
}

/** Never throws: an order must not fail because a notification did. Returns how many phones got it. */
export async function notify(target: string, message: { title: string; body: string; url: string; tag: string }): Promise<number> {
  try {
    const [{ publicKey, privateKey }, phones] = await Promise.all([loadKeys(), saved().where("target", "==", target).get()]);
    const app = process.env.APP_URL || "", subject = app.startsWith("https:") ? app : "https://example.com";
    const sent = await Promise.all(phones.docs.map(async (d) => {
      const { endpoint, keys } = d.data() as Saved;
      try {
        await sendNotification({ endpoint, keys }, JSON.stringify(message),
          { vapidDetails: { subject, publicKey, privateKey }, TTL: 24 * 3600, urgency: "high", timeout: 10_000 });
        return true;
      } catch (e) {
        // The person removed the app or turned notifications off.
        if (e instanceof WebPushError && [404, 410].includes(e.statusCode)) await d.ref.delete();
        else console.error(`Notification to ${target.split(":")[0]} failed: ${e instanceof WebPushError ? `${e.statusCode} ${e.body}` : (e as Error).message}`);
        return false;
      }
    }));
    return sent.filter(Boolean).length;
  } catch (e) {
    console.error(`Notifications failed: ${(e as Error).message}`);
    return 0;
  }
}
