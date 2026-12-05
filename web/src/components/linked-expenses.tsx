"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Pagination, usePageClamp } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { LIST_PAGE_SIZE } from "@/lib/pagination";
import type { ExpenseSourceType } from "@/lib/types";

interface LinkedExpensesProps {
  sourceType: ExpenseSourceType;
  sourceId: string;
}

/**
 * Spend attached to one transport record, hotel or activity (docs §6.5).
 *
 * A record can have many expenses (ticket, baggage, deposit, balance…) and the
 * list is the only place those are surfaced, so the empty state still offers
 * the explicit "record an expense" action instead of hiding the section.
 */
export function LinkedExpenses({ sourceType, sourceId }: LinkedExpensesProps) {
  const { t, locale } = useI18n();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkedPage, setLinkedPage] = useState(1);
  const [candidatePage, setCandidatePage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["expenses", { source_type: sourceType, source_id: sourceId, linkedPage }],
    queryFn: () =>
      api.listExpenses({
        source_type: sourceType,
        source_id: sourceId,
        sort: "newest",
        page: linkedPage,
        page_size: LIST_PAGE_SIZE,
      }),
  });
  usePageClamp(linkedPage, data?.total, LIST_PAGE_SIZE, setLinkedPage);

  const unlinked = useQuery({
    queryKey: ["expenses", { unlinked: true, candidatePage }],
    queryFn: () =>
      api.listExpenses({
        sort: "newest",
        unlinked: true,
        page: candidatePage,
        page_size: LIST_PAGE_SIZE,
      }),
    enabled: linkOpen,
  });
  usePageClamp(candidatePage, unlinked.data?.total, LIST_PAGE_SIZE, setCandidatePage);

  const link = useMutation({
    mutationFn: (expenseId: string) =>
      api.updateExpense(expenseId, { source_type: sourceType, source_id: sourceId }),
    onSuccess: async () => {
      setLinkOpen(false);
      setLinkedPage(1);
      setCandidatePage(1);
      await Promise.all(
        ["expenses", "expense", "trips", "trip", "dashboard"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  const candidates = unlinked.data?.items ?? [];

  const params = new URLSearchParams({
    source_type: sourceType,
    source_id: sourceId,
    return_to: pathname,
  });
  const addHref = `/expenses/new?${params.toString()}`;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Receipt className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold tracking-tight">
              {t("expenses.linkedTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isLoading
                ? t("common.loading")
                : data && data.total > 0
                  ? t("expenses.linkedCount", { count: data.total })
                  : t("expenses.linkedEmpty")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCandidatePage(1);
              setLinkOpen(true);
            }}
          >
            <Link2 className="h-4 w-4" />
            {t("expenses.linkExisting")}
          </Button>
          <Link href={addHref}>
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4" />
              {t("expenses.addForSource")}
            </Button>
          </Link>
        </div>
      </div>
      {isLoading ? (
        <div className="flex flex-col gap-2 p-5">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      ) : data && data.items.length > 0 ? (
        <div>
          <ul className="divide-y divide-border">
            {data.items.map((expense) => (
              <li key={expense.id}>
                <Link
                  href={`/expenses/${expense.id}?from=${encodeURIComponent(pathname)}`}
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {expense.description || t(`expenses.category.${expense.category}`)}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {t(`expenses.category.${expense.category}`)}
                      {expense.occurred_at
                        ? ` · ${new Date(expense.occurred_at).toLocaleDateString(locale, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}`
                        : ""}
                    </div>
                  </div>
                  <div className="shrink-0 text-sm font-semibold tabular-nums">
                    {expense.amount} {expense.currency}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="px-5 pb-4">
            <Pagination
              page={linkedPage}
              total={data.total}
              pageSize={LIST_PAGE_SIZE}
              onPage={setLinkedPage}
              label={t("common.pagination")}
            />
          </div>
        </div>
      ) : null}
      <Dialog
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title={t("expenses.linkExistingTitle")}
        variant="responsive"
      >
        <p className="text-sm text-muted-foreground">{t("expenses.linkExistingHint")}</p>
        {link.isError ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t("expenses.linkExistingError")}
          </p>
        ) : null}
        {unlinked.isLoading ? (
          <div className="mt-4 flex flex-col gap-2">
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        ) : candidates.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("expenses.linkExistingEmpty")}</p>
        ) : (
          <div className="mt-4 rounded-xl border border-border">
            <ul className="divide-y divide-border overflow-hidden">
              {candidates.map((expense) => (
                <li key={expense.id}>
                  <button
                    type="button"
                    disabled={link.isPending}
                    onClick={() => link.mutate(expense.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 disabled:opacity-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {expense.description || t(`expenses.category.${expense.category}`)}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {t(`expenses.category.${expense.category}`)}
                        {expense.occurred_at
                          ? ` · ${new Date(expense.occurred_at).toLocaleDateString(locale, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}`
                          : ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-sm font-semibold tabular-nums">
                      {expense.amount} {expense.currency}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {unlinked.data ? (
              <div className="px-4 pb-4">
                <Pagination
                  page={candidatePage}
                  total={unlinked.data.total}
                  pageSize={LIST_PAGE_SIZE}
                  onPage={setCandidatePage}
                  label={t("common.pagination")}
                />
              </div>
            ) : null}
          </div>
        )}
      </Dialog>
    </section>
  );
}
