"use client";

import { useEffect, useRef } from "react";

type Options = {
  onScan: (code: string) => void;
  /** Max gap between keystrokes of one scan (HID scanners type ~5–20 ms/char). */
  maxGapMs?: number;
  minLength?: number;
  enabled?: boolean;
};

const isEditable = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable);

/**
 * Detects USB/Bluetooth HID barcode scanners: a fast burst of printable keys ending with Enter.
 * Ignored while the user is typing in a form field, so scans into inputs behave normally.
 */
export function useBarcodeScanner({ onScan, maxGapMs = 40, minLength = 4, enabled = true }: Options) {
  const buffer = useRef("");
  const last = useRef(0);
  const cb = useRef(onScan);

  useEffect(() => {
    cb.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isEditable(document.activeElement)) return;
      const now = performance.now();
      if (now - last.current > maxGapMs) buffer.current = "";
      last.current = now;

      if (e.key === "Enter") {
        const code = buffer.current;
        buffer.current = "";
        if (code.length >= minLength) {
          e.preventDefault();
          cb.current(code);
        }
        return;
      }
      if (e.key.length === 1) buffer.current += e.key;
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled, maxGapMs, minLength]);
}
