"use client";

import { Monitor, Moon, Sun } from "lucide-react";

import { useTheme, type Theme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

const ORDER: Theme[] = ["light", "dark", "system"];

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();

  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
  const Icon = next === "dark" ? Moon : next === "light" ? Sun : Monitor;
  const label = t("theme.switchTo", { theme: t(`theme.${next}`) });

  return (
    <Button
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      onClick={() => setTheme(next)}
      className={className}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}
