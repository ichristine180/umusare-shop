import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Back, Empty, Stars } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { ago, orderNo } from "@/lib/format";
import { reviewedOrders } from "@/lib/orders";
import { setReviewHidden } from "../actions";

export default async function Reviews() {
  const { shop } = await requireOwner();
  const orders = await reviewedOrders(shop.id, 200);
  return (
    <>
      <Back href="/dashboard/settings">More</Back>
      <h1>Reviews</h1>
      <div className="mt-4 space-y-3">
        {!orders.length && <Empty title="No reviews yet"><p>Customers can leave one after they confirm that their order arrived.</p></Empty>}
        {orders.map(({ id, number, customer_name, review: r }) => (
          <article key={id} className="rounded-lg border border-line p-4">
            <Stars rating={r.rating} />
            {r.comment && <p className="mt-1">{r.comment}</p>}
            <div className="mt-2 flex items-center justify-between gap-3 text-soft">
              <p><Link className="underline" href={`/dashboard/orders/${number}`}>{customer_name}, {orderNo(number)}</Link>, {ago(r.at)}</p>
              <ActionForm action={setReviewHidden.bind(null, number, !r.hidden)}><Submit className="btn-line btn-small">{r.hidden ? "Show in shop" : "Hide"}</Submit></ActionForm>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
