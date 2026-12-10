"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  className?: string;
}

/**
 * Unified page header used across the app so every page opens with the same
 * rhythm: optional back link, optional eyebrow, display title, muted subtitle,
 * and a right-aligned actions slot. Replaces ad-hoc per-page header markup.
 */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  backHref,
  backLabel,
  className,
}: PageHeaderProps) {
  const { t } = useI18n();
  return (
    <div className={cn("flex animate-fade-in-up flex-col gap-3", className)}>
      {backHref ? (
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
            {backLabel ?? t("common.back")}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <div className="eyebrow mb-3 text-muted-foreground">{eyebrow}</div>
          ) : null}
          <h1 className="max-w-4xl font-display text-[clamp(2.15rem,4vw,3.75rem)] font-medium leading-[1.04] tracking-[-0.045em] text-foreground">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-3 max-w-[62ch] text-sm leading-6 text-muted-foreground md:text-base">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}
