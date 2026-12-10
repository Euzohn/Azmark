"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface EntityDetailHeroProps {
  backHref: string;
  eyebrow: string;
  title: string;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  icon: React.ReactNode;
  actions?: React.ReactNode;
  sideLabel?: string;
  sideValue?: React.ReactNode;
  sideMeta?: React.ReactNode;
  media?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function EntityDetailHero({
  backHref,
  eyebrow,
  title,
  subtitle,
  badge,
  icon,
  actions,
  sideLabel,
  sideValue,
  sideMeta,
  media,
  children,
  className,
}: EntityDetailHeroProps) {
  const { t } = useI18n();

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("common.back")}
        </Link>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>

      <section className="dashboard-hero animate-fade-in-up relative overflow-hidden rounded-[2rem] text-hero-foreground">
        <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-55" />
        <div className="relative grid min-h-[25rem] lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="flex min-w-0 flex-col p-6 sm:p-8 lg:p-10 xl:p-12">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="eyebrow flex items-center gap-2 text-hero-muted">
                {icon}
                {eyebrow}
              </span>
              {badge}
            </div>

            <h1 className="mt-7 max-w-4xl break-words font-display text-[clamp(2.5rem,5.6vw,5.4rem)] font-medium leading-[0.94] tracking-[-0.06em]">
              {title}
            </h1>
            {subtitle ? (
              <div className="mt-4 max-w-2xl text-sm leading-6 text-hero-muted">{subtitle}</div>
            ) : null}
            {children}
          </div>

          <div className="relative flex min-h-[16rem] items-center justify-center overflow-hidden border-t border-hero-border p-8 lg:min-h-0 lg:border-l lg:border-t-0">
            {media ? (
              <>
                {media}
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,15,13,0.14),rgba(10,15,13,0.62))]" />
              </>
            ) : (
              <>
                <div aria-hidden className="absolute h-56 w-56 rounded-full border border-white/10" />
                <div
                  aria-hidden
                  className="absolute h-40 w-40 rounded-full border border-dashed border-white/15"
                />
              </>
            )}
            <div className="relative max-w-[13rem] text-center drop-shadow-[0_2px_16px_rgba(0,0,0,0.34)]">
              {!media ? (
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-hero-border bg-white/[0.06] text-hero-foreground">
                  {icon}
                </div>
              ) : null}
              {sideLabel ? <div className="eyebrow mt-5 text-hero-foreground/75">{sideLabel}</div> : null}
              {sideValue ? (
                <div className="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.04em] text-hero-foreground">
                  {sideValue}
                </div>
              ) : null}
              {sideMeta ? <div className="mt-2 text-xs text-hero-foreground/75">{sideMeta}</div> : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
