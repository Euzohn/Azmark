"use client";

import { Plane } from "lucide-react";
import { useState } from "react";

import { AirlineName } from "@/components/airline-name";
import { AirportName } from "@/components/airport-name";
import { FlightStatusBadge } from "@/components/status-badge";
import { DetailField, DetailSection, TransportDetailHero } from "@/components/transport-detail";
import { TripLinkCard } from "@/components/trip-link-card";
import { Button } from "@/components/ui/button";
import { formatZonedDateTime } from "@/lib/datetime";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import type { Flight } from "@/lib/types";

const CABIN_KEYS: Record<string, TranslationKey> = {
  economy: "flights.cabin.economy",
  premium_economy: "flights.cabin.premium_economy",
  business: "flights.cabin.business",
  first: "flights.cabin.first",
};

export function FlightSummary({
  flight,
  backHref,
  actions,
}: {
  flight: Flight;
  backHref: string;
  actions?: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const [showSensitive, setShowSensitive] = useState(false);
  const format = (value: string | null, timezone: string | null, date = true) =>
    formatZonedDateTime(
      value,
      locale,
      timezone,
      date
        ? {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZoneName: "short",
          }
        : { hour: "2-digit", minute: "2-digit", timeZoneName: "short" },
    );

  const sections: { title: TranslationKey; fields: [TranslationKey, string | null][] }[] = [
    {
      title: "flights.section.airport",
      fields: [
        ["flights.departureTerminal", flight.departure_terminal],
        ["flights.departureGate", flight.departure_gate],
        ["flights.arrivalTerminal", flight.arrival_terminal],
        ["flights.arrivalGate", flight.arrival_gate],
        ["flights.checkInDesk", flight.check_in_desk],
        ["flights.baggageBelt", flight.baggage_belt],
      ],
    },
    {
      title: "flights.section.aircraft",
      fields: [
        ["flights.seat", flight.seat],
        [
          "flights.cabinClass",
          flight.cabin_class
            ? CABIN_KEYS[flight.cabin_class]
              ? t(CABIN_KEYS[flight.cabin_class])
              : flight.cabin_class
            : null,
        ],
        ["flights.aircraftModel", flight.aircraft_model],
        ["flights.aircraftReg", flight.aircraft_reg],
        ["flights.distance", flight.distance],
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-7">
      <TransportDetailHero
        backHref={backHref}
        eyebrow={t("flights.detail")}
        subtitle={<AirlineName code={flight.airline_code} fallback={flight.carrier} />}
        status={<FlightStatusBadge status={flight.status} />}
        icon={<Plane className="h-4 w-4" strokeWidth={1.75} />}
        origin={flight.origin}
        destination={flight.destination}
        originMeta={<AirportName value={flight.origin} />}
        destinationMeta={<AirportName value={flight.destination} />}
        departureLabel={t("flights.departureTime")}
        departureValue={format(flight.departure_time, flight.departure_timezone)}
        arrivalLabel={t("flights.arrivalTime")}
        arrivalValue={format(flight.arrival_time, flight.arrival_timezone)}
        stampLabel={t("flights.serviceNumber")}
        stampValue={flight.service_number}
        stampMeta={<AirlineName code={flight.airline_code} fallback={flight.carrier} />}
        actions={actions}
      />

      <p className="-mt-2 px-1 text-xs text-muted-foreground">{t("flights.detail.localTime")}</p>

      {flight.actual_departure_time || flight.actual_arrival_time ? (
        <DetailSection title={t("flights.section.schedule")}>
          <dl className="grid gap-5 sm:grid-cols-2">
            <DetailField
              label={t("flights.actualDepartureTime")}
              value={format(flight.actual_departure_time, flight.departure_timezone)}
            />
            <DetailField
              label={t("flights.actualArrivalTime")}
              value={format(flight.actual_arrival_time, flight.arrival_timezone)}
            />
          </dl>
        </DetailSection>
      ) : null}

      {flight.trip_id ? (
        <TripLinkCard tripId={flight.trip_id} label={t("flights.trip")} />
      ) : null}

      <div className="grid gap-8 md:grid-cols-2">
        {sections.map(({ title, fields }) => (
          <DetailSection key={title} title={t(title)}>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
              {fields.map(([key, value]) => (
                <DetailField key={key} label={t(key)} value={value} />
              ))}
            </dl>
          </DetailSection>
        ))}
      </div>

      <DetailSection
        title={t("flights.section.ticket")}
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
        <p className="text-xs text-muted-foreground">{t("flights.detail.ticketHint")}</p>
        <dl className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3">
          <DetailField
            label={t("flights.price")}
            value={flight.price ? `${flight.price} ${flight.currency ?? ""}` : null}
          />
          {(
            [
              ["flights.bookingReference", flight.booking_reference],
              ["flights.ticketNumber", flight.ticket_number],
              ["flights.purchaseCredential", flight.purchase_credential],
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

      {flight.notes ? (
        <DetailSection title={t("flights.notes")}>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
            {flight.notes}
          </p>
        </DetailSection>
      ) : null}
    </div>
  );
}
