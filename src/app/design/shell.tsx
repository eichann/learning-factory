"use client";
import * as React from "react";
import { BarChart3, BookOpen, House, ListChecks } from "lucide-react";
import { AppShell } from "@/components/learning/app-shell";
import { ThemeToggle } from "./theme-toggle";

/** 型見本の外枠（ナビは作り物。押しても型見本の間を移るだけ）。 */
export function MockShell({ current, children }: { current: "home" | "exam" | "result" | "read"; children: React.ReactNode }) {
  return (
    <AppShell
      brand={<a href="/design" className="text-ink no-underline">Learning Factory</a>}
      right={<ThemeToggle />}
      nav={[
        { href: "/design/home", label: "ホーム", icon: <House aria-hidden />, current: current === "home" },
        { href: "/design", label: "教科書", icon: <BookOpen aria-hidden />, current: current === "read" },
        { href: "/design/exam", label: "模試", icon: <ListChecks aria-hidden />, current: current === "exam" },
        { href: "/design/result", label: "記録", icon: <BarChart3 aria-hidden />, current: current === "result" },
      ]}
    >
      {children}
    </AppShell>
  );
}
