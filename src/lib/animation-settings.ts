import { useSyncExternalStore } from "react";

/**
 * Global animation on/off setting.
 *
 * Truth source: `<html data-animations="on|off">`. The anti-FOUC script in
 * BaseLayout.astro sets this before paint based on localStorage + prefers-
 * reduced-motion. React components observe via useAnimationsEnabled().
 */

export const ANIMATIONS_STORAGE_KEY = "priceguess-animations";

const listeners = new Set<() => void>();

function readEnabled(): boolean {
  if (typeof document === "undefined") return true;
  return document.documentElement.getAttribute("data-animations") !== "off";
}

export function setAnimationsEnabled(enabled: boolean): void {
  if (typeof document === "undefined") return;
  const value = enabled ? "on" : "off";
  document.documentElement.setAttribute("data-animations", value);
  try {
    localStorage.setItem(ANIMATIONS_STORAGE_KEY, value);
  } catch {
    /* quota / private mode — ignore */
  }
  listeners.forEach((l) => l());
}

export function useAnimationsEnabled(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    readEnabled,
    () => true, // SSR: assume on, CSS fallback handles no-JS correctly
  );
}
