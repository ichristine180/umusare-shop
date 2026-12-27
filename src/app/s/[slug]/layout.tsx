import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import type { ReactNode } from "react";
import { CartLink } from "@/components/cart";
import { TestModeNote } from "@/components/ui";
import { showPhone, waLink } from "@/lib/format";
import { getShop } from "@/lib/firebase";
import { runUpkeep } from "@/lib/orders";
import { isTestPayment } from "@/lib/payments";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shop = await getShop((await params).slug);
  return shop ? { title: shop.name, description: `Choose, pay and follow your delivery from ${shop.name}.`, manifest: `/s/${shop.id}/manifest.webmanifest` } : {};
}

export default async function ShopLayout({ children, params }: Props) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  after(runUpkeep);
  return (
    <div className="flex min-h-dvh flex-col">
      {isTestPayment() && <TestModeNote />}
      <header className="sticky top-0 z-10 bg-ink text-white">
        <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href={`/s/${shop.id}`} className="flex min-h-11 min-w-0 items-center gap-2.5 text-lg font-bold">
            <span className="truncate">{shop.name}</span></Link>
          <CartLink shop={shop.id} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-12">{children}</main>
      <footer className="bg-tint px-4 py-6 text-center text-soft">
        <p>Questions? <a className="font-semibold text-ink underline" href={waLink(shop.contact_phone)} target="_blank" rel="noopener">WhatsApp {showPhone(shop.contact_phone)}</a></p>
      </footer>
    </div>
  );
}
