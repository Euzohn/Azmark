"use client";

import { Database, Palette, Plug, ScrollText, Shield, UserRound, UserCog } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";

import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-store";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";

import { AdminPanel } from "@/components/admin-panel";
import { AuditPanel } from "@/components/audit-panel";
import { DataPanel } from "@/components/data-panel";
import { SettingsPanel } from "@/components/settings-panel";

type AccountTab =
  | "profile"
  | "appearance"
  | "integrations"
  | "security"
  | "data"
  | "audit"
  | "admin";

function parseTab(value: string | null, allowAdmin: boolean): AccountTab {
  if (value === "data" || value === "audit") return value;
  if (value === "appearance" || value === "integrations" || value === "security") return value;
  if (value === "admin" && allowAdmin) return "admin";
  return "profile";
}

function AccountContent() {
  const { t } = useI18n();
  usePageTitle(t("nav.account"));
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isAdmin = user?.role === "ADMIN";
  const tab = parseTab(searchParams.get("tab"), isAdmin);

  const options = useMemo(
    () => [
      { value: "profile" as const, label: t("account.tabs.profile"), icon: UserRound },
      { value: "appearance" as const, label: t("account.tabs.appearance"), icon: Palette },
      { value: "integrations" as const, label: t("account.tabs.integrations"), icon: Plug },
      { value: "security" as const, label: t("account.tabs.security"), icon: Shield },
      { value: "data" as const, label: t("account.tabs.data"), icon: Database },
      { value: "audit" as const, label: t("account.tabs.audit"), icon: ScrollText },
      ...(isAdmin
        ? [{ value: "admin" as const, label: t("account.tabs.admin"), icon: UserCog }]
        : []),
    ],
    [t, isAdmin],
  );

  const identity = user?.display_name ?? user?.username ?? "";
  const initials = identity.slice(0, 2).toUpperCase() || "AZ";
  const roleLabel = t(user?.role === "ADMIN" ? "admin.role.admin" : "admin.role.user");

  const navigate = (value: AccountTab) => {
    router.replace(`/account?tab=${value}`);
  };

  const nav = (orientation: "vertical" | "horizontal") => (
    <nav
      aria-label={t("account.title")}
      className={cn(
        orientation === "vertical"
          ? "flex flex-col gap-0.5"
          : "flex min-w-max gap-1.5 px-1 pb-1",
      )}
    >
      {options.map((item) => {
        const Icon = item.icon;
        const active = tab === item.value;
        return (
          <button
            key={item.value}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => navigate(item.value)}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl text-sm font-medium transition-[color,background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
              orientation === "vertical" ? "px-3 py-2.5" : "shrink-0 px-3.5 py-2",
              active
                ? "bg-primary-soft text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.1 : 1.7} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("account.title")} subtitle={t("account.subtitle")} />

      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
        <aside className="min-w-0 lg:sticky lg:top-6">
          <section className="dashboard-hero relative overflow-hidden rounded-[1.75rem] p-5 text-hero-foreground">
            <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-45" />
            <div className="relative">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-hero-foreground font-display text-base font-semibold text-hero">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-2xl font-medium tracking-[-0.035em]">
                    {identity}
                  </div>
                  <div className="mt-1 truncate text-xs text-hero-muted">@{user?.username}</div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-hero-border bg-white/[0.06] px-3 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-hero-muted">
                  {roleLabel}
                </span>
                <span className="rounded-full border border-hero-border px-3 py-1 text-[10px] font-medium text-hero-muted">
                  {user?.locale}
                </span>
              </div>

              <dl className="mt-5 grid gap-3 border-t border-hero-border pt-5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-hero-muted">{t("settings.timezone")}</dt>
                  <dd className="max-w-[10rem] truncate text-right font-medium text-hero-foreground">
                    {user?.timezone || "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-hero-muted">{t("settings.currency")}</dt>
                  <dd className="font-medium text-hero-foreground">{user?.currency || "—"}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-hero-muted">{t("settings.email")}</dt>
                  <dd className="max-w-[10rem] truncate text-right font-medium text-hero-foreground">
                    {user?.email || "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <div className="mt-3 hidden rounded-2xl border border-border/80 bg-card p-2 lg:block">
            {nav("vertical")}
          </div>
        </aside>

        <section className="min-w-0">
          <div className="-mx-1 mb-4 overflow-x-auto lg:hidden">{nav("horizontal")}</div>
          <div className="animate-fade-in">
            {tab === "profile" ? <SettingsPanel embedded section="profile" /> : null}
            {tab === "appearance" ? <SettingsPanel embedded section="appearance" /> : null}
            {tab === "integrations" ? <SettingsPanel embedded section="integrations" /> : null}
            {tab === "security" ? <SettingsPanel embedded section="security" /> : null}
            {tab === "data" ? <DataPanel embedded /> : null}
            {tab === "audit" ? <AuditPanel embedded /> : null}
            {tab === "admin" && isAdmin ? <AdminPanel embedded /> : null}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-16 w-56" />
          <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <Skeleton className="h-[25rem] w-full rounded-[1.75rem]" />
            <Skeleton className="h-[35rem] w-full rounded-2xl" />
          </div>
        </div>
      }
    >
      <AccountContent />
    </Suspense>
  );
}
