"use client";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function FormActions({
  onCancel,
  submitting,
  disabled = false,
  className,
}: {
  onCancel?: () => void;
  submitting?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useI18n();

  return (
    <div
      className={cn(
        "sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mt-5 flex items-center justify-end gap-2 rounded-full border border-border/80 bg-background/90 p-2 shadow-[0_18px_48px_-34px_color-mix(in_srgb,var(--foreground)_45%,transparent)] backdrop-blur-xl md:static md:mt-4 md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none",
        className,
      )}
    >
      {onCancel ? (
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      ) : null}
      <Button type="submit" disabled={submitting || disabled}>
        {submitting ? t("common.loading") : t("common.save")}
      </Button>
    </div>
  );
}
