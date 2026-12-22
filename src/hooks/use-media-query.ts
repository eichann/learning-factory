"use client";
import { useSyncExternalStore } from "react";

/** 画面の幅などの条件。サーバーでは false（スマホ扱い）にする。 */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
