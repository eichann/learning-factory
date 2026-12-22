import * as React from "react";
import { cn } from "@/lib/utils";

export type NavLink = { href: string; label: string; icon: React.ReactNode; current?: boolean };

/**
 * 画面の外枠。広い画面は上の帯にナビ、スマホは下の帯にナビ（親指で届く位置）。
 * 本文は main に入り、下の帯の分だけ下に余白を取る。
 */
export function AppShell({
  brand,
  nav,
  right,
  children,
}: {
  brand: React.ReactNode;
  nav: NavLink[];
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3">
        本文へ
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex min-h-tap max-w-page items-center gap-6 px-4 py-2 md:px-6">
          <div className="min-w-0 truncate font-bold">{brand}</div>
          <nav aria-label="主なメニュー" className="hidden self-stretch md:flex md:gap-1">
            {nav.map((n) => (
              <a
                key={n.href}
                href={n.href}
                aria-current={n.current ? "page" : undefined}
                className="flex min-h-tap items-center gap-2 border-b-3 border-transparent px-3 text-sm font-bold text-ink-muted hover:text-ink aria-[current=page]:border-primary aria-[current=page]:text-primary [&_svg]:size-4"
              >
                {n.icon}
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">{right}</div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-page px-4 pt-6 pb-28 md:px-6 md:pt-10 md:pb-16">
        {children}
      </main>
      <nav
        aria-label="主なメニュー"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
          {nav.map((n) => (
            <li key={n.href}>
              <a
                href={n.href}
                aria-current={n.current ? "page" : undefined}
                className={cn(
                  "flex min-h-tap flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-bold text-ink-muted aria-[current=page]:text-primary [&_svg]:size-5",
                )}
              >
                {n.icon}
                {n.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
