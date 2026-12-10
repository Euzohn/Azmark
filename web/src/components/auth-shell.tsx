"use client";

import { ArrowRight } from "lucide-react";

import { AzmarkMark } from "@/components/azmark-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { useI18n } from "@/lib/i18n";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const { t } = useI18n();

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,1.12fr)_minmax(30rem,0.88fr)]">
      <section className="dashboard-hero relative hidden min-h-dvh overflow-hidden p-10 text-hero-foreground lg:flex lg:flex-col lg:p-14 xl:p-16">
        <div aria-hidden className="dashboard-atlas-grid absolute inset-0 opacity-55" />
        <div
          aria-hidden
          className="absolute -bottom-32 -right-28 h-[28rem] w-[28rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden
          className="absolute -bottom-20 -right-16 h-[20rem] w-[20rem] rounded-full border border-dashed border-white/15"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[1rem] bg-hero-foreground text-hero">
            <AzmarkMark className="h-5 w-auto" />
          </div>
          <div>
            <div className="font-display text-xl font-medium tracking-[-0.035em]">{t("app.name")}</div>
            <div className="mt-0.5 text-[11px] tracking-wide text-hero-muted">{t("app.tagline")}</div>
          </div>
        </div>

        <div className="relative mt-auto max-w-3xl pb-16 pt-24">
          <div className="eyebrow flex items-center gap-3 text-hero-muted">
            <span className="h-px w-8 bg-hero-border" />
            {t("auth.archiveEyebrow")}
          </div>
          <h2 className="mt-6 max-w-2xl font-display text-[clamp(3.2rem,5.8vw,6.2rem)] font-medium leading-[0.98] tracking-[-0.06em]">
            {t("auth.welcome")}
          </h2>
          <p className="mt-6 max-w-xl text-sm leading-7 text-hero-muted md:text-base">
            {t("auth.welcomeHint")}
          </p>
        </div>

        <div className="relative mt-auto">
          <div className="flex items-center gap-4" aria-hidden>
            <span className="font-display text-2xl font-medium tracking-[-0.04em]">AZM</span>
            <span className="relative flex h-8 flex-1 items-center">
              <span className="absolute inset-x-0 top-1/2 h-px bg-white/20" />
              <span className="absolute left-0 h-1.5 w-1.5 rounded-full bg-hero-foreground/75" />
              <ArrowRight className="relative mx-auto h-5 w-5 text-hero-foreground/65" strokeWidth={1.5} />
              <span className="absolute right-0 h-1.5 w-1.5 rounded-full border border-hero-foreground/60" />
            </span>
            <span className="font-display text-2xl font-medium tracking-[-0.04em]">∞</span>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-hero-border pt-5 text-[10px] font-medium uppercase tracking-[0.18em] text-hero-muted">
            <span>{t("auth.selfHosted")}</span>
            <span>{t("app.github")}</span>
          </div>
        </div>
      </section>

      <main className="relative flex min-h-dvh flex-col px-5 pb-10 pt-5 sm:px-8 lg:min-h-0 lg:justify-center lg:border-l lg:border-border/70 lg:px-12">
        <div className="absolute right-4 top-4 z-20 flex items-center gap-1 rounded-full border border-border/70 bg-card/80 p-1 backdrop-blur-md sm:right-6 sm:top-6">
          <ThemeToggle className="h-9 w-9" />
          <LanguageToggle compact className="h-9 w-9" />
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center pt-16 lg:flex-none lg:pt-0">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground text-background">
              <AzmarkMark className="h-5 w-auto" />
            </div>
            <div>
              <div className="font-display text-xl font-medium tracking-[-0.035em]">{t("app.name")}</div>
              <div className="text-[11px] text-muted-foreground">{t("app.tagline")}</div>
            </div>
          </div>

          <div className="animate-fade-in-up">
            <div className="eyebrow text-muted-foreground">{t("app.tagline")}</div>
            <h1 className="mt-4 font-display text-[clamp(2.6rem,5.2vw,4.2rem)] font-medium leading-[0.98] tracking-[-0.055em] text-foreground">
              {title}
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">{subtitle}</p>
            <div className="mt-10">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
