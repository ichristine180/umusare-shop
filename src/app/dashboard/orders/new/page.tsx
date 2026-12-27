import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Back, Empty } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { rwf } from "@/lib/format";
import { listProducts } from "@/lib/products";
import { addManualOrder } from "../../actions";

export default async function NewOrder() {
  const { shop } = await requireOwner();
  const products = (await listProducts(shop.id, { includeHidden: true })).filter((p) => p.stock > 0);
  return (
    <>
      <Back href="/dashboard">To deliver</Back>
      <h1>Add an order</h1>
      <p className="mt-1 text-soft">For someone who ordered by chat or call and has already paid you.</p>
      {!products.length ? <div className="mt-5"><Empty title="No clothes in stock"><Link className="btn-main mt-2" href="/dashboard/products/new">Add an item</Link></Empty></div> : (
        <ActionForm action={addManualOrder} className="mt-5 space-y-4">
          <div><label className="label" htmlFor="variant">Item</label>
            <select id="variant" name="variant" required defaultValue="" className="field">
              <option value="" disabled>Choose an item</option>
              {products.map((p) => (
                <optgroup key={p.id} label={`${p.name}, ${rwf(p.price)}`}>
                  {p.variants.filter((v) => v.qty > 0).map((v) => (
                    <option key={v.id} value={`${p.id}/${v.id}`}>{[p.name, v.size, v.colour].filter(Boolean).join(", ")} ({v.qty} left)</option>
                  ))}
                </optgroup>
              ))}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="qty">Quantity</label><input id="qty" name="qty" inputMode="numeric" defaultValue="1" required className="field" /></div>
            <div><label className="label" htmlFor="fee">Delivery fee (RWF)</label><input id="fee" name="delivery_fee" inputMode="numeric" defaultValue={shop.delivery_fee} required className="field" /></div>
          </div>
          <div><label className="label" htmlFor="name">Customer name</label><input id="name" name="name" required className="field" /></div>
          <div><label className="label" htmlFor="phone">Customer phone</label><input id="phone" name="phone" type="tel" required className="field" placeholder="078 123 4567" /></div>
          <div><label className="label" htmlFor="address">Deliver to</label><input id="address" name="address" required className="field" placeholder="Kimironko, near the market" /></div>
          <div><label className="label" htmlFor="note">Note (optional)</label><input id="note" name="note" className="field" /></div>
          <Submit busy="Saving…">Add paid order</Submit>
        </ActionForm>
      )}
    </>
  );
}
