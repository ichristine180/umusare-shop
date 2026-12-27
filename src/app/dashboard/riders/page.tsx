import { ActionForm, Submit } from "@/components/form";
import { Back } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { showPhone } from "@/lib/format";
import { listRiders } from "@/lib/riders";
import { addRider, removeRider } from "../actions";

export default async function Riders() {
  const { shop } = await requireOwner();
  const riders = await listRiders(shop.id);
  return (
    <>
      <Back href="/dashboard/settings">More</Back>
      <h1>Riders</h1>
      <p className="mt-1 text-soft">Riders don&apos;t need an account. Each delivery has its own link that you send them on WhatsApp.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {riders.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
            <div><p className="font-semibold">{r.name}</p><p className="text-soft">{showPhone(r.phone)}</p></div>
            <ActionForm action={removeRider.bind(null, r.id)} confirm={`Remove ${r.name}?`}><Submit className="btn-danger btn-small">Remove</Submit></ActionForm>
          </li>
        ))}
        {!riders.length && <li className="py-4 text-soft">No riders yet.</li>}
      </ul>
      <h2 className="mt-7">Add a rider</h2>
      <ActionForm action={addRider} resetOnOk className="mt-3 space-y-4">
        <div><label className="label" htmlFor="name">Name</label><input id="name" name="name" required className="field" /></div>
        <div><label className="label" htmlFor="phone">Mobile number (WhatsApp)</label><input id="phone" name="phone" type="tel" required className="field" placeholder="078 123 4567" />
          <p className="hint">Customers can call this number while their order is on the way.</p></div>
        <Submit>Add rider</Submit>
      </ActionForm>
    </>
  );
}
