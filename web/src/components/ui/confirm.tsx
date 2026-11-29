"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";

export interface ConfirmOptions {
  /** Dialog heading; defaults to a generic "Confirm". */
  title?: string;
  /** Body copy. Plain text, line breaks are preserved. */
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Renders the confirm button in the danger colour. */
  destructive?: boolean;
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/** Promise-based replacement for `window.confirm`. */
export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return confirm;
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

/**
 * App-wide confirm dialog. Renders as a bottom sheet on phones and a centred
 * modal on desktop, so confirmation never falls back to the browser's native
 * `window.confirm` (which ignores the app theme and reads as a browser warning).
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  // Kept in a ref so settle() never resolves a stale request when a second
  // confirm opens before the first one finished closing.
  const pendingRef = useRef<PendingConfirm | null>(null);

  const confirm = useCallback<ConfirmFn>((input) => {
    const options = typeof input === "string" ? { description: input } : input;
    return new Promise<boolean>((resolve) => {
      // A second confirm replaces the first: resolve the abandoned one as
      // "cancelled" so its caller can't hang forever.
      pendingRef.current?.resolve(false);
      const next = { options, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const settle = useCallback((confirmed: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    current?.resolve(confirmed);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <Dialog
        open={pending !== null}
        onClose={() => settle(false)}
        title={pending?.options.title ?? t("common.confirmTitle")}
        variant="responsive"
      >
        <div className="flex flex-col gap-5">
          <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {pending?.options.description ?? ""}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => settle(false)}>
              {pending?.options.cancelLabel ?? t("common.cancel")}
            </Button>
            <Button
              variant={pending?.options.destructive ? "danger" : "default"}
              onClick={() => settle(true)}
            >
              {pending?.options.confirmLabel ?? t("common.confirm")}
            </Button>
          </div>
        </div>
      </Dialog>
    </ConfirmContext.Provider>
  );
}
