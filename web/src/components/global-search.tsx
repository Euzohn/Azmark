"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Dialog } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-store";
import { cn } from "@/lib/utils";
import { useI18n, type TranslationKey } from "@/lib/i18n";

type Hit = { id: string; title: string; href: string; detail?: string };
type Group = { label: TranslationKey; hits: Hit[] };

async function searchArchive(
  search: string,
  translate: (key: TranslationKey) => string,
) {
  const params = { search, page_size: 5 };
  const jobs: Promise<Group>[] = [
    api.listTrips(params).then(({ items }) => ({ label: "nav.trips", hits: items.map(x => ({ id: x.id, title: x.name, detail: x.destination ?? undefined, href: `/trips/${x.id}` })) })),
    api.listRecords(params).then(({ items }) => ({ label: "nav.records", hits: items.map(x => ({ id: x.id, title: [x.origin, x.destination].filter(Boolean).join(" → ") || x.service_number || x.id, detail: x.service_number ?? undefined, href: `/${x.type === "train" ? "trains" : x.type === "other" ? "transports" : "flights"}/${x.id}` })) })),
    api.listHotels(params).then(({ items }) => ({ label: "nav.hotels", hits: items.map(x => ({ id: x.id, title: x.hotel, detail: x.address ?? undefined, href: `/hotels/${x.id}` })) })),
    api.listPlaces(params).then(({ items }) => ({ label: "nav.places", hits: items.map(x => ({ id: x.id, title: x.localized_name || x.name, detail: x.city ?? undefined, href: `/places/${x.id}` })) })),
    api.listActivities(params).then(({ items }) => ({ label: "nav.activities", hits: items.map(x => ({ id: x.id, title: x.name, detail: x.place?.name, href: `/activities/${x.id}` })) })),
    api.listNotes(params).then(({ items }) => ({ label: "nav.notes", hits: items.map(x => ({ id: x.id, title: x.title, href: `/notes/${x.id}` })) })),
    api.listPhotos(params).then(({ items }) => ({ label: "nav.photos", hits: items.map(x => ({ id: x.id, title: x.filename, href: `/photos/${x.id}` })) })),
    api.listExpenses(params).then(({ items }) => ({ label: "nav.expenses", hits: items.map(x => ({ id: x.id, title: x.description || translate(`expenses.category.${x.category}`), detail: `${x.amount} ${x.currency}`, href: `/expenses/${x.id}` })) })),
  ];
  const results = await Promise.allSettled(jobs);
  return {
    groups: results.flatMap(r => r.status === "fulfilled" ? [r.value] : []),
    failed: results.some(r => r.status === "rejected"),
  };
}

export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const user = useAuth(s => s.user);
  const { t, locale } = useI18n();
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const close = useCallback(() => {
    setOpen(false);
    setInput("");
    setQuery("");
    setActive(-1);
  }, []);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!trigger.current?.offsetParent) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(input.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [input]);
  const results = useQuery({
    queryKey: ["global-search", user?.id, locale, query],
    queryFn: () => searchArchive(query, t),
    enabled: open && query.length > 0 && query === input.trim(),
    staleTime: 30_000,
  });
  const groups = query === input.trim() ? results.data?.groups.filter(g => g.hits.length) ?? [] : [];
  const hits = groups.flatMap(g => g.hits.map(hit => ({ ...hit, key: `${g.label}-${hit.id}` })));
  function selectHit(index: number) {
    const hit = hits[index];
    if (hit) { close(); router.push(hit.href); }
  }
  useEffect(() => {
    if (active >= 0) document.getElementById(`search-result-${hits[active]?.key}`)?.scrollIntoView({ block: "nearest" });
  }, [active, hits]);
  return <>
    <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-label={t("globalSearch.title")}
      className={cn("flex items-center gap-2 rounded-lg border border-border bg-background/60 text-sm text-muted-foreground hover:bg-muted", compact ? "justify-center p-2" : "w-full px-3 py-2")}>
      <Search className="h-4 w-4 shrink-0" />
      {!compact && <span className="hidden flex-1 text-left md:inline">{t("common.search")}</span>}
      {!compact && <kbd className="hidden text-xs md:inline">⌘ / Ctrl K</kbd>}
    </button>
    <Dialog open={open} onClose={close} title={t("globalSearch.title")} variant="responsive" className="md:max-w-xl">
      <input autoFocus value={input} onChange={e => { setInput(e.target.value); setActive(-1); }}
        role="combobox" aria-expanded={hits.length > 0} aria-controls="global-search-results"
        aria-activedescendant={hits[active] ? `search-result-${hits[active].key}` : undefined}
        onKeyDown={e => {
          if (!hits.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive(i => e.key === "ArrowDown" ? (i + 1) % hits.length : (i <= 0 ? hits.length - 1 : i - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault(); selectHit(active);
          }
        }}
        placeholder={t("globalSearch.placeholder")} aria-label={t("globalSearch.title")}
        className="w-full rounded-lg border border-border bg-background px-3 py-3 outline-none focus:ring-2 focus:ring-ring" />
      <div id="global-search-results" role="listbox" aria-label={t("globalSearch.title")} className="mt-4 space-y-4">
        {!input.trim() ? <p className="text-sm text-muted-foreground">{t("globalSearch.hint")}</p> :
          query !== input.trim() || results.isFetching ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p> :
          groups.length === 0 && !results.data?.failed ? <p className="text-sm text-muted-foreground">{t("globalSearch.empty")}</p> : null}
        {groups.map(group => <section key={group.label} role="group" aria-label={t(group.label)}>
          <h3 className="mb-1 text-xs font-semibold text-muted-foreground">{t(group.label)}</h3>
          {group.hits.map(hit => <button key={hit.id} type="button" role="option" aria-selected={hits[active]?.key === `${group.label}-${hit.id}`} tabIndex={-1}
            id={`search-result-${group.label}-${hit.id}`}
            onMouseMove={() => setActive(hits.findIndex(h => h.key === `${group.label}-${hit.id}`))}
            className={cn("block w-full rounded-lg px-3 py-2 text-left hover:bg-muted focus-visible:bg-muted",
              hits[active]?.key === `${group.label}-${hit.id}` && "bg-muted")}
            onClick={() => { close(); router.push(hit.href); }}>
            <span className="block truncate text-sm font-medium">{hit.title}</span>
            {hit.detail && <span className="block truncate text-xs text-muted-foreground">{hit.detail}</span>}
          </button>)}
        </section>)}
        {results.data?.failed && <p className="text-sm text-muted-foreground">{t("globalSearch.error")}</p>}
      </div>
    </Dialog>
  </>;
}
