import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// どの大きさでも押せる面は 44px 以上（min-h-tap）
export const buttonVariants = cva(
  "inline-flex min-h-tap min-w-tap shrink-0 items-center justify-center gap-2 rounded-md font-bold transition-colors select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:bg-primary-hover",
        secondary: "border border-line-strong bg-surface text-primary hover:bg-primary-soft",
        ghost: "text-ink hover:bg-surface-muted",
        link: "text-primary underline underline-offset-4 hover:text-primary-hover",
        danger: "bg-danger text-on-danger hover:bg-danger-hover",
      },
      size: {
        md: "px-5 text-base",
        sm: "px-3 text-sm",
        lg: "px-7 text-lg",
        icon: "min-w-tap px-0",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, block, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...props}
    />
  );
}
