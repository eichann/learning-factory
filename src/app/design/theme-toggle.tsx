"use client";
import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

/** カタログ用：明るい／暗いを切り替える（html の data-theme。選んだものは localStorage に残す）。 */
export function ThemeToggle() {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    const saved = localStorage.getItem("lf-theme") === "dark";
    document.documentElement.dataset.theme = saved ? "dark" : "light";
    setDark(saved);
  }, []);
  const flip = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    localStorage.setItem("lf-theme", next ? "dark" : "light");
    setDark(next);
  };
  return (
    <Button variant="ghost" size="icon" aria-pressed={dark} aria-label="暗い表示" onClick={flip}>
      {dark ? <Moon aria-hidden /> : <Sun aria-hidden />}
    </Button>
  );
}
