"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function usePageClamp(
  page: number,
  total: number | undefined,
  pageSize: number,
  setPage: (page: number) => void,
) {
  const pages = Math.max(1, Math.ceil((total ?? 0) / pageSize));
  useEffect(() => {
    // The server response is authoritative after deletes and filter changes.
    if (total !== undefined && page > pages) setPage(pages);
  }, [page, pages, setPage, total]);
}

export function Pagination({
  page,
  total,
  pageSize,
  onPage,
  label,
  className,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  label: string;
  className?: string;
}) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;

  return (
    <nav
      aria-label={label}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-border pt-4",
        className,
      )}
    >
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPage(Math.max(1, page - 1))}
        className="min-h-11 w-full"
      >
        {t("common.previous")}
      </Button>
      <span
        aria-live="polite"
        className="whitespace-nowrap px-1 text-center text-xs text-muted-foreground sm:text-sm"
      >
        {t("common.pageOf", { page, pages })}
      </span>
      <Button
        variant="outline"
        disabled={page >= pages}
        onClick={() => onPage(Math.min(pages, page + 1))}
        className="min-h-11 w-full"
      >
        {t("common.next")}
      </Button>
    </nav>
  );
}
