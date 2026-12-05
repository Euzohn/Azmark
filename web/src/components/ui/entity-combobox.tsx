"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface EntityOption {
  value: string;
  label: string;
  hint?: string;
  data?: Record<string, string>;
}

interface EntityComboboxProps {
  value: string;
  selectedLabel?: string;
  onChange: (value: string) => void;
  onSelect?: (option: EntityOption) => void;
  fetchOptions: (query: string) => Promise<EntityOption[]>;
  placeholder?: string;
  emptyText?: string;
  noneLabel?: string;
  className?: string;
}

/**
 * Searchable selector for server-backed entities. It deliberately keeps the
 * selected id separate from the visible label, so typing only changes the
 * search draft and never corrupts a saved relationship.
 */
export function EntityCombobox({
  value,
  selectedLabel,
  onChange,
  onSelect,
  fetchOptions,
  placeholder,
  emptyText,
  noneLabel,
  className,
}: EntityComboboxProps) {
  const { t } = useI18n();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<EntityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [selectedSnapshot, setSelectedSnapshot] = useState<{
    value: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      fetchOptions(draft.trim())
        .then((result) => {
          if (cancelled) return;
          setOptions(result);
          setHighlight(0);
        })
        .catch(() => {
          if (!cancelled) setOptions([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [draft, fetchOptions, open]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const choices: EntityOption[] =
    noneLabel === undefined
      ? options
      : [{ value: "", label: noneLabel }, ...options.filter((option) => option.value !== "")];

  const choose = (option: EntityOption) => {
    setSelectedSnapshot({ value: option.value, label: option.label });
    onChange(option.value);
    onSelect?.(option);
    setOpen(false);
    setDraft("");
  };

  const displayLabel =
    selectedLabel ??
    (selectedSnapshot?.value === value ? selectedSnapshot.label : undefined) ??
    "";

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (event.key === "ArrowDown" || event.key === "Enter")) {
      event.preventDefault();
      setDraft("");
      setOpen(true);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((current) => Math.min(current + 1, choices.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter" && choices[highlight]) {
      event.preventDefault();
      choose(choices[highlight]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        value={open ? draft : displayLabel}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        className="px-10"
        onFocus={() => {
          setDraft("");
          setOpen(true);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-72 w-full overflow-auto rounded-xl border border-border bg-card p-1 text-sm shadow-xl"
        >
          {loading ? (
            <li className="px-3 py-2.5 text-muted-foreground">{t("common.loading")}</li>
          ) : choices.length === 0 ? (
            <li className="px-3 py-2.5 text-muted-foreground">
              {emptyText ?? t("common.noMatches")}
            </li>
          ) : (
            choices.map((option, index) => {
              const selected = option.value === value;
              return (
                <li key={option.value || "__none"}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(option)}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors",
                      index === highlight ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{option.label}</span>
                      {option.hint ? (
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {option.hint}
                        </span>
                      ) : null}
                    </span>
                    {selected ? <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden /> : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
