import Link from "next/link";
import { logout } from "@/app/login/actions";
import { ShareButton } from "@/components/client-bits";
import { ActionForm, Submit } from "@/components/form";
import { PushSwitch } from "@/components/push";
import { requireOwner } from "@/lib/auth";
import { showPhone } from "@/lib/format";
import { showMomo } from "@/lib/momo";
import { pushKey } from "@/lib/push";
import { whatsappConnected } from "@/lib/whatsapp";
import { addOwnerPhone, changePassword, removeOwnerPhone, saveSettings, sendTestAlert, sendTestNotification } from "../actions";

export default async function Settings() {
  const { shop } = await requireOwner();
  const url = `${process.env.APP_URL || "http://localhost:3000"}/s/${shop.id}`;
  const connected = whatsappConnected();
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
      <section>
        <h2>Notifications</h2>
        <div className="mt-3"><PushSwitch name={`shop:${shop.id}`} publicKey={await pushKey()} add={addOwnerPhone} remove={removeOwnerPhone}>Get a notification on this phone for every new order, and when a customer says they paid.</PushSwitch></div>
        <ActionForm action={sendTestNotification} className="mt-3"><Submit className="btn-line w-full" busy="Sending…">Send a test notification</Submit></ActionForm>
      </section>
      {connected && (
        <section>
          <h2>WhatsApp alerts</h2>
          <p className="mt-1 text-soft">Every new order is sent to {showPhone(shop.notify_phone)}.</p>
          <ActionForm action={sendTestAlert} className="mt-3"><Submit className="btn-line w-full" busy="Sending…">Send a test alert</Submit></ActionForm>
        </section>
      )}
      <section>
        <h2>Shop details</h2>
        <ActionForm action={saveSettings} className="mt-3 space-y-4">
          <div><label className="label" htmlFor="name">Shop name</label><input id="name" name="name" defaultValue={shop.name} required className="field" /></div>
          <div id="pay"><label className="label" htmlFor="pay_code">MoMo number customers pay to</label><input id="pay_code" name="pay_code" inputMode="tel" defaultValue={shop.pay_code ? showMomo(shop.pay_code) : ""} className="field" placeholder="078 123 4567" /><p className="hint">A MoMoPay code works too.</p></div>
          <div><label className="label" htmlFor="pay_name">Name on that MoMo number</label><input id="pay_name" name="pay_name" defaultValue={shop.pay_name} className="field" /><p className="hint">Customers check this name before they enter their PIN.</p></div>
          <div className={connected ? "" : "hidden"}><label className="label" htmlFor="notify_phone">WhatsApp number for alerts</label><input id="notify_phone" name="notify_phone" type="tel" defaultValue={showPhone(shop.notify_phone)} required className="field" /></div>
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
