"use client";

import { Bus } from "lucide-react";
import { useState } from "react";

import { TransportStatusBadge } from "@/components/status-badge";
import { DetailField, DetailSection, TransportDetailHero } from "@/components/transport-detail";
import { TripLinkCard } from "@/components/trip-link-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatZonedDateTime } from "@/lib/datetime";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import type { OtherTransport } from "@/lib/types";

const VEHICLE_TYPES: Record<string, TranslationKey> = {
  bus: "transports.vehicleType.bus",
  ferry: "transports.vehicleType.ferry",
  taxi: "transports.vehicleType.taxi",
  rideshare: "transports.vehicleType.rideshare",
  car: "transports.vehicleType.car",
  bike: "transports.vehicleType.bike",
  walk: "transports.vehicleType.walk",
  cruise: "transports.vehicleType.cruise",
  other: "transports.vehicleType.other",
};

const CREDENTIAL_TYPES: Record<string, TranslationKey> = {
  id_card: "flights.credentialType.id_card",
  passport: "flights.credentialType.passport",
  hk_macau_permit: "flights.credentialType.hk_macau_permit",
  taiwan_permit: "flights.credentialType.taiwan_permit",
  other: "flights.credentialType.other",
};

export function TransportSummary({
  transport,
  backHref,
  actions,
}: {
  transport: OtherTransport;
  backHref: string;
  actions?: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const [showSensitive, setShowSensitive] = useState(false);
  const format = (value: string | null, timezone: string | null) =>
    formatZonedDateTime(value, locale, timezone, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
  const label = (value: string | null, map: Record<string, TranslationKey>) => {
    if (!value) return null;
    const key = map[value];
    return key ? t(key) : value;
  };

  const vehicleType = label(transport.vehicle_type, VEHICLE_TYPES);
  const fields: [TranslationKey, string | null][] = [
    ["transports.seat", transport.seat],
    ["transports.departureStation", transport.departure_gate],
    ["transports.arrivalStation", transport.arrival_gate],
    ["transports.distance", transport.distance],
  ];

  return (
    <div className="flex flex-col gap-7">
      <TransportDetailHero
        backHref={backHref}
        eyebrow={t("transports.detail")}
        subtitle={transport.carrier}
        status={<TransportStatusBadge status={transport.status} />}
        icon={<Bus className="h-4 w-4" strokeWidth={1.75} />}
        origin={transport.origin}
        destination={transport.destination}
        originMeta={transport.origin}
        destinationMeta={transport.destination}
        departureLabel={t("transports.departureTime")}
        departureValue={format(transport.departure_time, transport.departure_timezone)}
        arrivalLabel={t("transports.arrivalTime")}
        arrivalValue={format(transport.arrival_time, transport.arrival_timezone)}
        stampLabel={t("transports.serviceNumber")}
        stampValue={transport.service_number}
        stampMeta={vehicleType ? <Badge variant="neutral">{vehicleType}</Badge> : null}
        actions={actions}
      />

      <p className="-mt-2 px-1 text-xs text-muted-foreground">
        {t("transports.detail.localTime")}
      </p>

      {transport.actual_departure_time || transport.actual_arrival_time ? (
        <DetailSection title={t("transports.section.schedule")}>
          <dl className="grid gap-5 sm:grid-cols-2">
            <DetailField
              label={t("transports.actualDepartureTime")}
              value={format(transport.actual_departure_time, transport.departure_timezone)}
            />
            <DetailField
              label={t("transports.actualArrivalTime")}
              value={format(transport.actual_arrival_time, transport.arrival_timezone)}
            />
          </dl>
        </DetailSection>
      ) : null}

      {transport.trip_id ? (
        <TripLinkCard tripId={transport.trip_id} label={t("transports.trip")} />
      ) : null}

      <DetailSection title={t("transports.section.transport")}>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
          {fields.map(([key, value]) => (
            <DetailField key={key} label={t(key)} value={value} />
          ))}
        </dl>
      </DetailSection>

      <DetailSection
        title={t("transports.section.ticket")}
        action={
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={showSensitive}
            onClick={() => setShowSensitive((show) => !show)}
          >
            {t(showSensitive ? "common.hide" : "common.show")}
          </Button>
        }
      >
        <p className="text-xs text-muted-foreground">{t("transports.detail.ticketHint")}</p>
        <dl className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3">
          <DetailField
            label={t("transports.price")}
            value={
              transport.price ? `${transport.price} ${transport.currency ?? ""}`.trim() : null
            }
          />
          <DetailField
            label={t("transports.purchaseCredentialType")}
            value={label(transport.purchase_credential_type, CREDENTIAL_TYPES)}
          />
          {(
            [
              ["transports.bookingReference", transport.booking_reference],
              ["transports.ticketNumber", transport.ticket_number],
              ["transports.purchaseCredential", transport.purchase_credential],
            ] as [TranslationKey, string | null][]
          ).map(([key, value]) => (
            <DetailField
              key={key}
              label={t(key)}
              value={value ? (showSensitive ? value : "••••••") : null}
            />
          ))}
        </dl>
      </DetailSection>

      {transport.notes ? (
        <DetailSection title={t("transports.notes")}>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
            {transport.notes}
          </p>
        </DetailSection>
      ) : null}
    </div>
  );
}
