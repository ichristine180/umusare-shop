"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "To deliver", icon: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 18.5a1.5 1.5 0 1 0 0-.01M17 18.5a1.5 1.5 0 1 0 0-.01" },
  { href: "/dashboard/orders", label: "Orders", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  { href: "/dashboard/products", label: "Clothes", icon: "M9 3 4 6l2 5 2-1v11h8V10l2 1 2-5-5-3a3 3 0 0 1-6 0z" },
  { href: "/dashboard/settings", label: "More", icon: "M4 7h16M4 12h16M4 17h16" },
];
const MORE = ["/dashboard/settings", "/dashboard/riders", "/dashboard/reviews"];

export function Nav({ waiting }: { waiting: number }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {LINKS.map((l) => {
          const on = l.label === "More" ? MORE.some((m) => path.startsWith(m))
            : l.href === "/dashboard" ? path === l.href : path.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link href={l.href} aria-current={on ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold ${on ? "text-ink" : "text-soft"}`}>
                <svg viewBox="0 0 24 24" className="size-6" fill={on ? "var(--color-peach)" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={l.icon} /></svg>
                {l.label}
                {l.href === "/dashboard" && waiting > 0 && (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-5 rounded-full bg-alert px-1.5 text-center text-xs leading-5 text-white" aria-label={`${waiting} waiting`}>{waiting}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
