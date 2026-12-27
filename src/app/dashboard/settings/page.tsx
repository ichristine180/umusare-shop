import Link from "next/link";
import { logout } from "@/app/login/actions";
import { ShareButton } from "@/components/client-bits";
import { ActionForm, Submit } from "@/components/form";
import { requireOwner } from "@/lib/auth";
import { rwf, showPhone, when } from "@/lib/format";
import { isTestPayment, MIN_PAYOUT, recentPayouts } from "@/lib/payments";
import { whatsappConnected } from "@/lib/whatsapp";
import { changePassword, saveSettings, sendTestAlert } from "../actions";

export default async function Settings() {
  const { shop } = await requireOwner();
  const url = `${process.env.APP_URL || "http://localhost:3000"}/s/${shop.id}`;
  const connected = whatsappConnected();
  const payouts = isTestPayment() ? null : await recentPayouts(shop.id, 5);
  return (
    <div className="space-y-8">
      <div>
        <h1>{shop.name}</h1>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link href="/dashboard/riders" className="btn-line">Riders</Link>
          <Link href="/dashboard/reviews" className="btn-line">Reviews</Link>
          <Link href={`/s/${shop.id}`} className="btn-line">See my shop</Link>
          <ShareButton url={url} text={`Order from ${shop.name} here:`} label="Share my shop" />
        </div>
      </div>
      {payouts && (
        <section>
          <h2>Your money</h2>
          <p className="mt-1 text-2xl font-bold">{rwf(shop.balance ?? 0)}</p>
          <p className="text-soft">Waiting to be sent{shop.payout_phone ? ` to ${showPhone(shop.payout_phone)}` : ""}, after Paypack&apos;s fee. It is sent by itself once there is {rwf(MIN_PAYOUT)} or more.</p>
          <ul className="mt-3 divide-y divide-line">
            {payouts.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 py-2"><span>{rwf(p.amount)}<span className="block text-sm text-soft">{when(p.created_at)}, {showPhone(p.phone)}</span></span>
                <span className={p.status === "failed" || p.status === "unsure" ? "font-semibold text-alert" : "text-soft"}>
                  {{ pending: "On its way", successful: "Sent", failed: "Not sent, we try again", unsure: "Being checked" }[p.status]}</span></li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>WhatsApp alerts</h2>
        <p className="mt-1 text-soft">{connected ? `Every paid order is sent to ${showPhone(shop.notify_phone)}.` : "Not connected yet. Paid orders still appear in the “To deliver” list."}</p>
        {connected && <ActionForm action={sendTestAlert} className="mt-3"><Submit className="btn-line w-full" busy="Sending…">Send a test alert</Submit></ActionForm>}
      </section>
      <section>
        <h2>Shop details</h2>
        <ActionForm action={saveSettings} className="mt-3 space-y-4">
          <div><label className="label" htmlFor="name">Shop name</label><input id="name" name="name" defaultValue={shop.name} required className="field" /></div>
          <div><label className="label" htmlFor="notify_phone">WhatsApp number for alerts</label><input id="notify_phone" name="notify_phone" type="tel" defaultValue={showPhone(shop.notify_phone)} required className="field" /></div>
          <div><label className="label" htmlFor="contact_phone">Number customers can contact</label><input id="contact_phone" name="contact_phone" type="tel" defaultValue={showPhone(shop.contact_phone)} required className="field" /></div>
          <div><label className="label" htmlFor="delivery_fee">Delivery fee (RWF)</label><input id="delivery_fee" name="delivery_fee" inputMode="numeric" defaultValue={shop.delivery_fee} required className="field" /></div>
          <div><label className="label" htmlFor="late">Mark an order late after (hours)</label><input id="late" name="late_after_hours" inputMode="numeric" defaultValue={shop.late_after_hours} required className="field" /></div>
          <Submit busy="Saving…">Save</Submit>
        </ActionForm>
      </section>
      <section>
        <h2>Change password</h2>
        <ActionForm action={changePassword} resetOnOk className="mt-3 space-y-4">
          <div><label className="label" htmlFor="current">Current password</label><input id="current" name="current" type="password" autoComplete="current-password" required className="field" /></div>
          <div><label className="label" htmlFor="next">New password</label><input id="next" name="next" type="password" autoComplete="new-password" minLength={8} required className="field" /><p className="hint">At least 8 characters.</p></div>
          <Submit className="btn-line w-full">Change password</Submit>
        </ActionForm>
      </section>
      <form action={logout}><button className="btn-danger w-full">Log out</button></form>
    </div>
  );
}
