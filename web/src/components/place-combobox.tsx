"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";

import { EntityCombobox, type EntityOption } from "@/components/ui/entity-combobox";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

function placeLabel(place: { name: string; localized_name?: string | null }) {
  return place.localized_name || place.name;
}

function placeHint(place: { city?: string | null; country?: string | null }) {
  return [place.city, place.country].filter(Boolean).join(" · ");
}

export function PlaceCombobox({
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
    queryKey: ["places", value, "option"],
    queryFn: () => api.getPlace(value),
    enabled: Boolean(value),
  });
  const fetchOptions = useCallback(async (query: string) => {
    const result = await api.listPlaces({
      search: query || undefined,
      page_size: 20,
    });
    return result.items.map((place) => ({
      value: place.id,
      label: placeLabel(place),
      hint: placeHint(place),
    }));
  }, []);

  return (
    <EntityCombobox
      value={value}
      selectedLabel={selected.data ? placeLabel(selected.data) : undefined}
      onChange={onChange}
      onSelect={onSelect}
      fetchOptions={fetchOptions}
      placeholder={placeholder ?? t("common.searchPlaces")}
      emptyText={t("common.noMatches")}
      noneLabel={noneLabel}
      className={className}
    />
  );
}
