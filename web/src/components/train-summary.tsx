"use client";

import { TrainFront } from "lucide-react";
import { useState } from "react";

import { TrainStatusBadge } from "@/components/status-badge";
import { DetailField, DetailSection, TransportDetailHero } from "@/components/transport-detail";
import { TripLinkCard } from "@/components/trip-link-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatZonedDateTime } from "@/lib/datetime";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import type { Train } from "@/lib/types";

const TRAIN_TYPES: Record<string, TranslationKey> = {
  新时速: "trains.trainType.x",
  高铁: "trains.trainType.g",
  动车300: "trains.trainType.t",
  动车250: "trains.trainType.k",
  动力集中: "trains.trainType.d",
  城际: "trains.trainType.c",
  市郊: "trains.trainType.s",
  快速160: "trains.trainType.z",
  快速140: "trains.trainType.n",
  普速: "trains.trainType.v",
  旅游: "trains.trainType.y",
  high_speed: "trains.trainType.g",
  intercity: "trains.trainType.c",
  conventional: "trains.trainType.v",
  night: "trains.trainType.y",
};

const CABIN_CLASSES: Record<string, TranslationKey> = {
  business: "trains.cabin.business",
  first: "trains.cabin.first",
  second: "trains.cabin.second",
  premium_soft: "trains.cabin.premium_soft",
  hard: "trains.cabin.hard",
  hard_seat: "trains.cabin.hard_seat",
  soft_seat: "trains.cabin.soft_seat",
};

const SEAT_TYPES: Record<string, TranslationKey> = {
  window: "trains.seatType.window",
  aisle: "trains.seatType.aisle",
  middle: "trains.seatType.middle",
  sleeper: "trains.seatType.sleeper",
  reclining: "trains.seatType.reclining",
  standing: "trains.seatType.standing",
};

const TICKET_TYPES: Record<string, TranslationKey> = {
  reserved: "trains.ticketType.reserved",
  standing: "trains.ticketType.standing",
  student: "trains.ticketType.student",
  child: "trains.ticketType.child",
};

const CREDENTIAL_TYPES: Record<string, TranslationKey> = {
  id_card: "flights.credentialType.id_card",
  passport: "flights.credentialType.passport",
  hk_macau_permit: "flights.credentialType.hk_macau_permit",
  taiwan_permit: "flights.credentialType.taiwan_permit",
  other: "flights.credentialType.other",
};

export function TrainSummary({
  train,
  backHref,
  actions,
}: {
  train: Train;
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

  const trainType = label(train.train_type, TRAIN_TYPES);
  const sections: { title: TranslationKey; fields: [TranslationKey, string | null][] }[] = [
    {
      title: "trains.section.train",
      fields: [
        ["trains.trainType", trainType],
        ["trains.cabinClass", label(train.cabin_class, CABIN_CLASSES)],
        ["trains.carriage", train.carriage],
        ["trains.distance", train.distance],
      ],
    },
    {
      title: "trains.section.platformSeat",
      fields: [
        ["trains.departurePlatform", train.departure_gate],
        ["trains.arrivalPlatform", train.arrival_gate],
        ["trains.seat", train.seat],
        ["trains.seatType", label(train.seat_type, SEAT_TYPES)],
        ["trains.ticketType", label(train.ticket_type, TICKET_TYPES)],
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-7">
      <TransportDetailHero
        backHref={backHref}
        eyebrow={t("trains.detail")}
        subtitle={train.carrier}
        status={<TrainStatusBadge status={train.status} />}
        icon={<TrainFront className="h-4 w-4" strokeWidth={1.75} />}
        origin={train.origin}
        destination={train.destination}
        originMeta={train.origin}
        destinationMeta={train.destination}
        departureLabel={t("trains.departureTime")}
        departureValue={format(train.departure_time, train.departure_timezone)}
        arrivalLabel={t("trains.arrivalTime")}
        arrivalValue={format(train.arrival_time, train.arrival_timezone)}
        stampLabel={t("trains.serviceNumber")}
        stampValue={train.service_number}
        stampMeta={trainType ? <Badge variant="neutral">{trainType}</Badge> : null}
        actions={actions}
      />

      <p className="-mt-2 px-1 text-xs text-muted-foreground">{t("trains.detail.localTime")}</p>

      {train.actual_departure_time || train.actual_arrival_time ? (
        <DetailSection title={t("trains.section.schedule")}>
          <dl className="grid gap-5 sm:grid-cols-2">
            <DetailField
              label={t("trains.actualDepartureTime")}
              value={format(train.actual_departure_time, train.departure_timezone)}
            />
            <DetailField
              label={t("trains.actualArrivalTime")}
              value={format(train.actual_arrival_time, train.arrival_timezone)}
            />
          </dl>
        </DetailSection>
      ) : null}

      {train.trip_id ? (
        <TripLinkCard tripId={train.trip_id} label={t("trains.trip")} />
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
        title={t("trains.section.ticket")}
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
        <p className="text-xs text-muted-foreground">{t("trains.detail.ticketHint")}</p>
        <dl className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3">
          <DetailField
            label={t("trains.price")}
            value={train.price ? `${train.price} ${train.currency ?? ""}`.trim() : null}
          />
          <DetailField
            label={t("trains.purchaseCredentialType")}
            value={label(train.purchase_credential_type, CREDENTIAL_TYPES)}
          />
          {(
            [
              ["trains.bookingReference", train.booking_reference],
              ["trains.ticketNumber", train.ticket_number],
              ["trains.purchaseCredential", train.purchase_credential],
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

      {train.notes ? (
        <DetailSection title={t("trains.notes")}>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
            {train.notes}
          </p>
        </DetailSection>
      ) : null}
    </div>
  );
}
