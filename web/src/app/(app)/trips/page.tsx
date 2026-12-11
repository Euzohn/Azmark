"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Backpack,
  CalendarDays,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { PhotoImage } from "@/components/photo-image";
import { TripStatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Fab } from "@/components/ui/fab";
import { Pagination, usePageClamp } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { LIST_PAGE_SIZE, parsePage } from "@/lib/pagination";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";
import type { Trip } from "@/lib/types";
import { cn } from "@/lib/utils";

function formatDate(value: string | null, locale: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
}

function tripDateParts(value: string | null, locale: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    day: date.toLocaleDateString(locale, { day: "2-digit", timeZone: "UTC" }),
    month: date.toLocaleDateString(locale, { month: "short", timeZone: "UTC" }),
    monthLong: date.toLocaleDateString(locale, { month: "long", timeZone: "UTC" }),
    year: date.toLocaleDateString(locale, { year: "numeric", timeZone: "UTC" }),
  };
}

function TripCard({
  trip,
  featured,
  onDelete,
}: {
  trip: Trip;
  featured: boolean;
  onDelete: () => void;
}) {
  const { t, locale } = useI18n();
  const start = formatDate(trip.start_date, locale);
  const end = formatDate(trip.end_date, locale);
  const dates = start && end ? t("trips.dates", { start, end }) : start || end;
  const coverDate = tripDateParts(trip.start_date ?? trip.created_at, locale);

  return (
    <article
      className={cn(
        "group relative min-w-0 overflow-hidden",
        featured
          ? "dashboard-hero rounded-[2rem] text-hero-foreground lg:col-span-2"
          : "surface-card rounded-[1.65rem] border border-border/80 bg-card text-card-foreground",
      )}
    >
      <div
        aria-hidden
        className={cn(
          "dashboard-atlas-grid absolute inset-0",
          featured ? "opacity-60" : "opacity-25 mix-blend-multiply dark:mix-blend-screen",
        )}
      />

      {!featured && trip.cover_photo_id ? (
        <div className="relative h-36 overflow-hidden border-b border-border/70 bg-muted">
          <PhotoImage
            id={trip.cover_photo_id}
            alt={trip.name}
            className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.025]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
        </div>
      ) : null}

      <div
        className={cn(
          "relative grid",
          featured
            ? "min-h-[30rem] lg:grid-cols-[minmax(0,1fr)_20rem]"
            : trip.cover_photo_id
              ? "min-h-[18rem]"
              : "min-h-[23rem]",
        )}
      >
        <div className={cn("flex min-w-0 flex-col p-6 sm:p-8", featured && "lg:p-10")}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div
                className={cn(
                  "eyebrow flex items-center gap-2",
                  featured ? "text-hero-muted" : "text-muted-foreground",
                )}
              >
                <Backpack className="h-3.5 w-3.5" strokeWidth={1.75} />
                {coverDate?.year ?? t("nav.trips")}
              </div>
              <Link href={`/trips/${trip.id}`} className="mt-3 block">
                <h2
                  className={cn(
                    "line-clamp-2 font-display font-medium leading-[1.03] tracking-[-0.045em] transition-opacity hover:opacity-75",
                    featured
                      ? "text-[clamp(2rem,3.6vw,3.5rem)]"
                      : "text-[clamp(1.85rem,3vw,2.8rem)]",
                  )}
                >
                  {trip.name || "—"}
                </h2>
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <TripStatusBadge status={trip.status} />
              <button
                type="button"
                onClick={onDelete}
                aria-label={t("common.delete")}
                className={cn(
                  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors",
                  featured
                    ? "text-hero-muted hover:bg-white/10 hover:text-hero-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <Link href={`/trips/${trip.id}`} className="group/route mt-6 block min-w-0">
            <div
              className={cn(
                "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 font-display font-medium leading-[1] tracking-[-0.045em]",
                featured
                  ? "text-[clamp(1.85rem,3.2vw,3.25rem)]"
                  : "text-[clamp(1.65rem,2.8vw,2.5rem)]",
              )}
            >
              <span className="max-w-full break-words">{trip.origin || "—"}</span>
              <span
                aria-hidden
                className={cn(
                  "relative flex h-7 w-11 shrink-0 items-center justify-center",
                  featured ? "text-hero-foreground/60" : "text-primary/65",
                )}
              >
                <span className="absolute inset-x-0 top-1/2 h-px bg-current" />
                <ArrowRight
                  className="relative h-5 w-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/route:translate-x-1.5"
                  strokeWidth={1.5}
                />
              </span>
              <span className="max-w-full break-words">{trip.destination || "—"}</span>
            </div>
          </Link>

          {trip.description ? (
            <p
              className={cn(
                "mt-6 line-clamp-2 max-w-2xl text-sm leading-6",
                featured ? "text-hero-muted" : "text-muted-foreground",
              )}
            >
              {trip.description}
            </p>
          ) : null}

          <div
            className={cn(
              "mt-auto flex flex-wrap items-end justify-between gap-4 border-t pt-6",
              featured ? "border-hero-border" : "border-border/75",
            )}
          >
            <div
              className={cn(
                "flex items-center gap-2 text-xs font-medium",
                featured ? "text-hero-muted" : "text-muted-foreground",
              )}
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              <span>{dates || "—"}</span>
            </div>

            <Link
              href={`/trips/${trip.id}`}
              className={cn(
                "group/open inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5",
                featured
                  ? "border border-hero-border bg-white/[0.06] text-hero-foreground hover:bg-white/[0.1]"
                  : "border border-border bg-background/60 text-foreground hover:bg-muted",
              )}
            >
              {t("common.viewAll")}
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/open:-translate-y-0.5 group-hover/open:translate-x-0.5" />
            </Link>
          </div>
        </div>

        {featured ? (
          <div className="relative hidden items-center justify-center overflow-hidden border-l border-hero-border lg:flex">
            {trip.cover_photo_id ? (
              <>
                <PhotoImage
                  id={trip.cover_photo_id}
                  alt={trip.name}
                  className="absolute inset-0 h-full w-full object-cover opacity-75"
                />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,15,13,0.18),rgba(10,15,13,0.68))]" />
              </>
            ) : (
              <>
                <div aria-hidden className="absolute h-64 w-64 rounded-full border border-white/10" />
                <div
                  aria-hidden
                  className="absolute h-48 w-48 rounded-full border border-dashed border-white/15"
                />
              </>
            )}
            <div className="relative text-center drop-shadow-[0_2px_16px_rgba(0,0,0,0.38)]">
              <div className="eyebrow text-hero-foreground/80">{coverDate?.monthLong}</div>
              <div className="mt-3 font-display text-[7rem] font-medium leading-[0.75] tracking-[-0.07em] tabular-nums">
                {coverDate?.day ?? "—"}
              </div>
              <div className="mt-5 text-xs font-medium tracking-[0.24em] text-hero-foreground/80">
                {coverDate?.year}
              </div>
            </div>
          </div>
        ) : (
          !trip.cover_photo_id ? (
            <div
              aria-hidden
              className="pointer-events-none absolute right-5 top-20 font-display text-[7rem] font-medium leading-none tracking-[-0.08em] text-foreground/[0.035]"
            >
              {coverDate?.year}
            </div>
          ) : null
        )}
      </div>
    </article>
  );
}

