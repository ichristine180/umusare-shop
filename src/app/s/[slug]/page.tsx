import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, Stars, Thumb } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { rwf } from "@/lib/format";
import { reviewedOrders } from "@/lib/orders";
import { listProducts } from "@/lib/products";

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  const [products, reviewed] = await Promise.all([listProducts(shop.id), reviewedOrders(shop.id, 12)]);
  const sorted = [...products].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
  const reviews = reviewed.filter((o) => !o.review.hidden && o.review.comment).slice(0, 4);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 py-5">
        <h1>In the shop now</h1>
        {shop.rating_count > 0 && <p className="text-soft"><span className="text-rust" aria-hidden>★</span> {(shop.rating_sum / shop.rating_count).toFixed(1)} from {shop.rating_count} {shop.rating_count === 1 ? "customer" : "customers"}</p>}
      </div>
      {!products.length && <Empty title="New clothes are coming soon"><p>Check again later.</p></Empty>}
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {sorted.map((p) => (
          <li key={p.id}>
            <Link href={`/s/${shop.id}/p/${p.id}`} className="block">
              <div className="relative">
                <Thumb of={p.media[0]} className={`aspect-4/5 w-full rounded-lg ${p.stock ? "" : "opacity-50"}`} />
                {p.stock === 0 && <span className="absolute bottom-2 left-2 rounded bg-ink px-2 py-1 text-sm font-semibold text-white">Sold out</span>}
                {p.stock === 1 && <span className="absolute bottom-2 left-2 rounded bg-white px-2 py-1 text-sm font-semibold">Last one</span>}
              </div>
              <p className="mt-2 leading-snug font-medium">{p.name}</p>
              <p className="font-bold">{rwf(p.price)}</p>
            </Link>
          </li>
        ))}
      </ul>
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
