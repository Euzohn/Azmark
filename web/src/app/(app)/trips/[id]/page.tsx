"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  ArrowUpDown,
  BedDouble,
  Bus,
  CalendarDays,
  MapPin,
  Plane,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  TrainFront,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { AirlineLogo } from "@/components/airline-logo";
import { AirlineName } from "@/components/airline-name";
import { PhotoImage } from "@/components/photo-image";
import { AirportName } from "@/components/airport-name";
import { FlightStatusBadge, TripStatusBadge } from "@/components/status-badge";
import { TripExtras } from "@/components/trip-extras";
import { TripForm } from "@/components/trip-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatZonedDateTime } from "@/lib/datetime";
import { useI18n } from "@/lib/i18n";
import { notifySaved } from "@/lib/status-toast";
import { usePageTitle } from "@/lib/page-title";
import { useTimelineDirection } from "@/lib/timeline-direction";
import type {
  OtherTransport,
  TimelineRecord,
  Train,
  TripDetail,
  TripInput,
  TripItem,
} from "@/lib/types";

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
    month: date.toLocaleDateString(locale, { month: "long", timeZone: "UTC" }),
    year: date.toLocaleDateString(locale, { year: "numeric", timeZone: "UTC" }),
  };
}

function isTrainRecord(record: TimelineRecord): record is Train {
  return record.type === "train";
}

function isOtherRecord(record: TimelineRecord): record is OtherTransport {
  return record.type === "other";
}

