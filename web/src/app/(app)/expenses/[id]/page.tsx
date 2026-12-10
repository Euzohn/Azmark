"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bus,
  CalendarDays,
  Hotel,
  Link2,
  MoreHorizontal,
  Pencil,
  Plane,
  Receipt,
  Trash2,
  TrainFront,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ExpenseForm } from "@/components/expense-form";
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
import { useI18n, type TranslationKey } from "@/lib/i18n";
import type { Expense, ExpenseInput, ExpenseSourceType } from "@/lib/types";

function sourceHref(type: ExpenseSourceType, id: string): string | null {
  if (type === "hotel") return `/hotels/${id}`;
  if (type === "activity") return `/activities/${id}`;
  return null;
}

function expenseReturnHref(from: string | null): string {
  if (from && from.startsWith("/expenses")) return from;
  return "/expenses";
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

function ExpenseDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const backHref = expenseReturnHref(searchParams.get("from"));
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["expense", id],
    queryFn: () => api.getExpense(id),
    enabled: Boolean(id),
  });

  const update = useMutation({
    mutationFn: (input: ExpenseInput) => api.updateExpense(id, input),
    onSuccess: async (expense) => {
      queryClient.setQueryData(["expense", id], expense);
      setDirty(false);
      setEditing(false);
      notifySaved();
      await Promise.all(
        ["expenses", "expense", "trips", "trip", "dashboard"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteExpense(id),
    onSuccess: async () => {
      await Promise.all(
        ["expenses", "expense", "trips", "trip", "dashboard"].map((key) =>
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
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      {editing ? <PageHeader title={t("expenses.edit")} backHref={backHref} /> : null}
      {editing ? (
        <>
          {update.isError ? (
            <p role="alert" className="text-sm text-danger">
              {t("common.error")}
            </p>
          ) : null}
          <ExpenseForm
            initial={data}
            submitting={update.isPending}
            onDirtyChange={setDirty}
            onCancel={cancel}
            onSubmit={(input) => update.mutate(input)}
          />
        </>
      ) : (
        <>
          <ExpenseSummary expense={data} locale={locale} backHref={backHref} actions={detailActions} />
          {data.trip_id ? (
            <TripLinkCard tripId={data.trip_id} label={t("expenses.trip")} />
          ) : null}
          {data.source_type && data.source_id ? (
            <ExpenseSourceCard sourceType={data.source_type} sourceId={data.source_id} />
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
        <p className="text-sm text-muted-foreground">{t("expenses.deleteConfirm")}</p>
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

const SOURCE_LABELS: Record<ExpenseSourceType, TranslationKey> = {
  transport: "expenses.sourceType.transport",
  hotel: "expenses.sourceType.hotel",
  activity: "expenses.sourceType.activity",
};

/** A linked transport record resolves to one of three detail routes by its
 *  `type`; fall back to the generic transport icon/label if it is unknown. */
const TRANSPORT_TYPE: Record<string, { href: string; icon: typeof Plane; key: TranslationKey }> = {
  flight: { href: "/flights", icon: Plane, key: "records.type.flight" },
  train: { href: "/trains", icon: TrainFront, key: "records.type.train" },
  other: { href: "/transports", icon: Bus, key: "records.type.other" },
};

const SOURCE_ICONS: Record<ExpenseSourceType, typeof Plane> = {
  transport: Link2,
  hotel: Hotel,
  activity: CalendarDays,
};

function ExpenseSourceCard({
  sourceType,
  sourceId,
}: {
  sourceType: ExpenseSourceType;
  sourceId: string;
}) {
  const { t } = useI18n();
  // Transport records live behind three detail routes (/flights, /trains,
  // /transports), so the card fetches the record to resolve its type and only
  // links once it knows where to go.
  const { data: transportRecord } = useQuery({
    queryKey: ["record", sourceId],
    queryFn: () => api.getRecord(sourceId),
    enabled: sourceType === "transport",
  });

  const directHref = sourceHref(sourceType, sourceId);
  const resolved =
    sourceType === "transport" && transportRecord
      ? TRANSPORT_TYPE[transportRecord.type] ?? null
      : null;
  const href = directHref ?? (resolved ? `${resolved.href}/${sourceId}` : null);

  const Icon =
    sourceType === "transport"
      ? (resolved?.icon ?? Link2)
      : (SOURCE_ICONS[sourceType] ?? Link2);
  const label =
    sourceType === "transport" && resolved
      ? t(resolved.key)
      : t(SOURCE_LABELS[sourceType]);

  const content = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{t("expenses.source")}</div>
        <div className="truncate text-sm font-medium">{label}</div>
      </div>
      {href ? (
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      ) : null}
    </>
  );
  const className =
    "group flex items-center gap-3 border-t border-border/80 py-5 transition-colors";
  return href ? (
    <Link href={href} className={`${className} hover:border-primary/40`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

function ExpenseSummary({
  expense,
  locale,
  backHref,
  actions,
}: {
  expense: Expense;
  locale: string;
  backHref: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();
  const title = expense.description || t(`expenses.category.${expense.category}`);

  return (
    <div className="flex flex-col gap-7">
      <EntityDetailHero
        backHref={backHref}
        eyebrow={t("expenses.detail")}
        title={title}
        subtitle={formatDateTime(expense.occurred_at, locale)}
        badge={<Badge variant="neutral">{t(`expenses.category.${expense.category}`)}</Badge>}
        icon={<Receipt className="h-4 w-4" strokeWidth={1.75} />}
        actions={actions}
        sideLabel={t("expenses.amount")}
        sideValue={`${expense.amount} ${expense.currency}`}
        sideMeta={formatDateTime(expense.occurred_at, locale)}
      />

      <div className="grid gap-8 md:grid-cols-2">
        <DetailSection title={t("expenses.detail")}>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
            <DetailField
              label={t("expenses.category")}
              value={t(`expenses.category.${expense.category}`)}
            />
            <DetailField
              label={t("expenses.occurredAt")}
              value={formatDateTime(expense.occurred_at, locale)}
            />
            <DetailField
              label={t("expenses.amount")}
              value={`${expense.amount} ${expense.currency}`}
            />
            <DetailField label={t("expenses.description")} value={expense.description} />
          </dl>
        </DetailSection>

        <DetailSection title={t("expenses.conversionTitle")}>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
            <DetailField
              label={t("expenses.convertedAmount")}
              value={
                expense.converted_amount != null
                  ? `${expense.converted_amount} ${expense.converted_currency ?? ""}`.trim()
                  : null
              }
            />
            <DetailField label={t("expenses.exchangeRate")} value={expense.exchange_rate} />
            <DetailField
              label={t("expenses.exchangeRateDate")}
              value={expense.exchange_rate_date}
            />
          </dl>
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

export default function ExpenseDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ExpenseDetail />
    </Suspense>
  );
}
