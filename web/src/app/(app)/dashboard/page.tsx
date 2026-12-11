"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Backpack,
  Bot,
  Bus,
  CalendarDays,
  Clock3,
  Plane,
  PlaneTakeoff,
  TrainFront,
} from "lucide-react";
import Link from "next/link";

import { AirlineLogo } from "@/components/airline-logo";
import { AirlineName } from "@/components/airline-name";
import { AirportName } from "@/components/airport-name";
import { FlightStatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-store";
import { buildRollingMonthTrend } from "@/lib/dashboard-trend";
import { daysUntilDeparture, formatZonedDateTime } from "@/lib/datetime";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";
import type { BreakdownItem, DashboardRecord, DashboardStats } from "@/lib/types";

function recordHref(record: DashboardRecord): string {
  if (record.type === "train") return `/trains/${record.id}`;
  if (record.type === "other") return `/transports/${record.id}`;
  return `/flights/${record.id}`;
}

function RecordTypeIcon({ type, className = "h-4 w-4" }: { type: string; className?: string }) {
  if (type === "train") return <TrainFront className={className} />;
  if (type === "other") return <Bus className={className} />;
  return <Plane className={className} />;
}

function recordDateParts(record: DashboardRecord, locale: string) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    formatZonedDateTime(record.departure_time, locale, record.departure_timezone, options);

  return {
    day: format({ day: "2-digit" }),
    month: format({ month: "short" }),
    monthLong: format({ month: "long" }),
    year: format({ year: "numeric" }),
    weekday: format({ weekday: "long" }),
    time: format({ hour: "2-digit", minute: "2-digit" }),
    summary: format({
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }),
  };
}