export default function TripDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const [direction, setDirection] = useTimelineDirection();

  const { data, isLoading } = useQuery({
    queryKey: ["trip", id, direction],
    queryFn: () => api.getTrip(id, direction),
    enabled: Boolean(id),
  });
  usePageTitle(data?.name ?? t("nav.trips"));

  const update = useMutation({
    mutationFn: (input: TripInput) => api.updateTrip(id, input, direction),
    onSuccess: (updated) => {
      // Write the server's answer straight into the cache so the header and the
      // edit-diff markers settle immediately instead of waiting on a refetch.
      queryClient.setQueryData<TripDetail>(["trip", id, direction], (prev) =>
        prev ? { ...prev, ...updated } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      queryClient.invalidateQueries({ queryKey: ["trip", id] });
      notifySaved();
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteTrip(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      router.push("/trips");
    },
  });

  const reorder = useMutation({
    mutationFn: (itemIds: string[]) => api.reorderTripItems(id, itemIds),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trip", id] }),
  });

  const repairTimeline = useMutation({
    mutationFn: () => api.repairTripTimeline(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trip", id] }),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-2/5" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    );
  }
  if (!data) {
    return <p className="text-sm text-muted-foreground">{t("common.empty")}</p>;
  }

  const start = formatDate(data.start_date, locale);
  const end = formatDate(data.end_date, locale);
  const dates = start && end ? t("trips.dates", { start, end }) : null;

  // Older API responses may not include items yet; fall back to records.
  const items: TripItem[] =
    data.items && data.items.length > 0
      ? data.items
      : data.records.map((record) => ({
          id: record.id,
          item_type: "transport",
          item_id: record.id,
          sort_order: 0,
          time_kind: "instant",
          start_at: record.departure_time,
          end_at: record.arrival_time,
          start_date: null,
          end_date: null,
          timezone: record.departure_timezone,
          is_unscheduled: record.departure_time === null,
          record,
          hotel: null,
          activity: null,
        }));
  const displayItems = items.filter(
    (item) => item.record !== null || item.hotel !== null || item.activity !== null,
  );
  // Chronological timelines derive their order from event times; only manual
  // trips expose move controls. A missing projection must be repaired first.
  const canReorder =
    data.timeline_order_mode === "manual" &&
    Boolean(data.items && data.items.length > 1) &&
    items.every((item) => item.id !== null);
  const needsRepair = data.items?.some((item) => item.id === null) ?? false;

  const moveItem = (itemId: string | null, direction: -1 | 1) => {
    if (!itemId) return;
    const ids = items.map((item) => item.id);
    if (ids.some((candidate) => candidate === null)) return;
    const ordered = ids as string[];
    const index = ordered.indexOf(itemId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    reorder.mutate(ordered);
  };

  const toggleOrderMode = () => {
    update.mutate({
      timeline_order_mode:
        data.timeline_order_mode === "manual" ? "chronological" : "manual",
    });
  };

  const coverDate = tripDateParts(data.start_date ?? data.created_at, locale);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/trips"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("common.back")}
      </Link>

      <section className="dashboard-hero animate-fade-in-up relative overflow-hidden rounded-[2rem] text-hero-foreground">
        <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-65" />
        <div className="relative grid min-h-[31rem] lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col p-6 sm:p-8 lg:p-10 xl:p-12">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="eyebrow inline-flex items-center gap-2 rounded-full border border-hero-border bg-white/[0.06] px-3 py-1.5 text-hero-foreground">
                <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
                {coverDate?.year ?? t("nav.trips")}
              </span>
              <TripStatusBadge status={data.status} />
            </div>

            <h1 className="mt-8 max-w-4xl break-words font-display text-[clamp(2.7rem,5.8vw,5.6rem)] font-medium leading-[0.94] tracking-[-0.06em]">
              {data.name}
            </h1>

            {(data.origin || data.destination) && (
              <div className="mt-7 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 font-display text-[clamp(1.75rem,3.3vw,3.2rem)] font-medium leading-none tracking-[-0.045em] text-hero-foreground/85">
                <span className="max-w-full break-words">{data.origin || "—"}</span>
                <ArrowRight className="h-6 w-6 shrink-0 text-hero-muted" strokeWidth={1.5} />
                <span className="max-w-full break-words">{data.destination || "—"}</span>
              </div>
            )}

            {dates ? (
              <p className="mt-6 text-sm font-medium tracking-wide text-hero-muted">{dates}</p>
            ) : null}
            {data.description ? (
              <p className="mt-4 max-w-2xl text-sm leading-6 text-hero-muted">{data.description}</p>
            ) : null}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-hero-border pt-7">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/ai?q=${encodeURIComponent(
                    t("trips.aiJournalPrompt", { name: data.name }),
                  )}`}
                  className="group inline-flex items-center gap-2 rounded-full border border-hero-border bg-white/[0.06] px-4 py-2.5 text-sm font-medium transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/[0.1]"
                >
                  <Sparkles className="h-4 w-4" />
                  {t("trips.aiJournal")}
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("common.delete")}
                  title={t("common.delete")}
                  className="text-hero-muted hover:bg-white/10 hover:text-hero-foreground"
                  onClick={() => {
                    void confirm({
                      description: t("trips.deleteConfirm"),
                      destructive: true,
                    }).then((ok) => {
                      if (ok) remove.mutate();
                    });
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="text-xs font-medium tracking-[0.18em] text-hero-muted">
                {t("trips.records")} · {displayItems.length}
              </div>
            </div>
          </div>

          <div className="relative flex min-h-[17rem] items-center justify-center overflow-hidden border-t border-hero-border p-8 lg:min-h-0 lg:border-l lg:border-t-0">
            {data.cover_photo_id ? (
              <>
                <PhotoImage
                  id={data.cover_photo_id}
                  alt={data.name}
                  className="absolute inset-0 h-full w-full object-cover opacity-75"
                />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,15,13,0.18),rgba(10,15,13,0.68))]" />
              </>
            ) : (
              <>
                <div aria-hidden className="absolute h-64 w-64 rounded-full border border-white/10" />
                <div aria-hidden className="absolute h-48 w-48 rounded-full border border-dashed border-white/15" />
              </>
            )}
            <div className="relative text-center drop-shadow-[0_2px_16px_rgba(0,0,0,0.38)]">
              <div className="eyebrow text-hero-foreground/80">{coverDate?.month}</div>
              <div className="mt-3 font-display text-[7.5rem] font-medium leading-[0.72] tracking-[-0.075em] tabular-nums">
                {coverDate?.day ?? "—"}
              </div>
              <div className="mt-5 text-xs font-medium tracking-[0.24em] text-hero-foreground/80">
                {coverDate?.year}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="relative flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("trips.records")} · {displayItems.length}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {data.timeline_order_mode === "manual"
                  ? t("trips.orderMode.manual")
                  : t("trips.orderMode.chronological")}
              </span>
              {data.timeline_order_mode === "chronological" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={update.isPending}
                  onClick={() => setDirection(direction === "asc" ? "desc" : "asc")}
                  aria-label={t("trips.changeTimeDirection")}
                >
                  {direction === "asc" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                  <span className="hidden sm:inline">
                    {direction === "asc" ? t("trips.timeAscending") : t("trips.timeDescending")}
                  </span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={update.isPending}
                onClick={toggleOrderMode}
                aria-label={
                  data.timeline_order_mode === "manual"
                    ? t("trips.switchToChronological")
                    : t("trips.switchToManual")
                }
              >
                <ArrowUpDown className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {data.timeline_order_mode === "manual"
                    ? t("trips.switchToChronological")
                    : t("trips.switchToManual")}
                </span>
              </Button>
              {needsRepair ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={repairTimeline.isPending}
                  onClick={() => repairTimeline.mutate()}
                  aria-label={t("trips.repairTimeline")}
                >
                  <RefreshCw className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("trips.repairTimeline")}</span>
                </Button>
              ) : null}
            </div>
          </div>
          {reorder.isError ? (
            <p className="text-sm text-danger">{t("trips.reorderFailed")}</p>
          ) : null}
          {displayItems.length > 0 ? (
            <div
              aria-hidden
              className="absolute bottom-5 left-4 top-[4.25rem] w-px bg-border/75"
            />
          ) : null}
          {displayItems.length === 0 ? (
            <EmptyState
              icon={Plane}
              title={t("trips.noFlights")}
              hint={t("trips.noFlightsHint")}
              action={
                <Link href="/flights/new">
                  <Button variant="outline">
                    <Plus className="h-4 w-4" />
                    {t("flights.add")}
                  </Button>
                </Link>
              }
            />
          ) : (
            displayItems.map((item, index) => {
              const sectionHeading = item.is_unscheduled &&
                (index === 0 || !displayItems[index - 1].is_unscheduled) ? (
                  <h3 className="relative z-10 my-3 bg-background pl-10 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:pl-12">
                    {t("trips.unscheduled")}
                  </h3>
                ) : null;
              const itemIndex = item.id
                ? items.findIndex((entry) => entry.id === item.id)
                : -1;
              const orderControls =
                canReorder && item.id ? (
                <div className="flex shrink-0 flex-col">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 md:h-7 md:w-7"
                    disabled={itemIndex <= 0 || reorder.isPending}
                    onClick={() => moveItem(item.id, -1)}
                    title={t("trips.moveUp")}
                    aria-label={t("trips.moveUp")}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 md:h-7 md:w-7"
                    disabled={itemIndex >= items.length - 1 || reorder.isPending}
                    onClick={() => moveItem(item.id, 1)}
                    title={t("trips.moveDown")}
                    aria-label={t("trips.moveDown")}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : null;
              if (item.activity) {
                const activity = item.activity;
                return (
                  <Fragment key={item.id ?? `${item.item_type}-${item.item_id}`}>
                  {sectionHeading}
                  <div
                    key={item.id ?? `${item.item_type}-${item.item_id}`}
                    className="group relative animate-fade-in-up border-b border-border/75 transition-colors hover:bg-accent/20"
                    style={{ animationDelay: `${index * 40}ms` }}
                  >
                    <span className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border/80 bg-card text-warning shadow-sm">
                      <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                    <div className="flex items-center gap-4 py-4 pl-10 md:py-5 md:pl-12">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/activities/${activity.id}`}
                          className="font-display text-lg font-medium tracking-[-0.02em] hover:underline"
                        >
                          {activity.name}
                        </Link>
                        <div className="mt-1 flex min-w-0 items-center truncate text-xs text-muted-foreground">
                          <span>{t(`activities.type.${activity.type}`)}</span>
                          {activity.start_at
                            ? ` · ${formatZonedDateTime(
                                activity.start_at,
                                locale,
                                activity.timezone ?? item.timezone,
                                {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )}`
                            : ""}
                          {activity.place ? (
                            <>
                              {" · "}
                              <Link
                                href={`/places/${activity.place.id}`}
                                className="inline-flex min-w-0 items-center gap-1 hover:underline"
                              >
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">{activity.place.name}</span>
                              </Link>
                            </>
                          ) : null}
                        </div>
                      </div>
                      {orderControls}
                    </div>
                  </div>
                  </Fragment>
                );
              }
              if (item.hotel) {
                const hotel = item.hotel;
                return (
                  <Fragment key={item.id ?? `${item.item_type}-${item.item_id}`}>
                  {sectionHeading}
                  <div
                    key={hotel.id}
                    className="group relative animate-fade-in-up border-b border-border/75 transition-colors hover:bg-accent/20"
                    style={{ animationDelay: `${index * 40}ms` }}
                  >
                    <span className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border/80 bg-card text-primary shadow-sm">
                      <BedDouble className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                    <div className="flex items-center gap-4 py-4 pl-10 md:py-5 md:pl-12">
                      <Link
                        href={`/hotels/${hotel.id}`}
                        className="min-w-0 flex-1"
                      >
                        <div className="font-display text-lg font-medium tracking-[-0.02em]">
                          {hotel.hotel}
                        </div>
                        <div className="mt-1 truncate text-xs text-muted-foreground">
                          {hotel.check_in}
                          {hotel.check_out ? ` → ${hotel.check_out}` : ""}
                          {hotel.address ? ` · ${hotel.address}` : ""}
                        </div>
                      </Link>
                      {orderControls}
                    </div>
                  </div>
                  </Fragment>
                );
              }
              const record = item.record;
              if (!record) return null;
              const isTrain = isTrainRecord(record);
              const isOther = isOtherRecord(record);
              const detailHref = isTrain
                ? `/trains/${record.id}`
                : isOther
                  ? `/transports/${record.id}`
                  : `/flights/${record.id}`;
              return (
                <Fragment key={item.id ?? `${item.item_type}-${item.item_id}`}>
                {sectionHeading}
                <div
                  key={record.id}
                  className="group relative animate-fade-in-up border-b border-border/75 transition-colors hover:bg-accent/20"
                  style={{ animationDelay: `${index * 40}ms` }}
                >
                  <span className="absolute left-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border border-border/80 bg-card text-warning shadow-sm">
                    {isTrain ? (
                      <TrainFront className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : isOther ? (
                      <Bus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <AirlineLogo code={record.airline_code} className="h-8 w-8 border-0" />
                    )}
                  </span>
                  <div className="flex items-center gap-4 py-4 pl-10 md:py-5 md:pl-12">
                    <Link href={detailHref} className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="min-w-0 truncate font-display text-lg font-medium tracking-[-0.02em]">
                          {record.origin ? <AirportName value={record.origin} /> : "—"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" strokeWidth={2.25} />
                        <span className="min-w-0 truncate font-display text-lg font-medium tracking-[-0.02em]">
                          {record.destination ? <AirportName value={record.destination} /> : "—"}
                        </span>
                        {record.service_number ? (
                          <span className="shrink-0 text-xs font-medium text-muted-foreground">
                            {record.service_number}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 truncate text-xs text-muted-foreground">
                        {formatZonedDateTime(record.departure_time, locale, record.departure_timezone)}
                        {" · "}
                        {isTrain || isOther ? (
                          record.carrier
                        ) : (
                          <AirlineName code={record.airline_code} fallback={record.carrier} />
                        )}
                        {record.seat ? ` · ${record.seat}` : ""}
                      </div>
                    </Link>
                    {orderControls}
                    <span className="hidden sm:inline-flex">
                      <FlightStatusBadge status={record.status} />
                    </span>
                  </div>
                </div>
                </Fragment>
              );
            })
          )}
        </div>

        <Card className="min-w-0 self-start lg:sticky lg:top-6">
          <CardContent className="p-5 md:p-6">
            <h2 className="eyebrow mb-5 text-muted-foreground">
              {t("trips.edit")}
            </h2>
            <TripForm
              initial={data}
              submitting={update.isPending}
              onSubmit={(input) => update.mutate(input)}
            />
          </CardContent>
        </Card>
      </div>

      <TripExtras trip={data} />
    </div>
  );
}
