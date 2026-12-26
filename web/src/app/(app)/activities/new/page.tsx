"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ActivityForm } from "@/components/activity-form";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { ActivityInput, ActivityType, PlaceType } from "@/lib/types";

/** Guess a sensible activity type from the place category. */
function activityTypeForPlace(type: PlaceType): ActivityType {
  if (type === "restaurant") return "dining";
  if (type === "attraction" || type === "city") return "sightseeing";
  return "visit";
}

function NewActivityContent() {
  const { t } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const placeId = searchParams.get("place_id") ?? "";
  const tripId = searchParams.get("trip_id") ?? "";
  const startAt = searchParams.get("start_at") ?? "";
  const endAt = searchParams.get("end_at") ?? "";
  const [error, setError] = useState<string | null>(null);

  const {
    data: place,
    isError: placeError,
  } = useQuery({
    queryKey: ["place", placeId],
    queryFn: () => api.getPlace(placeId),
    enabled: Boolean(placeId),
  });

  const create = useMutation({
    mutationFn: (data: ActivityInput) => api.createActivity(data),
    onSuccess: (activity) => {
      for (const key of ["activities", "trips", "trip", "dashboard", "map-routes"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      // Follow the trip the user actually picked in the form, not the query
      // param that seeded it.
      router.push(
        activity.trip_id
          ? `/trips/${activity.trip_id}`
          : placeId
            ? `/places/${placeId}`
            : "/activities",
      );
    },
    onError: () => setError(t("common.error")),
  });

  // Wait for the place summary so its name/type defaults apply on first render.
  if (placeId && !place && !placeError) {
    return (
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader
        title={t("activities.add")}
        backHref={placeId ? `/places/${placeId}` : tripId ? `/trips/${tripId}` : "/activities"}
        backLabel={t("common.back")}
      />
      <div className="animate-fade-in-up" style={{ animationDelay: "50ms" }}>
        <ActivityForm
          key={place?.id ?? "new-activity"}
          defaults={{
            name: place?.name,
            type: place ? activityTypeForPlace(place.type) : undefined,
            trip_id: tripId || undefined,
            place_id: placeId || undefined,
            start_at: startAt || undefined,
            end_at: endAt || undefined,
          }}
          submitting={create.isPending}
          onSubmit={(data) => {
            setError(null);
            create.mutate(data);
          }}
        />
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}

export default function NewActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <NewActivityContent />
    </Suspense>
  );
}
