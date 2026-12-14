"use client";

import { useSyncExternalStore } from "react";

/**
 * "Show previews", remembered on this device for every request and page until
 * it is turned off again. Staff and creators asked for it: previews hid again
 * on every task and had to be opened one by one.
 *
 * Per device on purpose: showing previews on a laptop doesn't reveal them on
 * a phone opened in public.
 */
const KEY = "tw.previews-shown";
const CHANGE = "tw:previews-shown";

/** Set when storage can't be written (private mode), so the choice still holds on this page */
let fallback: boolean | null = null;

function read(): boolean {
  if (fallback !== null) return fallback;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange();
  };
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onStorage); // other tabs
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setPreviewsShown(shown: boolean) {
  try {
    if (shown) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
    fallback = null;
  } catch {
    fallback = shown; // private mode or storage full: it holds until the page reloads
  }
  window.dispatchEvent(new Event(CHANGE));
}

/** [shown, setShown]: hidden on the server and until the browser has read the setting */
export function usePreviewsShown(): [boolean, (shown: boolean) => void] {
  const shown = useSyncExternalStore(subscribe, read, () => false);
  return [shown, setPreviewsShown];
}