function TripsContent() {
  const { t } = useI18n();
  usePageTitle(t("nav.trips"));
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState<Trip | null>(null);
  const [page, setPage] = useState(() => parsePage(searchParams.get("page")));

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["trips", { page }],
    queryFn: () => api.listTrips({ page, page_size: LIST_PAGE_SIZE }),
  });
  usePageClamp(page, data?.total, LIST_PAGE_SIZE, setPage);

  useEffect(() => {
    window.history.replaceState(null, "", page > 1 ? `/trips?page=${page}` : "/trips");
  }, [page]);

  const changePage = (next: number) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTrip(id),
    onSuccess: () => {
      setPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("trips.title")}
        subtitle={data ? t("trips.total", { count: data.total }) : undefined}
        actions={
          <Link href="/trips/new">
            <Button className="hidden md:inline-flex">
              <Plus className="h-4 w-4" />
              {t("trips.add")}
            </Button>
          </Link>
        }
      />

      {isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-card p-5"
        >
          <span className="text-sm text-danger">{t("common.error")}</span>
          <Button variant="outline" onClick={() => void refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-[30rem] w-full rounded-[2rem] lg:col-span-2" />
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-[23rem] w-full rounded-[1.65rem]" />
          ))}
        </div>
      ) : null}

      {data && !isError && data.items.length === 0 ? (
        <EmptyState
          icon={Backpack}
          title={t("trips.empty")}
          hint={t("trips.emptyHint")}
          action={
            <Link href="/trips/new">
              <Button variant="outline">
                <Plus className="h-4 w-4" />
                {t("trips.add")}
              </Button>
            </Link>
          }
        />
      ) : null}

      <div className="flex flex-col gap-5">
        <div className="grid gap-4 lg:grid-cols-2">
          {data?.items.map((trip, index) => (
            <TripCard
              key={trip.id}
              trip={trip}
              featured={index === 0}
              onDelete={() => {
                remove.reset();
                setPendingDelete(trip);
              }}
            />
          ))}
        </div>
        {data ? (
          <Pagination
            page={page}
            total={data.total}
            pageSize={LIST_PAGE_SIZE}
            onPage={changePage}
            label={t("common.pagination")}
          />
        ) : null}
      </div>

      <Dialog
        open={pendingDelete !== null}
        onClose={() => {
          if (!remove.isPending) setPendingDelete(null);
        }}
        title={t("common.confirmDelete")}
        variant="responsive"
      >
        <p className="text-sm text-muted-foreground">{t("trips.deleteConfirm")}</p>
        {remove.isError ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t("common.error")}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="outline"
            disabled={remove.isPending}
            onClick={() => setPendingDelete(null)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => {
              if (pendingDelete) remove.mutate(pendingDelete.id);
            }}
          >
            {t(remove.isPending ? "common.loading" : "common.delete")}
          </Button>
        </div>
      </Dialog>

      <Fab label={t("trips.add")} href="/trips/new">
        <Plus className="h-6 w-6" />
      </Fab>
    </div>
  );
}

export default function TripsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5">
          <Skeleton className="h-16 w-56" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-[30rem] w-full rounded-[2rem] lg:col-span-2" />
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-[23rem] w-full rounded-[1.65rem]" />
            ))}
          </div>
        </div>
      }
    >
      <TripsContent />
    </Suspense>
  );
}
