import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { RegisterSW } from "@/components/client-bits";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: "Umusare",
  icons: { icon: "/icon-192.png", apple: "/apple-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14202f", viewportFit: "cover" };

export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<RegisterSW /></body></html>;
}
