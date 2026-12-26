"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, MapPin, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { ActivityForm } from "@/components/activity-form";
import { AttachmentPanel } from "@/components/attachment-panel";
import { LinkedExpenses } from "@/components/linked-expenses";
import { PageHeader } from "@/components/page-header";
import { TripLinkCard } from "@/components/trip-link-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntityDetailHero } from "@/components/entity-detail";
import { DetailField, DetailSection } from "@/components/transport-detail";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { notifySaved } from "@/lib/status-toast";
import { useI18n } from "@/lib/i18n";
import type { Activity, ActivityInput } from "@/lib/types";

function formatDateTime(value: string | null, locale: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ActivityDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["activity", id],
    queryFn: () => api.getActivity(id),
    enabled: Boolean(id),
  });

  const { data: place } = useQuery({
    queryKey: ["place", data?.place_id],
    queryFn: () => api.getPlace(data!.place_id!),
    enabled: Boolean(data?.place_id),
  });

  const update = useMutation({
    mutationFn: (input: ActivityInput) => api.updateActivity(id, input),
    onSuccess: async (activity) => {
      queryClient.setQueryData(["activity", id], activity);
      setDirty(false);
      setEditing(false);
      notifySaved();
      await Promise.all(
        ["activities", "activity", "trips", "trip", "dashboard", "map-routes"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteActivity(id),
    onSuccess: async () => {
      await Promise.all(
        ["activities", "activity", "trips", "trip", "dashboard", "map-routes"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      router.replace("/activities");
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
      {editing ? <PageHeader title={t("activities.edit")} backHref="/activities" /> : null}

      {editing ? (
        <>
          {update.isError ? (
            <p role="alert" className="text-sm text-danger">
              {t("common.error")}
            </p>
          ) : null}
          <ActivityForm
            initial={data}
            submitting={update.isPending}
            onDirtyChange={setDirty}
            onCancel={cancel}
            onSubmit={(input) => update.mutate(input)}
          />
        </>
      ) : (
        <>
          <ActivitySummary
            activity={data}
            locale={locale}
            backHref="/activities"
            actions={detailActions}
          />
          {place ? (
            <Link
              href={`/places/${place.id}`}
              className="flex items-center gap-3 border-t border-border/80 py-5 transition-colors hover:text-primary"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="eyebrow text-muted-foreground">{t("activities.place")}</div>
                <div className="mt-1 truncate font-display text-xl font-medium tracking-[-0.02em]">
                  {place.name}
                </div>
              </div>
            </Link>
          ) : null}
          {data.trip_id ? (
            <TripLinkCard tripId={data.trip_id} label={t("activities.trip")} />
          ) : null}
          <AttachmentPanel resourceType="activity" resourceId={id} />
          <LinkedExpenses sourceType="activity" sourceId={data.id} />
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
        <p className="text-sm text-muted-foreground">{t("activities.deleteConfirm")}</p>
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

function ActivitySummary({
  activity,
  locale,
  backHref,
  actions,
}: {
  activity: Activity;
  locale: string;
  backHref: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-7">
      <EntityDetailHero
        backHref={backHref}
        eyebrow={t("activities.detail")}
        title={activity.name}
        subtitle={formatDateTime(activity.start_at, locale)}
        badge={<Badge variant="neutral">{t(`activities.type.${activity.type}`)}</Badge>}
        icon={<CalendarDays className="h-4 w-4" strokeWidth={1.75} />}
        sideLabel={t("activities.startAt")}
        sideValue={formatDateTime(activity.start_at, locale)}
        sideMeta={activity.end_at ? formatDateTime(activity.end_at, locale) : null}
        actions={actions}
      >
        <div className="mt-auto grid gap-5 border-t border-border/70 pt-7 sm:grid-cols-2">
          <div>
            <div className="eyebrow text-muted-foreground">{t("activities.startAt")}</div>
            <div className="mt-2 text-sm font-medium text-foreground">
              {formatDateTime(activity.start_at, locale) || "—"}
            </div>
          </div>
          <div>
            <div className="eyebrow text-muted-foreground">{t("activities.endAt")}</div>
            <div className="mt-2 text-sm font-medium text-foreground">
              {formatDateTime(activity.end_at, locale) || "—"}
            </div>
          </div>
        </div>
      </EntityDetailHero>

      <div className="grid gap-8 md:grid-cols-2">
        <DetailSection title={t("activities.type")}>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
            <DetailField
              label={t("activities.type")}
              value={t(`activities.type.${activity.type}`)}
            />
            <DetailField
              label={t("activities.price")}
              value={
                activity.price ? `${activity.price} ${activity.currency ?? ""}`.trim() : null
              }
            />
            <DetailField
              label={t("activities.startAt")}
              value={formatDateTime(activity.start_at, locale)}
            />
            <DetailField
              label={t("activities.endAt")}
              value={formatDateTime(activity.end_at, locale)}
            />
          </dl>
        </DetailSection>

        <DetailSection title={t("activities.notes")}>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
            {activity.notes || "—"}
          </p>
        </DetailSection>
      </div>
    </div>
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

export default function ActivityDetailPage() {
  return <ActivityDetail />;
}
