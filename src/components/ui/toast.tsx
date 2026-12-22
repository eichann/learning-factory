"use client";
import * as React from "react";
import { Toast as T } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { id: number; title: string; description?: string; tone?: "neutral" | "success" | "danger" };
const Ctx = React.createContext<(t: Omit<Item, "id">) => void>(() => {});
export const useToast = () => React.useContext(Ctx);

/** 小さな知らせ。画面の下（スマホでは下の帯の上）に数秒出る。 */
export function Toaster({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<Item[]>([]);
  const n = React.useRef(0);
  const push = React.useCallback((t: Omit<Item, "id">) => setItems((s) => [...s, { ...t, id: ++n.current }]), []);
  return (
    <Ctx.Provider value={push}>
      <T.Provider swipeDirection="down" duration={4000} label="お知らせ">
        {children}
        {items.map((t) => (
          <T.Root
            key={t.id}
            onOpenChange={(o) => !o && setItems((s) => s.filter((x) => x.id !== t.id))}
            className={cn(
              "flex items-start gap-3 rounded-md border p-4 shadow-md data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4",
              t.tone === "success" && "border-success bg-success-soft text-on-success-soft",
              t.tone === "danger" && "border-danger bg-danger-soft text-on-danger-soft",
              (!t.tone || t.tone === "neutral") && "border-line bg-surface text-ink",
            )}
          >
            <div className="min-w-0 flex-1">
              <T.Title className="font-bold">{t.title}</T.Title>
              {t.description && <T.Description className="text-sm">{t.description}</T.Description>}
            </div>
            <T.Close aria-label="閉じる" className="-m-2 inline-flex size-tap items-center justify-center rounded-sm">
              <X aria-hidden className="size-5" />
            </T.Close>
          </T.Root>
        ))}
        <T.Viewport className="fixed inset-x-0 bottom-0 z-50 mx-auto flex w-full max-w-sm flex-col gap-2 p-4 outline-none" />
      </T.Provider>
    </Ctx.Provider>
  );
}
