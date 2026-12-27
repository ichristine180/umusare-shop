import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Thumb } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { mapsLink, orderNo, showPhone } from "@/lib/format";
import { orderByRiderToken } from "@/lib/orders";
import { handOver, start } from "./actions";
import { ShareLocation } from "./share-location";

export const metadata = { title: "Delivery", robots: { index: false } };

export default async function RidePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const o = await orderByRiderToken(token);
  if (!o) notFound();
  const shop = (await getShop(o.shop_id))!;
  const active = o.status === "paid" || o.status === "on_the_way";
  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <header className="bg-ink px-4 py-5 text-white">
        <p className="text-mist">{shop.name}, delivery {orderNo(o.number)}</p>
        <h1>{active ? `Deliver to ${o.customer_name}` : o.status === "cancelled" ? "This order was cancelled" : "Delivered. Thank you!"}</h1>
      </header>
      <main className="space-y-6 px-4 py-6">
        {active ? (
          <>
            <section>
              <p className="text-xl font-semibold">{o.address}</p>
              {o.note && <p className="mt-1">Note: {o.note}</p>}
              <p className="mt-1 text-soft">{showPhone(o.customer_phone)}</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a className="btn-line" href={`tel:+${o.customer_phone}`}>Call customer</a>
                <a className="btn-line" href={mapsLink(o)} target="_blank" rel="noopener">Open map</a>
              </div>
            </section>
            {o.status === "paid" ? (
              <section>
                <ActionForm action={start.bind(null, token)}><Submit busy="Starting…">Start trip</Submit></ActionForm>
                <p className="hint">Your phone will ask to share your location. {o.customer_name} and the shop can see it until you deliver.</p>
              </section>
            ) : (
              <>
                <ShareLocation token={token} />
                <ActionForm action={handOver.bind(null, token)} confirm={`Did you give the order to ${o.customer_name}?`}><Submit>I delivered it</Submit></ActionForm>
              </>
            )}
            <section>
              <h2>What to carry</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {o.items.map((i) => (
                  <li key={i.variant_id} className="flex items-center gap-3 py-2.5"><Thumb of={i.picture} className="h-16 w-13 rounded" />
                    <p><span className="font-semibold">{i.qty > 1 && `${i.qty} × `}{i.name}</span><br /><span className="text-soft">{[i.size, i.colour].filter(Boolean).join(", ")}</span></p></li>
                ))}
              </ul>
              <p className="mt-3 rounded-md bg-good-soft px-4 py-3 font-medium text-good">Already paid. Do not collect money.</p>
            </section>
          </>
        ) : <p>{o.status === "cancelled" ? "Do not deliver it. Call the shop if you already have the clothes." : "Your location is no longer shared. You can close this page."}</p>}
        <a className="btn-line w-full" href={`tel:+${shop.contact_phone}`}>Call the shop</a>
      </main>
    </div>
  );
}
