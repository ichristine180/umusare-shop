import Link from "next/link";
import { ShareButton, SharePhoto } from "@/components/client-bits";
import { Empty, Thumb } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { rwf } from "@/lib/format";
import { shareUrl } from "@/lib/media";
import { getProduct, listProducts } from "@/lib/products";

export default async function Products({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  const { shop } = await requireOwner();
  const products = await listProducts(shop.id, { includeHidden: true });
  const added = await getProduct(shop.id, (await searchParams).added ?? "");
  const base = `${process.env.APP_URL || "http://localhost:3000"}/s/${shop.id}/p`;
  return (
    <>
      <header className="flex items-center justify-between"><h1>Clothes</h1>
        <Link href="/dashboard/products/new" className="btn-main btn-small">Add item</Link></header>
      {added && (
        <div className="mt-4 rounded-lg bg-good-soft p-4">
          <h2>{added.name} is in your shop</h2>
          <p className="mb-3">Post it on your status so people can order it.</p>
          {added.media[0]
            ? <SharePhoto photo={shareUrl(added.media[0])} name={added.name} url={`${base}/${added.id}`} text={`${added.name}, ${rwf(added.price)}. Order here:`} className="btn-main w-full" />
            : <ShareButton url={`${base}/${added.id}`} text={`${added.name}, ${rwf(added.price)}. Order here:`} className="btn-main w-full" />}
        </div>
      )}
      {!products.length && <div className="mt-5"><Empty title="No clothes yet"><p>Add a photo, a price and sizes. It takes about a minute.</p></Empty></div>}
      <ul className="mt-4 divide-y divide-line">
        {products.map((p) => (
          <li key={p.id}>
            <Link href={`/dashboard/products/${p.id}`} className="flex items-center gap-3 py-3">
              <Thumb of={p.media[0]} className="h-20 w-16 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.name}</p>
                <p>{rwf(p.price)}</p>
                <p className={p.stock === 0 ? "font-semibold text-alert" : "text-soft"}>{p.stock === 0 ? "Sold out" : `${p.stock} in stock`}{p.hidden ? ", hidden" : ""}</p>
              </div>
              <span aria-hidden className="text-xl text-soft">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
