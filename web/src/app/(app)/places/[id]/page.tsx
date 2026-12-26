"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Backpack,
  CalendarDays,
  CalendarPlus,
  MapPin,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { PlaceForm } from "@/components/place-form";
import { TripCombobox } from "@/components/trip-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntityDetailHero } from "@/components/entity-detail";
import { DetailField, DetailSection } from "@/components/transport-detail";
import { useConfirm } from "@/components/ui/confirm";
import { DateTimeLocalInput } from "@/components/ui/date-input";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatZonedDateTime, fromZonedInput } from "@/lib/datetime";
import { notifySaved } from "@/lib/status-toast";
import { useI18n } from "@/lib/i18n";
import type { Place, PlaceInput } from "@/lib/types";
import { uuid } from "@/lib/uuid";

function PlaceDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const [tripId, setTripId] = useState("");
  const [visitStart, setVisitStart] = useState("");
  const [visitEnd, setVisitEnd] = useState("");
  const [tripMessage, setTripMessage] = useState<string | null>(null);
  const visitKey = useRef<string | null>(null);

  // A changed visit form is a new operation; only a retry of the same input
  // reuses the idempotency key.
  useEffect(() => {
    visitKey.current = null;
  }, [tripId, visitStart, visitEnd]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["place", id],
    queryFn: () => api.getPlace(id),
    enabled: Boolean(id),
  });

  const { data: existingVisits } = useQuery({
    queryKey: ["activities", { trip_id: tripId, place_id: id }],
    queryFn: () => api.listActivities({ trip_id: tripId, place_id: id, page_size: 1 }),
    enabled: Boolean(tripId),
  });

  const update = useMutation({
    mutationFn: (input: PlaceInput) => api.updatePlace(id, input),
    onSuccess: async (place) => {
      queryClient.setQueryData(["place", id], place);
      setDirty(false);
      setEditing(false);
      notifySaved();
      await Promise.all(
        ["places", "place", "trips", "trip", "dashboard", "map-routes"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deletePlace(id),
    onSuccess: async () => {
      await Promise.all(
        ["places", "place", "trips", "trip", "dashboard", "map-routes"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      router.replace("/places");
    },
  });

  const addToTrip = useMutation({
    mutationFn: () => {
      if (!visitKey.current) {
        visitKey.current = uuid();
      }
      return api.addTripItem(
        tripId,
        {
          item_type: "place",
          item_id: id,
          start_at: fromZonedInput(visitStart),
          end_at: fromZonedInput(visitEnd),
        },
        visitKey.current,
      );
    },
    onSuccess: async () => {
      visitKey.current = null;
      setTripMessage(t("places.addedToTrip"));
      setVisitStart("");
      setVisitEnd("");
      await Promise.all(
        ["trip", "trips", "dashboard", "activities", "map-routes"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onError: () => {
      setTripMessage(t("common.error"));
    },
  });

  const cancel = async () => {
    if (
      dirty &&
      !(await confirm({
        description: t("common.unsaved"),
        confirmLabel: t("common.leave"),
        destructive: true,
      }))
    )
      return;
    setDirty(false);
    setEditing(false);
    update.reset();
  };

  if (isLoading) return <DetailSkeleton />;
  if (isError) {
    return (
      <div role="alert" className="flex items-center gap-4">
        <p className="text-sm text-danger">{t("common.error")}</p>
        <Button variant="outline" onClick={() => void refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
  if (!data) return <p>{t("common.empty")}</p>;

  const openActivityForm = () => {
    const params = new URLSearchParams({ place_id: data.id, trip_id: tripId });
    if (visitStart) params.set("start_at", visitStart);
    if (visitEnd) params.set("end_at", visitEnd);
    router.push(`/activities/new?${params.toString()}`);
  };

  const detailActions = (
    <>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <Pencil className="h-4 w-4" />
        {t("common.edit")}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("common.actions")}
        onClick={() => setMoreOpen(true)}
      >
        <MoreHorizontal className="h-5 w-5" />
      </Button>
    </>
  );

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      {editing ? <PageHeader title={t("places.edit")} backHref="/places" /> : null}

      {editing ? (
        <>
          {update.isError ? (
            <p role="alert" className="text-sm text-danger">
              {t("common.error")}
            </p>
          ) : null}
          <PlaceForm
            initial={data}
            submitting={update.isPending}
            onDirtyChange={setDirty}
            onCancel={cancel}
            onSubmit={(input) => update.mutate(input)}
          />
        </>
      ) : (
        <>
          <PlaceSummary place={data} backHref="/places" actions={detailActions} />

          <PlaceActivityHistory placeId={data.id} selectedTripId={tripId} />

          <section className="border-t border-border/80 pt-6">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-[-0.035em] text-foreground">
                {t("places.scheduleToTrip")}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {t("places.scheduleToTripHint")}
              </p>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t("activities.trip")}</span>
                <TripCombobox
                  value={tripId}
                  onChange={(value) => {
                    setTripId(value);
                    setTripMessage(null);
                  }}
                  noneLabel={t("places.selectTrip")}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">{t("places.visitStart")}</span>
                  <DateTimeLocalInput
                    value={visitStart}
                    onChange={(e) => setVisitStart(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">{t("places.visitEnd")}</span>
                  <DateTimeLocalInput
                    value={visitEnd}
                    onChange={(e) => setVisitEnd(e.target.value)}
                  />
                </label>
              </div>
            </div>
            {existingVisits && existingVisits.total > 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">
                {t("places.existingVisits", { count: existingVisits.total })}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border/75 pt-5">
              <Button disabled={!tripId} onClick={openActivityForm}>
                <CalendarPlus className="h-4 w-4" />
                {t("places.createActivity")}
              </Button>
              <Button
                variant="outline"
                disabled={!tripId || addToTrip.isPending}
                onClick={() => {
                  setTripMessage(null);
                  addToTrip.mutate();
                }}
              >
                {addToTrip.isPending
                  ? t("common.loading")
                  : existingVisits && existingVisits.total > 0
                    ? t("places.addAnotherVisit")
                    : t("places.quickVisit")}
              </Button>
              {tripMessage ? (
                <span role="status" className="text-sm text-muted-foreground">
                  {tripMessage}
                </span>
              ) : null}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{t("places.quickVisitHint")}</p>
          </section>
        </>
      )}
      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={t("common.actions")}
        variant="responsive"
      >
        <Button
          variant="ghost"
          className="w-full justify-start text-danger"
          onClick={() => {
            setMoreOpen(false);
            setDeleteOpen(true);
          }}
        >
          <Trash2 className="h-4 w-4" />
          {t("common.delete")}
        </Button>
      </Dialog>
      <Dialog
        open={deleteOpen}
        onClose={() => {
          if (!remove.isPending) setDeleteOpen(false);
        }}
        title={t("common.confirmDelete")}
        variant="responsive"
      >
        <p className="text-sm text-muted-foreground">{t("places.deleteConfirm")}</p>
        {remove.isError ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t("common.error")}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="outline"
            disabled={remove.isPending}
            onClick={() => setDeleteOpen(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {t(remove.isPending ? "common.loading" : "common.delete")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function PlaceSummary({
  place,
  backHref,
  actions,
}: {
  place: Place;
  backHref: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();
  const location = [place.country, place.region, place.city, place.district]
    .filter(Boolean)
    .join(" · ");
  const coords =
    place.lat != null && place.lon != null ? `${place.lat}, ${place.lon}` : null;

  return (
    <div className="flex flex-col gap-7">
      <EntityDetailHero
        backHref={backHref}
        eyebrow={t("places.detail")}
        title={place.name}
        subtitle={place.localized_name || location || undefined}
        badge={<Badge variant="neutral">{t(`places.type.${place.type}`)}</Badge>}
        icon={<MapPin className="h-4 w-4" strokeWidth={1.75} />}
        sideLabel={t("places.type")}
        sideValue={t(`places.type.${place.type}`)}
        sideMeta={place.city || place.region || place.country}
        actions={actions}
      >
        <div className="mt-auto grid gap-5 border-t border-border/70 pt-7 sm:grid-cols-2">
          <div>
            <div className="eyebrow text-muted-foreground">{t("places.location")}</div>
            <div className="mt-2 text-sm font-medium text-foreground">{location || "—"}</div>
          </div>
          <div>
            <div className="eyebrow text-muted-foreground">{`${t("places.lat")} / ${t("places.lon")}`}</div>
            <div className="mt-2 text-sm font-medium tabular-nums text-foreground">
              {coords || "—"}
            </div>
          </div>
        </div>
      </EntityDetailHero>

      <div className="grid gap-8 md:grid-cols-2">
        <DetailSection title={t("places.location")}>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
            <DetailField label={t("places.country")} value={place.country} />
            <DetailField label={t("places.region")} value={place.region} />
            <DetailField label={t("places.city")} value={place.city} />
            <DetailField label={t("places.district")} value={place.district} />
            <DetailField label={t("places.lat")} value={place.lat?.toString() ?? null} />
            <DetailField label={t("places.lon")} value={place.lon?.toString() ?? null} />
          </dl>
        </DetailSection>
        <DetailSection title={t("places.timezone")}>
          <DetailField label={t("places.timezone")} value={place.timezone} />
        </DetailSection>
      </div>
    </div>
  );
}

/**
 * Cross-trip history for a place. Activities (including visit records created
 * by "add to trip") are the only links between a place and a trip, so listing
 * them here is what prevents accidentally adding the same place twice.
 */
function PlaceActivityHistory({
  placeId,
  selectedTripId,
}: {
  placeId: string;
  selectedTripId: string;
}) {
  const { t, locale } = useI18n();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["activities", { place_id: placeId, sort: "newest", page_size: 100 }],
    queryFn: () =>
      api.listActivities({ place_id: placeId, sort: "newest", page_size: 100 }),
  });

  const items = useMemo(() => data?.items ?? [], [data]);
  const tripIds = useMemo(
    () =>
      Array.from(
        new Set(
          items
            .map((activity) => activity.trip_id)
            .filter((id): id is string => typeof id === "string"),
        ),
      ),
    [items],
  );
  const tripQueries = useQueries({
    queries: tripIds.map((tripId) => ({
      queryKey: ["trip", tripId],
      queryFn: () => api.getTrip(tripId),
      staleTime: 60_000,
    })),
  });
  const tripNames = useMemo(() => {
    const names = new Map<string, string>();
    tripQueries.forEach((query, index) => {
      if (query.data) names.set(tripIds[index], query.data.name);
    });
    return names;
  }, [tripQueries, tripIds]);

  const formatVisit = (value: string | null, timezone: string | null) =>
    formatZonedDateTime(value, locale, timezone, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const formatRange = (
    startAt: string | null,
    endAt: string | null,
    timezone: string | null,
  ) => {
    const start = startAt ? formatVisit(startAt, timezone) : null;
    const end = endAt ? formatVisit(endAt, timezone) : null;
    if (start && end) return `${start} – ${end}`;
    return start ?? end ?? t("trips.unscheduled");
  };

  return (
    <section className="border-t border-border/80 pt-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-medium tracking-[-0.035em] text-foreground">
            {t("places.relatedActivities")}
          </h2>
          {data ? (
            <span className="text-xs text-muted-foreground">
              {t("places.relatedActivitiesCount", { count: data.total })}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{t("places.relatedActivitiesHint")}</p>
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : isError ? (
          <div className="flex items-center gap-3">
            <p className="text-sm text-danger">{t("common.error")}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("places.noRelatedActivities")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {items.map((activity) => {
              const inSelectedTrip =
                Boolean(selectedTripId) && activity.trip_id === selectedTripId;
              return (
                <li
                  key={activity.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
                >
                  <Link
                    href={`/activities/${activity.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-0.5 hover:text-primary"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{activity.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {formatRange(activity.start_at, activity.end_at, activity.timezone)}
                      </span>
                    </span>
                  </Link>
                  {activity.trip_id ? (
                    <Link
                      href={`/trips/${activity.trip_id}`}
                      className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      <Backpack className="h-3.5 w-3.5 shrink-0" />
                      <span className="max-w-44 truncate">
                        {tripNames.get(activity.trip_id) ?? t("nav.trips")}
                      </span>
                      {inSelectedTrip ? (
                        <Badge variant="neutral">{t("places.currentTrip")}</Badge>
                      ) : null}
                    </Link>
                  ) : (
                    <span className="text-xs text-muted-foreground">{t("places.noTrip")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-52 w-full rounded-xl" />
    </div>
  );
}

export default function PlaceDetailPage() {
  return <PlaceDetail />;
}
