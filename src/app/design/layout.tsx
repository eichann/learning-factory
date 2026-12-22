import { Toaster } from "@/components/ui/toast";

export const metadata = { title: "デザインシステム | Learning Factory", robots: { index: false } };

export default function DesignLayout({ children }: { children: React.ReactNode }) {
  return <Toaster>{children}</Toaster>;
}
