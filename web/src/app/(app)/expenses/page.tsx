"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Receipt, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Fab } from "@/components/ui/fab";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { saveScroll, takeScroll } from "@/lib/scroll-memory";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";
import type { ExpenseCategory, ExpenseFilters } from "@/lib/types";

const PAGE_SIZE = 20;
type ExpenseSort = NonNullable<ExpenseFilters["sort"]>;

const CATEGORIES: ExpenseCategory[] = [
  "transport",
  "accommodation",
  "food",
  "shopping",
  "entertainment",
  "other",
];

function parseExpensePage(value: string | null): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function parseExpenseSort(value: string | null): ExpenseSort {
  return value === "oldest" || value === "amount" || value === "created" ? value : "newest";
}

function formatDate(value: string | null, locale: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function ExpensesContent() {
  const { t, locale } = useI18n();
  usePageTitle(t("nav.expenses"));
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [category, setCategory] = useState<ExpenseCategory | "">(
    () => (searchParams.get("category") as ExpenseCategory | null) ?? "",
  );
  const [sort, setSort] = useState<ExpenseSort>(() =>
    parseExpenseSort(searchParams.get("sort")),
  );
  const [page, setPage] = useState(() => parseExpensePage(searchParams.get("page")));
  const tripId = searchParams.get("trip_id") ?? "";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["expenses", { search, category, sort, tripId, page }],
    queryFn: () =>
      api.listExpenses({
        search: search || undefined,
        category: category || undefined,
        trip_id: tripId || undefined,
        sort,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  // Keep the filters in the URL so they survive a trip to the detail page.
  useEffect(() => {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (category) query.set("category", category);
    if (tripId) query.set("trip_id", tripId);
    if (sort !== "newest") query.set("sort", sort);
    if (page > 1) query.set("page", String(page));
    const suffix = query.toString() ? `?${query.toString()}` : "";
    window.history.replaceState(null, "", `/expenses${suffix}`);
  }, [search, category, tripId, sort, page]);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  // A deletion on the last page can leave the requested page out of range.
  useEffect(() => {
    // The response is the external source of truth for how many pages remain.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (data && page > pages) setPage(pages);
  }, [data, page, pages]);

  const changeFilter = <T,>(setter: (value: T) => void, value: T) => {
    setter(value);
    setPage(1);
  };

  const changePage = (next: number) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const returnParams = new URLSearchParams();
  if (search) returnParams.set("search", search);
  if (category) returnParams.set("category", category);
  if (tripId) returnParams.set("trip_id", tripId);
  if (sort !== "newest") returnParams.set("sort", sort);
  if (page > 1) returnParams.set("page", String(page));
  const returnHref = `/expenses${returnParams.toString() ? `?${returnParams.toString()}` : ""}`;

  const scrollRestored = useRef(false);
  useEffect(() => {
    if (scrollRestored.current || !data) return;
    scrollRestored.current = true;
    const y = takeScroll(window.location.pathname + window.location.search);
    if (y === null) return;
    window.scrollTo(0, y);
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [data]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t("expenses.title")}
        subtitle={
          data ? t("records.total", { count: data.total }) : t("expenses.subtitle")
        }
        actions={
          <Link href="/expenses/new">
            <Button className="hidden md:inline-flex">
              <Plus className="h-4 w-4" />
              {t("expenses.add")}
            </Button>
          </Link>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-10"
            placeholder={t("expenses.searchPlaceholder")}
            aria-label={t("common.search")}
            value={search}
            onChange={(e) => changeFilter(setSearch, e.target.value)}
          />
        </div>
        <Select
          aria-label={t("expenses.category")}
          value={category}
          onChange={(e) => changeFilter(setCategory, e.target.value as ExpenseCategory | "")}
          className="sm:w-44"
        >
          <option value="">{t("expenses.filterAll")}</option>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`expenses.category.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          aria-label={t("expenses.sort.newest")}
          value={sort}
          onChange={(e) => changeFilter(setSort, e.target.value as ExpenseSort)}
          className="sm:w-44"
        >
          <option value="newest">{t("expenses.sort.newest")}</option>
          <option value="oldest">{t("expenses.sort.oldest")}</option>
          <option value="amount">{t("expenses.sort.amount")}</option>
          <option value="created">{t("expenses.sort.created")}</option>
        </Select>
      </div>

      {isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-danger/30 bg-card p-5"
        >
          <p className="text-sm text-danger">{t("common.error")}</p>
          <Button variant="outline" onClick={() => void refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : isLoading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={t("expenses.empty")}
          hint={t("expenses.emptyHint")}
          action={
            <Link href="/expenses/new">
              <Button variant="outline">
                <Plus className="h-4 w-4" />
                {t("expenses.add")}
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {data.items.map((expense) => (
            <Link
              key={expense.id}
              href={`/expenses/${expense.id}?from=${encodeURIComponent(returnHref)}`}
              onClick={() => saveScroll(returnHref)}
              className="group grid items-center gap-3 border-b border-border bg-card px-4 py-4 last:border-b-0 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_8rem] lg:gap-5 lg:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Receipt className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">
                    {expense.description || t(`expenses.category.${expense.category}`)}
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground lg:hidden">
                    {formatDate(expense.occurred_at, locale)}
                  </div>
                </div>
              </div>
              <div className="pl-[3.25rem] lg:pl-0">
                <Badge variant="neutral">{t(`expenses.category.${expense.category}`)}</Badge>
              </div>
              <div className="hidden text-xs text-muted-foreground lg:block">
                {formatDate(expense.occurred_at, locale)}
              </div>
              <div className="text-right text-sm font-semibold tabular-nums lg:text-right">
                {expense.amount} {expense.currency}
              </div>
            </Link>
          ))}

          {pages > 1 ? (
            <nav
              aria-label={t("expenses.pagination")}
              className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-border pt-4"
            >
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => changePage(Math.max(1, page - 1))}
                className="min-h-11 w-full"
              >
                {t("common.previous")}
              </Button>
              <span
                aria-live="polite"
                className="whitespace-nowrap px-1 text-center text-xs text-muted-foreground sm:text-sm"
              >
                {t("common.pageOf", { page, pages })}
              </span>
              <Button
                variant="outline"
                disabled={page >= pages}
                onClick={() => changePage(Math.min(pages, page + 1))}
                className="min-h-11 w-full"
              >
                {t("common.next")}
              </Button>
            </nav>
          ) : null}
        </div>
      )}

      <Fab label={t("expenses.add")} href="/expenses/new">
        <Plus className="h-6 w-6" />
      </Fab>
    </div>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      }
    >
      <ExpensesContent />
    </Suspense>
  );
}
