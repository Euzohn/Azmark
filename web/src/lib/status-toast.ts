/**
 * Lightweight, one-at-a-time status notices.
 *
 * The read-time status sweep reports X-Status-Updated on every parallel query
 * of a page load; notifyStatusUpdate aggregates those reports within a short
 * window so the user sees a single toast instead of a stack. Mutation success
 * feedback uses the same surface via notifySaved().
 */
import { create } from "zustand";

export type StatusToastNotice =
  | { kind: "status"; count: number }
  | { kind: "saved" };

interface StatusToastState {
  notice: StatusToastNotice | null;
  showStatus: (count: number) => void;
  showSaved: () => void;
  dismiss: () => void;
}

export const useStatusToast = create<StatusToastState>((set) => ({
  notice: null,
  showStatus: (count) => set({ notice: { kind: "status", count } }),
  showSaved: () => set({ notice: { kind: "saved" } }),
  dismiss: () => set({ notice: null }),
}));

const AGGREGATE_WINDOW_MS = 600;

let pending = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

export function notifyStatusUpdate(count: number): void {
  if (!Number.isFinite(count) || count <= 0) return;
  pending += count;
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const total = pending;
    pending = 0;
    useStatusToast.getState().showStatus(total);
  }, AGGREGATE_WINDOW_MS);
}

/** Show the shared success notice after a mutation is persisted. */
export function notifySaved(): void {
  useStatusToast.getState().showSaved();
}

/** Reset aggregation state (tests only). */
export function resetStatusToast(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  pending = 0;
  useStatusToast.getState().dismiss();
}
