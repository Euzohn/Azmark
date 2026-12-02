"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * The standalone /settings route is a legacy entry point — the settings live
 * under /account now. Redirect to the profile tab instead of duplicating the
 * UI. The panel itself is consumed via the named `SettingsPanel` export.
 */
export default function SettingsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/account?tab=profile");
  }, [router]);
  return null;
}
