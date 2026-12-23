"use client";
import * as React from "react";
import { Drawer } from "vaul";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Button } from "./button";

/**
 * 引き出し。スマホでは下から、広い画面では右から出る。
 * 題名は必須（読み上げで何の引き出しか分かるように）。
 */
export function Sheet({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 768px)");
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      direction={wide ? "right" : "bottom"}
    >
      {trigger && <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>}
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <Drawer.Content
          data-slot="sheet"
          className={cn(
            "fixed z-50 flex flex-col bg-surface text-ink shadow-md outline-none",
            wide
              ? "inset-y-0 right-0 w-full max-w-sm border-l border-line"
              : "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-xl border-t border-line", // lint-ok: スマホの見える高さに合わせる（固定の寸法ではない）
          )}
        >
          {!wide && <Drawer.Handle className="mt-2 mb-1 bg-line-strong" />}
          <div className="flex items-start gap-2 border-b border-line px-5 py-3">
            <div className="min-w-0 flex-1 py-2">
              <Drawer.Title className="text-lg font-bold">{title}</Drawer.Title>
              {description ? (
                <Drawer.Description className="text-sm text-ink-muted">
                  {description}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">
                  {title}
                </Drawer.Description>
              )}
            </div>
            <Drawer.Close asChild>
              <Button variant="ghost" size="icon" aria-label="閉じる">
                <X aria-hidden />
              </Button>
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {children}
          </div>
          {footer && (
            <div className="border-t border-line px-5 py-3 pb-[max(calc(var(--spacing)*3),env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
export const SheetClose = Drawer.Close;
