/**
 * Which page the top bar shows: the instrument (its Play, Speak and Sing tabs), the original site,
 * or what this copy changes. The two pages have their own address (#original, #modified), so a
 * link can open them. Leaving the instrument silences it: nothing keeps sounding behind a page.
 */
import { create } from "zustand";
import { useStore } from "./store.ts";
import { stopSinging } from "./singing.ts";
import { stopSpeaking } from "./speech.ts";

export type Page = "app" | "original" | "modified";
const PAGES: Page[] = ["original", "modified"];

const fromHash = (): Page => {
  const h = typeof location === "undefined" ? "" : location.hash.slice(1);
  return (PAGES as string[]).includes(h) ? (h as Page) : "app";
};

export const usePage = create<{ page: Page; setPage: (p: Page) => void }>((set, get) => ({
  page: fromHash(),
  setPage: (page) => {
    if (page === get().page) return;
    if (page !== "app") {
      stopSinging();
      stopSpeaking();
      const s = useStore.getState();
      if (s.hold) void s.toggleBreath();
    }
    set({ page });
    try {
      history.replaceState(null, "", page === "app" ? location.pathname + location.search : `#${page}`);
    } catch {
      // no history (a sandboxed frame): the page still changes
    }
    window.scrollTo(0, 0);
  },
}));

if (typeof window !== "undefined") window.addEventListener("hashchange", () => usePage.getState().setPage(fromHash()));
