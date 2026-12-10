"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { PhotoForm } from "@/components/photo-form";
import { PhotoImage } from "@/components/photo-image";
import { TripLinkCard } from "@/components/trip-link-card";
import { Button } from "@/components/ui/button";
import { DetailField, DetailSection } from "@/components/transport-detail";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api, photoImageUrl } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { notifySaved } from "@/lib/status-toast";
import type { PhotoInput } from "@/lib/types";

function photoReturnHref(from: string | null): string {
  // Photos are opened from the album or from a trip's photo section.
  if (from && (from.startsWith("/photos") || from.startsWith("/trips"))) return from;
  return "/photos";
}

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

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatCoordinates(latitude: number | null, longitude: number | null): string | null {
  if (latitude === null || longitude === null) return null;
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

function PhotoDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const backHref = photoReturnHref(searchParams.get("from"));
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["photo", id],
    queryFn: () => api.getPhoto(id),
    enabled: Boolean(id),
  });

  const update = useMutation({
    mutationFn: (input: PhotoInput) => api.updatePhoto(id, input),
    onSuccess: async (photo) => {
      queryClient.setQueryData(["photo", id], photo);
      setDirty(false);
      setEditing(false);
      notifySaved();
      await Promise.all(
        ["photos", "photo", "trips", "trip"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deletePhoto(id),
    onSuccess: async () => {
      await Promise.all(
        ["photos", "photo", "trips", "trip", "storage-usage"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      router.replace(backHref);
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

  const coordinates = formatCoordinates(data.latitude, data.longitude);

  const detailActions = (
    <>
      <a
        href={photoImageUrl(data.id, "full")}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-10 items-center gap-2 rounded-full border border-border/90 bg-card/75 px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted/75"
      >
        <ExternalLink className="h-4 w-4" />
        {t("photos.openOriginal")}
      </a>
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
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      {editing ? <PageHeader title={t("photos.edit")} backHref={backHref} /> : null}
      {editing ? (
        <>
          {update.isError ? (
            <p role="alert" className="text-sm text-danger">
              {t("common.error")}
            </p>
          ) : null}
          <PhotoForm
            initial={data}
            submitting={update.isPending}
            onDirtyChange={setDirty}
            onCancel={cancel}
            onSubmit={(input) => update.mutate(input)}
          />
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              {t("common.back")}
            </Link>
            <div className="flex items-center gap-2">{detailActions}</div>
          </div>

          <section className="animate-fade-in-up overflow-hidden rounded-[2rem] border border-border/80 bg-foreground text-background">
            <div className="flex min-h-[10rem] items-center justify-center bg-black/20 p-2 sm:p-4">
              <PhotoImage
                id={data.id}
                alt={data.filename}
                variant="full"
                eager
                className="mx-auto block h-auto max-h-[calc(100dvh-13rem)] w-auto max-w-full object-contain"
              />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-5 border-t border-background/12 px-5 py-4 md:px-7">
              <div className="min-w-0">
                <div className="eyebrow text-background/55">{t("photos.capturedAt")}</div>
                <div className="mt-1 font-display text-2xl font-medium tracking-[-0.035em]">
                  {data.captured_at
                    ? formatDateTime(data.captured_at, locale)
                    : t("photos.noDate")}
                </div>
                <div className="mt-2 truncate text-xs text-background/50">{data.filename}</div>
              </div>
              <div className="text-right text-xs text-background/55">
                <div>{coordinates ?? t("photos.noLocation")}</div>
                <div className="mt-1">{t("photos.fileInfo", { type: data.mime_type, size: formatSize(data.size) })}</div>
              </div>
            </div>
          </section>

          <div className="grid gap-8 md:grid-cols-2">
            <DetailSection title={t("photos.location")}>
              <dl className="grid gap-5">
                <DetailField
                  label={t("photos.capturedAt")}
                  value={
                    data.captured_at
                      ? formatDateTime(data.captured_at, locale)
                      : t("photos.noDate")
                  }
                />
                <DetailField
                  label={t("photos.location")}
                  value={coordinates ?? t("photos.noLocation")}
                />
                <DetailField
                  label={t("photos.uploadedAt")}
                  value={formatDateTime(data.created_at, locale)}
                />
              </dl>
            </DetailSection>
            <DetailSection title={t("photos.filename")}>
              <dl className="grid gap-5">
                <DetailField label={t("photos.filename")} value={data.filename} />
                <DetailField
                  label={t("photos.fileDetails")}
                  value={`${data.mime_type} · ${formatSize(data.size)}`}
                />
              </dl>
            </DetailSection>
          </div>

          {data.trip_id ? (
            <TripLinkCard tripId={data.trip_id} label={t("photos.trip")} />
          ) : null}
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
        <p className="text-sm text-muted-foreground">{t("photos.deleteConfirm")}</p>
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

function DetailSkeleton() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-96 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}

export default function PhotoDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PhotoDetail />
    </Suspense>
  );
}
