import { notFound } from "next/navigation";
import { ShopGrid } from "@/components/shop-grid";
import { Empty, Stars } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { reviewedOrders } from "@/lib/orders";
import { listProducts } from "@/lib/products";

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  const [products, reviewed] = await Promise.all([listProducts(shop.id), reviewedOrders(shop.id, 12)]);
  const reviews = reviewed.filter((o) => !o.review.hidden && o.review.comment).slice(0, 4);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 py-5">
        <h1>In the shop now</h1>
        {shop.rating_count > 0 && <p className="text-soft"><span className="text-rust" aria-hidden>★</span> {(shop.rating_sum / shop.rating_count).toFixed(1)} from {shop.rating_count} {shop.rating_count === 1 ? "customer" : "customers"}</p>}
      </div>
      {!products.length && <Empty title="New clothes are coming soon"><p>Check again later.</p></Empty>}
      <ShopGrid shop={shop.id} products={products} />
      {reviews.length > 0 && (
        <section className="mt-12">
          <h2>What customers say</h2>
          <ul className="mt-3 grid gap-x-10 sm:grid-cols-2">
            {reviews.map((o) => (
              <li key={o.id} className="border-t border-line py-4"><Stars rating={o.review.rating} />
                <p>{o.review.comment}</p><p className="text-soft">{o.customer_name.split(" ")[0]}</p></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
