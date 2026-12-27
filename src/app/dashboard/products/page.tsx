import Link from "next/link";
import { ShareButton } from "@/components/client-bits";
import { Empty } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { rwf } from "@/lib/format";
import { getProduct, listProducts } from "@/lib/products";
import { ClothesList } from "./clothes-list";

export default async function Products({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  const { shop } = await requireOwner();
  const products = await listProducts(shop.id, { includeHidden: true });
  const added = await getProduct(shop.id, (await searchParams).added ?? "");
  const site = process.env.APP_URL || "http://localhost:3000";
  return (
    <>
      <header className="flex items-center justify-between"><h1>Clothes</h1>
        <Link href="/dashboard/products/new" className="btn-main btn-small">Add item</Link></header>
      {added && (
        <div className="mt-4 rounded-lg bg-good-soft p-4">
          <h2>{added.name} is in your shop</h2>
          <p className="mb-3">Post it on your status so people can order it.</p>
          <ShareButton url={`${site}/s/${shop.id}/p/${added.id}`} text={`${added.name}, ${rwf(added.price)}. Order here:`} className="btn-main w-full" />
        </div>
      )}
      {!products.length && <div className="mt-5"><Empty title="No clothes yet"><p>Add a photo, a price and sizes. It takes about a minute.</p></Empty></div>}
      <ClothesList shop={shop.id} site={site} items={products.map((p) => (
        { id: p.id, name: p.name, price: p.price, stock: p.stock, hidden: p.hidden, picture: p.media[0] ?? null }))} />
    </>
  );
}
