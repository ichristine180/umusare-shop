import { notFound } from "next/navigation";
import { Back } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { Checkout } from "./checkout";

export const metadata = { title: "Your basket" };

export default async function CartPage({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  return (
    <div className="mx-auto max-w-xl">
      <Back href={`/s/${shop.id}`}>All clothes</Back>
      <h1>Your basket</h1>
      <Checkout shop={shop.id} deliveryFee={shop.delivery_fee} />
    </div>
  );
}
