"use client";

import { BedDouble } from "lucide-react";
import { useState } from "react";

import { EntityDetailHero } from "@/components/entity-detail";
import { DetailField, DetailSection } from "@/components/transport-detail";
import { TripLinkCard } from "@/components/trip-link-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import type { Hotel } from "@/lib/types";

const STATUS_VARIANT: Record<string, "neutral" | "success" | "danger"> = {
  scheduled: "neutral",
  completed: "success",
  cancelled: "danger",
};

export function HotelSummary({
  hotel,
  backHref,
  actions,
}: {
  hotel: Hotel;
  backHref: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();
  const [showRef, setShowRef] = useState(false);
  const nights =
    hotel.check_in && hotel.check_out
      ? Math.round(
          (new Date(hotel.check_out).getTime() - new Date(hotel.check_in).getTime()) /
            (1000 * 60 * 60 * 24),
        )
      : null;
  const coords = hotel.lat != null && hotel.lon != null ? `${hotel.lat}, ${hotel.lon}` : null;

  return (
    <div className="flex flex-col gap-7">
      <EntityDetailHero
        backHref={backHref}
        eyebrow={t("hotels.detail")}
        title={hotel.hotel}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{hotel.check_in}</span>
            {hotel.check_out ? (
              <>
                <span aria-hidden>→</span>
                <span>{hotel.check_out}</span>
              </>
            ) : null}
            {nights ? <span>· {t("hotels.nights", { count: nights })}</span> : null}
          </span>
        }
        badge={
          <Badge variant={STATUS_VARIANT[hotel.status] ?? "neutral"}>
            {t(`hotels.status.${hotel.status}` as Parameters<typeof t>[0])}
          </Badge>
        }
        icon={<BedDouble className="h-4 w-4" strokeWidth={1.75} />}
        sideLabel={t("hotels.checkIn")}
        sideValue={hotel.check_in}
        sideMeta={nights ? t("hotels.nights", { count: nights }) : hotel.address}
        actions={actions}
      >
        <div className="mt-auto grid gap-5 border-t border-border/70 pt-7 sm:grid-cols-2">
          <div>
            <div className="eyebrow text-muted-foreground">{t("hotels.checkIn")}</div>
            <div className="mt-2 text-sm font-medium tabular-nums text-foreground">
              {hotel.check_in || "—"}
            </div>
          </div>
          <div>
            <div className="eyebrow text-muted-foreground">{t("hotels.checkOut")}</div>
            <div className="mt-2 text-sm font-medium tabular-nums text-foreground">
              {hotel.check_out || "—"}
            </div>
          </div>
        </div>
      </EntityDetailHero>

      {hotel.trip_id ? <TripLinkCard tripId={hotel.trip_id} label={t("hotels.trip")} /> : null}

      <div className="grid gap-8 md:grid-cols-2">
        <DetailSection title={t("hotels.detail")}>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-6">
            <DetailField label={t("hotels.roomType")} value={hotel.room_type} />
            <DetailField label={t("hotels.roomNumber")} value={hotel.room_number} />
            <DetailField
              label={t("hotels.price")}
              value={hotel.price != null ? `${hotel.price} ${hotel.currency ?? ""}`.trim() : null}
            />
            <DetailField label={t("hotels.coordinates")} value={coords} />
          </dl>
        </DetailSection>

        <DetailSection title={t("hotels.bookingRef")}>
          <dl className="grid gap-5">
            <div className="min-w-0">
              <dt className="text-[11px] font-medium tracking-wide text-muted-foreground">
                {t("hotels.bookingRef")}
              </dt>
              <dd className="mt-1.5 flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                {hotel.booking_reference ? (
                  <>
                    <span className="tabular-nums">
                      {showRef ? hotel.booking_reference : "••••••"}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => setShowRef((value) => !value)}
                    >
                      {showRef ? t("common.hide") : t("common.show")}
                    </Button>
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <DetailField label={t("hotels.address")} value={hotel.address} />
          </dl>
        </DetailSection>
      </div>

      {hotel.notes ? (
        <DetailSection title={t("hotels.notes")}>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">
            {hotel.notes}
          </p>
        </DetailSection>
      ) : null}
    </div>
  );
}
