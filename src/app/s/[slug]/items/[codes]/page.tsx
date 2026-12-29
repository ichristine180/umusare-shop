import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkPreview } from "@/components/link-preview";
import { ShopGrid } from "@/components/shop-grid";
import { Empty } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { collageUrl } from "@/lib/media";
import { isPicks, pickFrom } from "@/lib/picks";
import { listProducts } from "@/lib/products";

type Props = { params: Promise<{ slug: string; codes: string }> };
async function load({ params }: Props) {
  const { slug, codes } = await params;
  const shop = isPicks(codes) && (await getShop(slug));
  return shop ? { shop, codes, items: pickFrom(await listProducts(shop.id), codes) } : null;
}

const titleOf = (r: { shop: { name: string }; items: unknown[] }) => `${r.items.length} ${r.items.length === 1 ? "item" : "items"} from ${r.shop.name}`;
export async function generateMetadata(props: Props): Promise<Metadata> {
  const r = await load(props);
  return r?.items.length ? { title: titleOf(r) } : {};
}

/** Only the clothes the owner ticked and shared together. */
export default async function Picks(props: Props) {
  const r = await load(props);
  if (!r) notFound();
  const all = <Link href={`/s/${r.shop.id}`} className="btn-line mt-4">See all clothes</Link>;
  if (!r.items.length) return <div className="py-5"><Empty title="These clothes are no longer in the shop"><p>There may be others you like.</p>{all}</Empty></div>;
  return (
    <>
      <LinkPreview title={titleOf(r)} description={r.items.map((p) => p.name).join(", ").slice(0, 150)}
        image={collageUrl(r.items.flatMap((p) => p.media.slice(0, 1)))} />
      <h1 className="py-5">Chosen for you</h1>
      <ShopGrid shop={r.shop.id} products={r.items} from={r.codes} />
      <div className="mt-8 text-center">{all}</div>
    </>
  );
}
