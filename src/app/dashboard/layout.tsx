import { after } from "next/server";
import type { ReactNode } from "react";
import { AutoRefresh } from "@/components/live";
import { requireOwner } from "@/lib/auth";
import { countOpen } from "@/lib/orders";
import { runUpkeep } from "@/lib/upkeep";
import { keepSignedIn } from "./actions";
import { Nav } from "./nav";

export const metadata = { title: "My shop", manifest: "/dashboard.webmanifest", robots: { index: false } };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { shop } = await requireOwner();
  after(runUpkeep);
  const n = await countOpen(shop.id);
  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-28">
      <main className="px-4 pt-4">{children}</main>
      <Nav waiting={n} />
      <AutoRefresh version={shop.version} keep={keepSignedIn} />
    </div>
  );
}
