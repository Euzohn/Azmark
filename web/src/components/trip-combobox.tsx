"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";

import { EntityCombobox, type EntityOption } from "@/components/ui/entity-combobox";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

function tripLabel(trip: { name: string; origin: string | null; destination: string | null }) {
  const route = [trip.origin, trip.destination].filter(Boolean).join(" → ");
  return trip.name || route;
}

function tripHint(trip: {
  origin: string | null;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
}) {
  const route = [trip.origin, trip.destination].filter(Boolean).join(" → ");
  const dates = [trip.start_date, trip.end_date].filter(Boolean).join(" – ");
  return [route, dates].filter(Boolean).join(" · ");
}

export function TripCombobox({
  value,
  onChange,
  onSelect,
  placeholder,
  noneLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (option: EntityOption) => void;
  placeholder?: string;
  noneLabel?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const selected = useQuery({
    queryKey: ["trips", value, "option"],
    queryFn: () => api.getTrip(value),
    enabled: Boolean(value),
  });
  const fetchOptions = useCallback(async (query: string) => {
    const result = await api.listTrips({
      search: query || undefined,
      page_size: 20,
    });
    return result.items.map((trip) => ({
      value: trip.id,
      label: tripLabel(trip),
      hint: tripHint(trip),
    }));
  }, []);

  return (
    <EntityCombobox
      value={value}
      selectedLabel={selected.data ? tripLabel(selected.data) : undefined}
      onChange={onChange}
      onSelect={onSelect}
      fetchOptions={fetchOptions}
      placeholder={placeholder ?? t("common.searchTrips")}
      emptyText={t("common.noMatches")}
      noneLabel={noneLabel}
      className={className}
    />
  );
}
