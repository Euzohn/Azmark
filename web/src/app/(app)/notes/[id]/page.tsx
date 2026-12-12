"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Pencil, StickyNote, Trash2 } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Markdown } from "@/components/markdown";
import { NoteForm } from "@/components/note-form";
import { PageHeader } from "@/components/page-header";
import { TripLinkCard } from "@/components/trip-link-card";
import { Button } from "@/components/ui/button";
import { EntityDetailHero } from "@/components/entity-detail";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { notifySaved } from "@/lib/status-toast";
import type { NoteInput } from "@/lib/types";

function noteReturnHref(from: string | null): string {
  if (from && from.startsWith("/notes")) return from;
  return "/notes";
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

function NoteDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const backHref = noteReturnHref(searchParams.get("from"));
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["note", id],
    queryFn: () => api.getNote(id),
    enabled: Boolean(id),
  });

  const update = useMutation({
    mutationFn: (input: NoteInput) => api.updateNote(id, input),
    onSuccess: async (note) => {
      queryClient.setQueryData(["note", id], note);
      setDirty(false);
      setEditing(false);
      notifySaved();
      await Promise.all(
        ["notes", "note", "trips", "trip"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteNote(id),
    onSuccess: async () => {
      await Promise.all(
        ["notes", "note", "trips", "trip"].map((key) =>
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
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {editing ? <PageHeader title={t("notes.edit")} backHref={backHref} /> : null}
      {editing ? (
        <>
          {update.isError ? (
            <p role="alert" className="text-sm text-danger">
              {t("common.error")}
            </p>
          ) : null}
          <NoteForm
            initial={data}
            submitting={update.isPending}
            onDirtyChange={setDirty}
            onCancel={cancel}
            onSubmit={(input) => update.mutate(input)}
          />
        </>
      ) : (
        <>
          <EntityDetailHero
            backHref={backHref}
            eyebrow={t("notes.detail")}
            title={data.title}
            subtitle={t("notes.updatedAt", { date: formatDateTime(data.updated_at, locale) })}
            icon={<StickyNote className="h-4 w-4" strokeWidth={1.75} />}
            actions={detailActions}
            sideLabel={t("notes.updatedAt", {
              date: formatDateTime(data.updated_at, locale),
            })}
            sideValue={formatDateTime(data.updated_at, locale)}
          >
            <div className="mt-auto border-t border-border/70 pt-7">
              <div className="eyebrow text-muted-foreground">{t("notes.detail")}</div>
            </div>
          </EntityDetailHero>

          <article className="border-y border-border/80 py-8">
            {data.content ? (
              <Markdown
                content={data.content}
                className="break-words text-[15px] text-foreground [&_p]:leading-8"
              />
            ) : (
              <p className="text-[15px] leading-8 text-foreground">—</p>
            )}
          </article>

          {data.trip_id ? (
            <TripLinkCard tripId={data.trip_id} label={t("notes.trip")} />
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
        <p className="text-sm text-muted-foreground">{t("notes.deleteConfirm")}</p>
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
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}

export default function NoteDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <NoteDetail />
    </Suspense>
  );
}
