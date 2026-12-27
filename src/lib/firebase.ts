import { cert, getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

/** Only the server talks to Firebase. firestore.rules refuses everyone else. */
function app() {
  const existing = getApps()[0];
  if (existing) return existing;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not set. See the README.");
  if (process.env.FIRESTORE_EMULATOR_HOST) return initializeApp({ projectId });
  const { FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: key } = process.env;
  return initializeApp({
    projectId,
    // On Google's own hosting there is no key to set.
    credential: clientEmail && key
      ? cert({ projectId, clientEmail, privateKey: key.replace(/\\n/g, "\n") }) : applicationDefault(),
  });
}
const store = globalThis as unknown as { __fs?: Firestore };
export const db = () => (store.__fs ??= getFirestore(app()));
export const adminAuth = () => getAuth(app());

export type Shop = {
  id: string; name: string; notify_phone: string; contact_phone: string;
  delivery_fee: number; late_after_hours: number;
  last_order_number: number; rating_sum: number; rating_count: number;
  /** RWF earned through Paypack and not sent to the shop yet. */
  balance?: number;
  /** Where the money goes. Set by us, not in the app, so a stolen login cannot redirect it. */
  payout_phone?: string;
  payout_id?: string | null; payout_after?: number;
  /** Goes up on every order change, so an open dashboard knows when to refresh. */
  version: number;
};
export const shopRef = (id: string) => db().collection("shops").doc(id);

/** The document id doubles as the name in the shop's web address. */
export async function getShop(id: string): Promise<Shop | undefined> {
  if (!/^[a-z0-9-]{1,60}$/.test(id)) return undefined;
  const s = await shopRef(id).get();
  return s.exists ? ({ ...s.data(), id } as Shop) : undefined;
}
