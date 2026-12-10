"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface TransportDetailHeroProps {
  backHref: string;
  eyebrow: string;
  subtitle?: React.ReactNode;
  status: React.ReactNode;
  icon: React.ReactNode;
  origin: string | null;
  destination: string | null;
  originMeta?: React.ReactNode;
  destinationMeta?: React.ReactNode;
  departureLabel: string;
  departureValue: string;
  arrivalLabel: string;
  arrivalValue: string;
  stampLabel: string;
  stampValue: string | null;
  stampMeta?: React.ReactNode;
  actions?: React.ReactNode;
}

export function TransportDetailHero({
  backHref,
  eyebrow,
  subtitle,
  status,
  icon,
  origin,
  destination,
  originMeta,
  destinationMeta,
  departureLabel,
  departureValue,
  arrivalLabel,
  arrivalValue,
  stampLabel,
  stampValue,
  stampMeta,
  actions,
}: TransportDetailHeroProps) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-3">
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

      <section className="detail-hero animate-fade-in-up relative overflow-hidden rounded-[2rem] text-foreground">
        <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-30" />
        <div className="relative grid min-h-[27rem] lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="flex min-w-0 flex-col p-6 sm:p-8 lg:p-10 xl:p-12">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="eyebrow flex items-center gap-2 text-muted-foreground">
                {icon}
                {eyebrow}
              </span>
              {status}
              {subtitle ? (
                <span className="text-xs font-medium text-muted-foreground">{subtitle}</span>
              ) : null}
            </div>

            <div className="mt-9 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 font-display text-[clamp(2.7rem,5.8vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.06em]">
              <span className="max-w-full break-words">{origin ?? "—"}</span>
              <span
                aria-hidden
                className="relative flex h-9 w-14 shrink-0 items-center justify-center text-primary/60 sm:h-11 sm:w-20"
              >
                <span className="absolute inset-x-0 top-1/2 h-px bg-current opacity-45" />
                <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-current" />
                <ArrowRight className="relative h-6 w-6 sm:h-8 sm:w-8" strokeWidth={1.5} />
              </span>
              <span className="max-w-full break-words">{destination ?? "—"}</span>
            </div>

            <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>{originMeta ?? origin ?? "—"}</span>
              <span aria-hidden>·</span>
              <span>{destinationMeta ?? destination ?? "—"}</span>
            </div>

            <dl className="mt-auto grid gap-6 border-t border-border/70 pt-7 sm:grid-cols-2">
              <div>
                <dt className="eyebrow text-muted-foreground">{departureLabel}</dt>
                <dd className="mt-2 text-sm font-medium tabular-nums text-foreground">
                  {departureValue}
                </dd>
              </div>
              <div>
                <dt className="eyebrow text-muted-foreground">{arrivalLabel}</dt>
                <dd className="mt-2 text-sm font-medium tabular-nums text-foreground">
                  {arrivalValue}
                </dd>
              </div>
            </dl>
          </div>

          <div className="relative flex min-h-[16rem] items-center justify-center overflow-hidden border-t border-border/70 p-8 lg:min-h-0 lg:border-l lg:border-t-0">
            <div aria-hidden className="absolute h-56 w-56 rounded-full border border-primary/10" />
            <div
              aria-hidden
              className="absolute h-40 w-40 rounded-full border border-dashed border-primary/15"
            />
            <div className="relative max-w-[12rem] text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border/70 bg-white/[0.06] text-foreground">
                {icon}
              </div>
              <div className="eyebrow mt-5 text-muted-foreground">{stampLabel}</div>
              <div className="mt-2 truncate font-display text-2xl font-medium tracking-[-0.035em] text-foreground">
                {stampValue || "—"}
              </div>
              {stampMeta ? (
                <div className="mt-2 truncate text-xs text-muted-foreground">{stampMeta}</div>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function DetailSection({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-t border-border/80 pt-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-medium tracking-[-0.035em] text-foreground">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function DetailField({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1.5 break-words text-sm font-medium text-foreground">{value || "—"}</dd>
    </div>
  );
}