function RecordRow({ record }: { record: DashboardRecord }) {
  const { locale } = useI18n();
  const parts = recordDateParts(record, locale);

  return (
    <Link
      href={recordHref(record)}
      className="group grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border-b border-border/75 py-5 transition-[background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] first:border-t hover:border-primary/30 hover:bg-muted/45 focus-visible:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:grid-cols-[4.25rem_minmax(0,1fr)_auto] sm:gap-5 sm:py-6"
    >
      <div className="flex flex-col border-r border-border/70 pr-3">
        <span className="font-display text-2xl font-medium leading-none tracking-[-0.04em] tabular-nums text-foreground sm:text-3xl">
          {parts.day}
        </span>
        <span className="eyebrow mt-1.5 text-[9px] tracking-[0.16em] text-muted-foreground">
          {parts.month}
        </span>
      </div>

      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          {record.type === "flight" ? (
            <AirlineLogo code={record.airline_code} className="h-7 w-7 sm:h-8 sm:w-8" />
          ) : (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground sm:h-8 sm:w-8">
              <RecordTypeIcon type={record.type} className="h-3.5 w-3.5" />
            </span>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold tracking-[-0.01em] text-foreground">
            <span className="max-w-[12rem] truncate">
              {record.origin ? <AirportName value={record.origin} /> : "—"}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2.25} />
            <span className="max-w-[12rem] truncate">
              {record.destination ? <AirportName value={record.destination} /> : "—"}
            </span>
            {record.service_number ? (
              <span className="ml-1 shrink-0 text-[11px] font-normal tracking-normal text-muted-foreground">
                {record.service_number}
              </span>
            ) : null}
          </div>
        </div>
        <div className="mt-1.5 flex min-w-0 items-center gap-2">
          <div className="min-w-0 truncate text-xs text-muted-foreground">{parts.summary}</div>
          <span className="shrink-0 sm:hidden">
            <FlightStatusBadge status={record.status} />
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="hidden sm:inline-flex">
          <FlightStatusBadge status={record.status} />
        </span>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground/50 transition-[color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>
    </Link>
  );
}

function UpcomingHero({ record }: { record: DashboardRecord }) {
  const { t, locale } = useI18n();
  const parts = recordDateParts(record, locale);
  const days = daysUntilDeparture(record.departure_time, record.departure_timezone);
  const typeLabel =
    record.type === "train"
      ? t("dashboard.stats.trains")
      : record.type === "other"
        ? t("dashboard.stats.transports")
        : t("dashboard.stats.flights");
  const countdown =
    days === null
      ? null
      : days < 0
        ? t("dashboard.departed")
        : days === 0
          ? t("dashboard.departsToday")
          : days === 1
            ? t("dashboard.departsTomorrow")
            : t("dashboard.departsInDays", { days });

  return (
    <section className="dashboard-hero animate-fade-in-up relative overflow-hidden rounded-[2rem] text-hero-foreground">
      <h2 className="sr-only">{t("dashboard.upcoming")}</h2>
      <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-70" />
      <div className="relative grid min-h-[430px] lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.72fr)]">
        <div className="flex min-w-0 flex-col p-6 sm:p-8 lg:p-11 xl:p-12">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="eyebrow inline-flex items-center gap-2 rounded-full border border-hero-border bg-white/[0.06] px-3 py-1.5 text-hero-foreground">
              <PlaneTakeoff className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t("dashboard.upcoming")}
            </span>
            {countdown ? (
              <span className="rounded-full bg-hero-foreground px-3 py-1.5 text-xs font-semibold text-hero">
                {countdown}
              </span>
            ) : null}
            {record.service_number ? (
              <span className="rounded-full border border-hero-border px-3 py-1.5 text-xs font-medium tabular-nums text-hero-muted">
                {record.service_number}
              </span>
            ) : null}
          </div>

          <Link href={recordHref(record)} className="group mt-10 flex min-w-0 flex-col">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 font-display text-[clamp(2.9rem,6vw,6.2rem)] font-medium leading-[0.9] tracking-[-0.065em]">
              <span className="max-w-full break-words">{record.origin ?? "—"}</span>
              <span
                aria-hidden
                className="relative flex h-9 w-14 shrink-0 items-center justify-center text-hero-foreground/70 sm:h-11 sm:w-20"
              >
                <span className="absolute inset-x-0 top-1/2 h-px bg-current opacity-45" />
                <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-current" />
                <ArrowRight
                  className="relative h-6 w-6 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-2 sm:h-8 sm:w-8"
                  strokeWidth={1.5}
                />
              </span>
              <span className="max-w-full break-words">{record.destination ?? "—"}</span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-hero-muted">
              <span>
                <AirportName value={record.origin} />
              </span>
              <span aria-hidden>·</span>
              <span>
                <AirportName value={record.destination} />
              </span>
            </div>
          </Link>

          <div className="mt-auto grid gap-6 border-t border-hero-border pt-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <div className="eyebrow flex items-center gap-2 text-hero-muted">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {t("dashboard.upcoming")}
                </div>
                <div className="mt-2 text-sm font-medium text-hero-foreground">{parts.summary}</div>
              </div>
              <div>
                <div className="eyebrow text-hero-muted">{typeLabel}</div>
                <div className="mt-2 text-sm font-medium text-hero-foreground">
                  {record.type === "flight" ? (
                    <AirlineName code={record.airline_code} fallback={record.carrier} />
                  ) : (
                    <>{record.carrier ?? record.service_number ?? "—"}</>
                  )}
                </div>
              </div>
            </div>

            <Link
              href={recordHref(record)}
              className="group/cta inline-flex w-fit items-center gap-3 rounded-full border border-hero-border bg-white/[0.06] px-5 py-3 text-sm font-medium text-hero-foreground transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/[0.1]"
            >
              {t("dashboard.openRecord")}
              <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5" />
            </Link>
          </div>
        </div>

        <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden border-t border-hero-border p-8 lg:min-h-0 lg:border-l lg:border-t-0">
          <div aria-hidden className="absolute h-[19rem] w-[19rem] rounded-full border border-white/10" />
          <div
            aria-hidden
            className="absolute h-[15rem] w-[15rem] rounded-full border border-dashed border-white/15"
          />
          <div
            aria-hidden
            className="absolute h-[10.5rem] w-[10.5rem] rounded-full bg-white/[0.025] shadow-[inset_0_0_60px_rgba(255,255,255,0.04)]"
          />

          <span className="eyebrow absolute left-6 top-6 text-hero-muted">{t("app.name")}</span>
          <span className="absolute bottom-6 right-6 text-right text-[10px] uppercase tracking-[0.18em] text-hero-muted">
            {typeLabel}
            {record.service_number ? ` · ${record.service_number}` : ""}
          </span>

          <div className="relative text-center">
            <div className="eyebrow text-hero-muted">{parts.monthLong}</div>
            <div className="mt-2 font-display text-[clamp(6rem,10vw,9rem)] font-medium leading-[0.72] tracking-[-0.075em] tabular-nums text-hero-foreground">
              {parts.day}
            </div>
            <div className="mt-5 text-xs font-medium tracking-[0.24em] text-hero-muted">
              {parts.year}
            </div>
            <div className="mx-auto my-5 h-px w-14 bg-hero-border" />
            <div className="font-display text-2xl font-medium tracking-[-0.03em] tabular-nums text-hero-foreground">
              {parts.time}
            </div>
            <div className="mt-1 text-xs text-hero-muted">{parts.weekday}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function NoUpcomingHero() {
  const { t } = useI18n();

  return (
    <section className="dashboard-hero animate-fade-in-up relative overflow-hidden rounded-[2rem] text-hero-foreground">
      <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-60" />
      <div className="relative grid gap-10 p-7 sm:p-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-center lg:p-12">
        <div>
          <div className="eyebrow flex items-center gap-2 text-hero-muted">
            <PlaneTakeoff className="h-4 w-4" />
            {t("dashboard.upcoming")}
          </div>
          <h2 className="mt-5 max-w-3xl font-display text-[clamp(2.6rem,5vw,5rem)] font-medium leading-[0.98] tracking-[-0.055em]">
            {t("dashboard.noUpcoming")}
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-6 text-hero-muted">
            {t("dashboard.noUpcomingHint")}
          </p>
          <Link
            href="/flights/new"
            className="group mt-8 inline-flex items-center gap-3 rounded-full bg-hero-foreground px-5 py-3 text-sm font-semibold text-hero transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5"
          >
            <Plane className="h-4 w-4" />
            {t("flights.add")}
            <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="relative hidden h-52 items-center justify-center lg:flex">
          <div aria-hidden className="absolute h-48 w-48 rounded-full border border-white/10" />
          <div aria-hidden className="absolute h-36 w-36 rounded-full border border-dashed border-white/15" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white/[0.06] text-hero-foreground">
            <PlaneTakeoff className="h-9 w-9" strokeWidth={1.25} />
          </div>
        </div>
      </div>
    </section>
  );
}

function FootprintBand({
  stats,
  byMonth,
}: {
  stats: DashboardStats;
  byMonth: BreakdownItem[];
}) {
  const { t, locale } = useI18n();
  const metrics = [
    { label: t("dashboard.stats.countries"), value: stats.countries },
    { label: t("dashboard.stats.cities"), value: stats.cities },
    { label: t("dashboard.stats.journeys"), value: stats.journeys },
    { label: t("dashboard.stats.flights"), value: stats.flights },
    { label: t("dashboard.stats.trains"), value: stats.trains },
    { label: t("dashboard.stats.trips"), value: stats.trips },
  ];
  const trend = buildRollingMonthTrend(byMonth, locale);
  const max = Math.max(1, ...trend.map((item) => item.count));
  const total = trend.reduce((sum, item) => sum + item.count, 0);

  return (
    <section className="animate-fade-in-up border-y border-border/80 py-8 md:py-10">
      <h2 className="sr-only">{t("dashboard.footprint")}</h2>
      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr_0.9fr] lg:gap-12">
        <Link href="/map" className="group min-w-0">
          <div className="eyebrow text-muted-foreground">{t("dashboard.footprint")}</div>
          <div className="mt-3 flex min-w-0 items-baseline gap-3">
            <span className="truncate font-display text-[clamp(3.4rem,7vw,6.5rem)] font-medium leading-none tracking-[-0.065em] tabular-nums text-foreground">
              {Math.round(stats.distance_km).toLocaleString(locale)}
            </span>
            <span className="font-display text-xl text-muted-foreground">{t("stats.km")}</span>
          </div>
          <div className="mt-4 flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors group-hover:text-primary">
            {t("dashboard.stats.distance")}
            <ArrowUpRight className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>
        </Link>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-7 lg:border-l lg:border-border/80 lg:pl-10">
          {metrics.map((metric) => (
            <div key={metric.label} className="flex flex-col-reverse gap-2">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground">
                {metric.label}
              </dt>
              <dd className="font-display text-3xl font-medium leading-none tracking-[-0.04em] tabular-nums text-foreground md:text-4xl">
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="lg:border-l lg:border-border/80 lg:pl-10">
          <div className="flex items-center justify-between gap-4">
            <div className="eyebrow text-muted-foreground">{t("dashboard.trend")}</div>
            <Clock3 className="h-4 w-4 text-muted-foreground/60" strokeWidth={1.5} />
          </div>
          <div className="mt-4">
            <div className="flex h-24 items-end gap-1" aria-hidden="true">
              {trend.map((item) => (
                <div key={item.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <span
                    className="flex h-16 w-full items-end justify-center"
                    title={`${item.label}: ${item.count}`}
                  >
                    <span
                      className="w-full max-w-5 rounded-t-full bg-primary transition-[height,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        height:
                          item.count === 0
                            ? "2px"
                            : `${Math.max((item.count / max) * 100, 10)}%`,
                        opacity: item.count === 0 ? 0.18 : 1,
                      }}
                    />
                  </span>
                  <span className="text-[9px] leading-none tracking-[-0.01em] text-muted-foreground">
                    {item.shortLabel}
                  </span>
                </div>
              ))}
            </div>
            <table className="sr-only">
              <caption>{t("dashboard.trend")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.trendMonth")}</th>
                  <th scope="col">{t("dashboard.trendDepartures")}</th>
                </tr>
              </thead>
              <tbody>
                {trend.map((item) => (
                  <tr key={item.key}>
                    <th scope="row">{item.label}</th>
                    <td>{item.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {t("dashboard.trendHint", { count: total })}
          </p>
        </div>
      </div>
    </section>
  );
}

function DashboardEmpty() {
  const { t } = useI18n();

  return (
    <section className="dashboard-hero animate-fade-in-up relative overflow-hidden rounded-[2rem] text-hero-foreground">
      <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-60" />
      <div className="relative grid gap-10 p-7 sm:p-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center lg:p-12">
        <div>
          <div className="eyebrow flex items-center gap-2 text-hero-muted">
            <PlaneTakeoff className="h-4 w-4" />
            {t("app.tagline")}
          </div>
          <h2 className="mt-5 max-w-3xl font-display text-[clamp(2.7rem,5.4vw,5.4rem)] font-medium leading-[0.98] tracking-[-0.06em]">
            {t("dashboard.empty")}
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-6 text-hero-muted">
            {t("dashboard.emptyHint")}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/flights/new"
              className="group inline-flex items-center gap-3 rounded-full bg-hero-foreground px-5 py-3 text-sm font-semibold text-hero transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5"
            >
              <Plane className="h-4 w-4" />
              {t("flights.add")}
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <Link
              href="/trains/new"
              className="inline-flex items-center gap-3 rounded-full border border-hero-border bg-white/[0.06] px-5 py-3 text-sm font-medium text-hero-foreground transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/[0.1]"
            >
              <TrainFront className="h-4 w-4" />
              {t("trains.add")}
            </Link>
            <Link
              href="/ai"
              className="inline-flex items-center gap-3 rounded-full border border-hero-border bg-white/[0.06] px-5 py-3 text-sm font-medium text-hero-foreground transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/[0.1]"
            >
              <Bot className="h-4 w-4" />
              {t("nav.ai")}
            </Link>
          </div>
        </div>

        <div className="relative hidden h-60 items-center justify-center lg:flex">
          <div aria-hidden className="absolute h-52 w-52 rounded-full border border-white/10" />
          <div aria-hidden className="absolute h-40 w-40 rounded-full border border-dashed border-white/15" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white/[0.06]">
            <PlaneTakeoff className="h-10 w-10" strokeWidth={1.2} />
          </div>
        </div>
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const { t } = useI18n();
  usePageTitle(t("nav.dashboard"));
  const { user } = useAuth();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard"],
    queryFn: api.getDashboard,
  });

  const name = user?.display_name ?? user?.username ?? "";
  const stats = data?.stats;
  const hasRecords = (stats?.journeys ?? 0) + (stats?.hotels ?? 0) + (stats?.trips ?? 0) > 0;

  return (
    <div className="flex flex-col gap-8 pb-4 md:gap-10">
      <header className="flex animate-fade-in-up flex-col gap-6 pb-1 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="eyebrow text-muted-foreground">{t("dashboard.archiveLabel")}</div>
          <h1 className="mt-4 max-w-4xl font-display text-[clamp(2.8rem,5.8vw,5.6rem)] font-medium leading-[0.94] tracking-[-0.06em] text-foreground">
            {name ? t("dashboard.greeting", { name }) : t("dashboard.title")}
          </h1>
          <p className="mt-4 max-w-[56ch] text-sm leading-6 text-muted-foreground md:text-base">
            {t("app.tagline")}
          </p>
        </div>
        <Link
          href="/records"
          className={buttonVariants({ variant: "outline", className: "w-fit shrink-0" })}
        >
          {t("nav.records")}
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </header>

      {isLoading ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-8">
          <span className="sr-only">{t("common.loading")}</span>
          <Skeleton aria-hidden="true" className="h-[430px] w-full rounded-[2rem]" />
          <Skeleton aria-hidden="true" className="h-52 w-full rounded-2xl" />
          <Skeleton aria-hidden="true" className="h-72 w-full rounded-2xl" />
        </div>
      ) : null}

      {isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-card p-5"
        >
          <span className="text-sm text-danger">{t("dashboard.loadError")}</span>
          <Button variant="outline" onClick={() => void refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && !hasRecords ? <DashboardEmpty /> : null}

      {!isLoading && !isError && hasRecords && data && stats ? (
        <>
          {data.upcoming ? <UpcomingHero record={data.upcoming} /> : <NoUpcomingHero />}

          <FootprintBand stats={stats} byMonth={data.by_month} />

          <section className="animate-fade-in-up">
            <div className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="eyebrow text-muted-foreground">{t("nav.records")}</div>
                <h2 className="mt-2 font-display text-3xl font-medium tracking-[-0.045em] text-foreground md:text-4xl">
                  {t("dashboard.recent")}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">{t("dashboard.recentHint")}</p>
              </div>
              <div className="flex items-center gap-1">
                <Link
                  href="/trips"
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className: "max-sm:h-11",
                  })}
                >
                  <Backpack className="h-4 w-4" />
                  {t("nav.trips")}
                </Link>
                <Link
                  href="/records"
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className: "max-sm:h-11",
                  })}
                >
                  {t("dashboard.viewAll")}
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div>
              {data.recent.length > 0 ? (
                data.recent.map((record) => <RecordRow key={record.id} record={record} />)
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  {t("dashboard.recentEmpty")}
                </p>
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
