"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  HardDrive,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { CurrencySelect } from "@/components/ui/currency-select";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import {
  PALETTE_OPTIONS,
  useTheme,
  type Palette,
  type Theme,
} from "@/components/theme-provider";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-store";
import { formatBytes } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";
import { notifySaved } from "@/lib/status-toast";
import type { AccessToken, AccessTokenScope, StorageUsage } from "@/lib/types";

const PROVIDER_LABELS: Record<string, string> = {
  aerodatabox: "AeroDataBox",
  aviationstack: "AviationStack",
  variflight: "VariFlight (飞常准)",
  tavily: "Tavily",
  brave: "Brave Search",
  searxng: "SearXNG",
};

type SettingsSection = "profile" | "appearance" | "integrations" | "security";

const COLOR_MODE_OPTIONS: SegmentedOption<Theme>[] = [
  { value: "light", label: "settings.colorModeLight", icon: Sun },
  { value: "dark", label: "settings.colorModeDark", icon: Moon },
  { value: "system", label: "settings.colorModeSystem", icon: Monitor },
];

const PALETTE_KEYS: Record<Palette, { name: string; hint: string }> = {
  tidal: { name: "settings.palette.tidal", hint: "settings.palette.tidalHint" },
  harbor: { name: "settings.palette.harbor", hint: "settings.palette.harborHint" },
  moss: { name: "settings.palette.moss", hint: "settings.palette.mossHint" },
  dune: { name: "settings.palette.dune", hint: "settings.palette.duneHint" },
  dusk: { name: "settings.palette.dusk", hint: "settings.palette.duskHint" },
  plum: { name: "settings.palette.plum", hint: "settings.palette.plumHint" },
};

function AppearanceSettings() {
  const { t } = useI18n();
  const { theme, setTheme, palette, setPalette } = useTheme();

  return (
    <Card className="animate-fade-in-up rounded-[1.75rem]" style={{ animationDelay: "50ms" }}>
      <CardHeader>
        <CardTitle className="text-2xl">{t("settings.appearance")}</CardTitle>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {t("settings.appearanceHint")}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-9">
        <section aria-labelledby="color-mode-heading">
          <div id="color-mode-heading" className="text-sm font-medium">
            {t("settings.colorMode")}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("settings.colorModeHint")}
          </p>
          <Segmented
            value={theme}
            onChange={setTheme}
            options={COLOR_MODE_OPTIONS.map((option) => ({
              ...option,
              label: t(option.label as Parameters<typeof t>[0]),
            }))}
            size="md"
            className="mt-3 flex w-full max-w-md [&>button]:min-h-11 [&>button]:flex-1"
          />
        </section>

        <section className="border-t border-border/75 pt-8" aria-labelledby="color-palette-heading">
          <div id="color-palette-heading" className="font-display text-xl font-medium tracking-[-0.025em]">
            {t("settings.colorPalette")}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("settings.colorPaletteHint")}
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PALETTE_OPTIONS.map((option) => {
              const selected = palette === option.value;
              const copy = PALETTE_KEYS[option.value];
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPalette(option.value)}
                  className={`group relative min-h-44 overflow-hidden rounded-xl border p-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                    selected
                      ? "border-primary bg-primary-soft shadow-sm"
                      : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                  }`}
                >
                  <span className="relative block h-20 overflow-hidden rounded-lg border border-border/70 bg-card">
                    <span
                      aria-hidden
                      className="absolute left-4 right-4 top-1/2 h-px -translate-y-1/2 opacity-65"
                      style={{
                        background: `linear-gradient(90deg, ${option.swatches[0]}, ${option.swatches[1]}, ${option.swatches[2]})`,
                      }}
                    />
                    {option.swatches.map((swatch, index) => (
                      <span
                        key={swatch}
                        aria-hidden
                        className="absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-card shadow-sm transition-transform duration-200 group-hover:scale-110"
                        style={{
                          left: `${16 + index * 25}%`,
                          background: swatch,
                        }}
                      />
                    ))}
                    <span
                      aria-hidden
                      className="absolute bottom-2 left-4 h-1.5 w-24 rounded-full opacity-70"
                      style={{ background: option.swatches[0] }}
                    />
                  </span>
                  <span className="mt-3 flex items-start justify-between gap-2">
                    <span>
                      <span className="block text-sm font-semibold">{t(copy.name as Parameters<typeof t>[0])}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        {t(copy.hint as Parameters<typeof t>[0])}
                      </span>
                    </span>
                    {selected ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3.5 w-3.5" aria-hidden />
                      </span>
                    ) : null}
                  </span>
                  {selected ? (
                    <span className="mt-2 block text-[11px] font-medium text-primary">
                      {t("settings.paletteActive")}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Check className="h-3.5 w-3.5 text-primary" aria-hidden />
            {t("settings.savedOnDevice")}
          </p>
        </section>
      </CardContent>
    </Card>
  );
}

/** Storage usage card shown on the profile tab (spec #44 / #57). */
function StorageUsageCard() {
  const { t } = useI18n();
  const usage = useQuery({ queryKey: ["storage-usage"], queryFn: api.getStorageUsage });

  return (
    <Card className="animate-fade-in-up" style={{ animationDelay: "100ms" }}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HardDrive className="h-4 w-4" />
          {t("settings.storage")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {usage.isLoading ? <Skeleton className="h-10 w-full" /> : null}
        {usage.data ? <StorageUsageBody data={usage.data} /> : null}
      </CardContent>
    </Card>
  );
}

function StorageUsageBody({ data }: { data: StorageUsage }) {
  const { t } = useI18n();
  if (data.unlimited) {
    return (
      <>
        <p className="text-sm text-muted-foreground">{t("settings.storageUnlimitedHint")}</p>
        <p className="text-sm">
          {t("settings.storageUsage", { used: formatBytes(data.used_bytes) })}
        </p>
      </>
    );
  }
  const full = data.used_bytes >= data.quota_bytes;
  const percent = Math.min(
    100,
    Math.round((data.used_bytes / Math.max(1, data.quota_bytes)) * 100),
  );
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span>{t("settings.storageUsage", { used: formatBytes(data.used_bytes) })}</span>
        <span className="text-muted-foreground">
          {t("settings.storageOf", { quota: formatBytes(data.quota_bytes) })}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            full ? "bg-danger" : "brand-progress"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {full ? <p className="text-xs text-danger">{t("settings.storageFull")}</p> : null}
    </>
  );
}

/**
 * The account page splits the old monolithic settings view across three
 * top-level tabs. Each tab renders one section of this panel, so a single
 * component owns all the hooks/state and the JSX branches on `section`.
 */
export function SettingsPanel({
  embedded = false,
  section = "profile",
}: { embedded?: boolean; section?: SettingsSection } = {}) {
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  // The panel is embedded inside the account page tabs as well — only set the
  // document title when it renders as its own page.
  usePageTitle(embedded ? undefined : t("nav.settings"));
  const { user, setUser, clear } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();

  const [profile, setProfile] = useState({
    display_name: user?.display_name ?? "",
    email: user?.email ?? "",
    timezone: user?.timezone ?? "UTC",
    currency: user?.currency ?? "CNY",
  });
  const updateProfile = useMutation({
    mutationFn: () =>
      api.updateMe({
        display_name: profile.display_name || null,
        email: profile.email || null,
        timezone: profile.timezone,
        currency: profile.currency,
      }),
    onSuccess: (updated) => {
      setUser(updated);
      notifySaved();
      queryClient.invalidateQueries({ queryKey: ["audit"] });
    },
  });

  const [newUsername, setNewUsername] = useState("");
  const [usernamePassword, setUsernamePassword] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<"error" | null>(null);

  const changeUsername = useMutation({
    mutationFn: () => api.changeUsername(usernamePassword, newUsername),
    onSuccess: (updated) => {
      setUser(updated);
      setNewUsername("");
      setUsernamePassword("");
      setUsernameStatus(null);
      notifySaved();
      queryClient.invalidateQueries({ queryKey: ["audit"] });
    },
    onError: () => setUsernameStatus("error"),
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<"error" | null>(null);

  const changePassword = useMutation({
    mutationFn: () => api.changePassword(currentPassword, newPassword),
    onSuccess: (updated) => {
      // Refresh the cached profile so the password-age banner clears at once
      // and the "last changed" line reflects the new timestamp.
      setUser(updated);
      setCurrentPassword("");
      setNewPassword("");
      setPasswordStatus(null);
      notifySaved();
      queryClient.invalidateQueries({ queryKey: ["audit"] });
    },
    onError: () => setPasswordStatus("error"),
  });

  const [confirmUsername, setConfirmUsername] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<"password" | "lastAdmin" | "failed" | null>(
    null,
  );

  const deleteAccount = useMutation({
    mutationFn: () => api.deleteAccount(deletePassword),
    onSuccess: () => {
      clear();
      router.replace("/login");
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) setDeleteError("lastAdmin");
      else if (error instanceof ApiError && error.status === 400) setDeleteError("password");
      else setDeleteError("failed");
    },
  });

  const { data: providerKeys } = useQuery({
    queryKey: ["provider-keys"],
    queryFn: api.listProviderKeys,
  });

  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});

  const saveKey = useMutation({
    mutationFn: ({ provider, api_key }: { provider: string; api_key: string }) =>
      api.setProviderKey(provider, api_key),
    onSuccess: () => {
      setKeyInputs({});
      queryClient.invalidateQueries({ queryKey: ["provider-keys"] });
    },
  });

  const removeKey = useMutation({
    mutationFn: (provider: string) => api.deleteProviderKey(provider),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["provider-keys"] }),
  });

  const { data: aiSettings } = useQuery({
    queryKey: ["ai-settings"],
    queryFn: api.getAiSettings,
  });

  const [aiForm, setAiForm] = useState({
    provider: "",
    model: "",
    base_url: "",
    api_key: "",
    temperature: "",
    context_limit: "",
  });
  const saveAi = useMutation({
    mutationFn: (data: {
      provider: string;
      model: string;
      base_url: string;
      api_key: string;
      temperature: string;
      context_limit: string;
    }) =>
      api.setAiSettings({
        provider: data.provider,
        model: data.model,
        base_url: data.base_url || null,
        api_key: data.api_key || null,
        temperature: data.temperature ? Number(data.temperature) : null,
        context_limit: data.context_limit ? Number(data.context_limit) : null,
      }),
    onSuccess: () => {
      notifySaved();
      setAiForm((prev) => ({ ...prev, api_key: "" }));
      queryClient.invalidateQueries({ queryKey: ["ai-settings"] });
    },
  });

  const removeAi = useMutation({
    mutationFn: () => api.deleteAiSettings(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ai-settings"] }),
  });

  const AI_PROVIDERS = [
    { value: "openai", label: "OpenAI" },
    { value: "anthropic", label: "Anthropic" },
    { value: "google", label: "Google" },
    { value: "openai_compatible", label: "OpenAI Compatible" },
    { value: "ollama", label: "Ollama" },
    { value: "custom", label: "Custom" },
  ];

  // --- Access tokens (spec #85) -------------------------------------------
  const { data: accessTokens } = useQuery({
    queryKey: ["access-tokens"],
    queryFn: api.listAccessTokens,
  });

  const [tokenForm, setTokenForm] = useState<{
    name: string;
    scope: AccessTokenScope;
    expiresIn: string;
  }>({ name: "", scope: "read", expiresIn: "90" });
  const [tokenError, setTokenError] = useState(false);
  // Plaintext secret only ever lives in this state, never in a query cache.
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [deletingToken, setDeletingToken] = useState<AccessToken | null>(null);

  const refreshTokens = () => queryClient.invalidateQueries({ queryKey: ["access-tokens"] });

  const createToken = useMutation({
    mutationFn: () =>
      api.createAccessToken({
        name: tokenForm.name.trim(),
        scope: tokenForm.scope,
        expires_in_days: tokenForm.expiresIn === "never" ? null : Number(tokenForm.expiresIn),
      }),
    onSuccess: (created) => {
      setCreatedToken(created.token);
      setCopied(false);
      setTokenError(false);
      setTokenForm({ name: "", scope: "read", expiresIn: "90" });
      void refreshTokens();
    },
    onError: () => setTokenError(true),
  });

  const revokeToken = useMutation({
    mutationFn: (id: string) => api.revokeAccessToken(id),
    onSuccess: () => void refreshTokens(),
  });

  const deleteToken = useMutation({
    mutationFn: (id: string) => api.deleteAccessToken(id),
    onSuccess: () => {
      setDeletingToken(null);
      void refreshTokens();
    },
  });

  const formatTokenDate = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(value))
      : null;

  const copyToken = async () => {
    if (!createdToken) return;
    try {
      await navigator.clipboard.writeText(createdToken);
    } catch {
      // A plain-http deployment is not a secure context, so clipboard API is
      // unavailable; fall back to the legacy selection trick.
      const area = document.createElement("textarea");
      area.value = createdToken;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
  };

  return (
    <div className="flex flex-col gap-6">
      {embedded ? null : (
        <h1 className="font-display text-3xl font-semibold tracking-tight animate-fade-in-up">
          {t("settings.title")}
        </h1>
      )}

      {section === "profile" ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,0.7fr)] xl:items-start">
          <Card className="animate-fade-in-up" style={{ animationDelay: "50ms" }}>
            <CardHeader>
              <CardTitle className="text-2xl">{t("settings.profile")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-4 md:grid-cols-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateProfile.mutate();
                }}
              >
                <div>
                  <Label className="mb-1.5 block">{t("settings.displayName")}</Label>
                  <Input
                    value={profile.display_name}
                    onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t("settings.email")}</Label>
                  <Input
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t("settings.timezone")}</Label>
                  <TimezoneSelect
                    value={profile.timezone}
                    onChange={(timezone) => setProfile({ ...profile, timezone })}
                    allowEmpty={false}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t("settings.currency")}</Label>
                  <CurrencySelect
                    value={profile.currency}
                    onChange={(currency) => setProfile({ ...profile, currency })}
                    allowEmpty={false}
                  />
                </div>
                <div className="flex items-center gap-3 md:col-span-2">
                  <Button type="submit" disabled={updateProfile.isPending}>
                    {t("common.save")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <StorageUsageCard />
        </div>
      ) : null}

      {section === "appearance" ? <AppearanceSettings /> : null}

      {section === "integrations" ? (
        <>
          <Card className="animate-fade-in-up" style={{ animationDelay: "50ms" }}>
        <CardHeader>
          <CardTitle>{t("settings.providerKeys")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-xs text-muted-foreground">{t("settings.providerKeysHint")}</p>
          {providerKeys?.providers.map((item) => (
            <div key={item.provider} className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <KeyRound className="h-4 w-4 text-muted-foreground" />
                  {PROVIDER_LABELS[item.provider] ?? item.provider}
                </span>
                {item.configured ? (
                  <Badge variant="success">{t("settings.providerKeyConfigured")}</Badge>
                ) : (
                  <Badge variant="neutral">{t("settings.providerKeyNotConfigured")}</Badge>
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  type={item.provider === "searxng" ? "text" : "password"}
                  autoComplete="off"
                  placeholder={
                    item.provider === "searxng"
                      ? t("settings.providerKeySearxngPlaceholder")
                      : t("settings.providerKeyPlaceholder")
                  }
                  value={keyInputs[item.provider] ?? ""}
                  onChange={(e) =>
                    setKeyInputs((prev) => ({ ...prev, [item.provider]: e.target.value }))
                  }
                />
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    disabled={saveKey.isPending || !(keyInputs[item.provider] ?? "").trim()}
                    onClick={() =>
                      saveKey.mutate({
                        provider: item.provider,
                        api_key: (keyInputs[item.provider] ?? "").trim(),
                      })
                    }
                  >
                    {t("common.save")}
                  </Button>
                  {item.configured ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => removeKey.mutate(item.provider)}
                      disabled={removeKey.isPending}
                      title={t("common.delete")}
                      aria-label={t("common.delete")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
              {item.provider === "aerodatabox" ? (
                <a
                  href="https://rapidapi.com/aerodatabox/api/aerodatabox"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary hover:underline"
                >
                  {t("settings.providerKeyGetOne")}
                </a>
              ) : item.provider === "aviationstack" ? (
                <a
                  href="https://aviationstack.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary hover:underline"
                >
                  {t("settings.providerKeyGetAviationStack")}
                </a>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="animate-fade-in-up" style={{ animationDelay: "150ms" }}>
        <CardHeader>
          <CardTitle>{t("settings.ai")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-xs text-muted-foreground">{t("settings.aiHint")}</p>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              // The form starts empty and falls back to the saved settings for
              // display, so merge those values back in — otherwise editing only
              // one field (e.g. temperature) fails the provider/model check.
              const provider = aiForm.provider || aiSettings?.provider || "";
              const model = aiForm.model || aiSettings?.model || "";
              if (!provider || !model) return;
              saveAi.mutate({
                ...aiForm,
                provider,
                model,
                base_url: aiForm.base_url || aiSettings?.base_url || "",
                temperature:
                  aiForm.temperature ||
                  (aiSettings?.temperature != null ? String(aiSettings.temperature) : ""),
                context_limit:
                  aiForm.context_limit ||
                  (aiSettings?.context_limit != null ? String(aiSettings.context_limit) : ""),
              });
            }}
          >
            <div>
              <Label className="mb-1.5 block">{t("settings.aiProvider")}</Label>
              <Select
                value={aiForm.provider || aiSettings?.provider || ""}
                onChange={(e) => setAiForm({ ...aiForm, provider: e.target.value })}
              >
                <option value="" disabled>
                  —
                </option>
                {AI_PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.aiModel")}</Label>
              <Input
                value={aiForm.model || aiSettings?.model || ""}
                onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                placeholder="gpt-4o-mini / llama3 / claude-3-5-sonnet"
              />
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.aiBaseUrl")}</Label>
              <Input
                value={aiForm.base_url || aiSettings?.base_url || ""}
                onChange={(e) => setAiForm({ ...aiForm, base_url: e.target.value })}
                placeholder="https://api.openai.com/v1"
              />
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.aiApiKey")}</Label>
              <Input
                type="password"
                autoComplete="off"
                value={aiForm.api_key}
                onChange={(e) => setAiForm({ ...aiForm, api_key: e.target.value })}
                placeholder={aiSettings?.configured ? t("settings.aiKeyKeep") : ""}
              />
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.aiTemperature")}</Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                max="2"
                value={
                  aiForm.temperature ||
                  (aiSettings?.temperature != null ? String(aiSettings.temperature) : "")
                }
                onChange={(e) => setAiForm({ ...aiForm, temperature: e.target.value })}
                placeholder="0.3"
              />
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.aiContextLimit")}</Label>
              <Input
                type="number"
                step="1000"
                min="1000"
                value={
                  aiForm.context_limit ||
                  (aiSettings?.context_limit != null ? String(aiSettings.context_limit) : "")
                }
                onChange={(e) => setAiForm({ ...aiForm, context_limit: e.target.value })}
                placeholder="8000"
              />
            </div>
            <div className="flex items-center gap-3 md:col-span-2">
              <Button type="submit" disabled={saveAi.isPending}>
                {t("common.save")}
              </Button>
              {aiSettings?.configured ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void confirm({
                      description: t("common.confirmDelete"),
                      destructive: true,
                    }).then((ok) => {
                      if (ok) removeAi.mutate();
                    });
                  }}
                  disabled={removeAi.isPending}
                >
                  {t("common.delete")}
                </Button>
              ) : null}
              {aiSettings?.configured ? (
                <span className="text-sm text-primary">{t("settings.aiConfigured")}</span>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>
        </>
      ) : null}

      {section === "security" ? (
        <>
      <Card className="animate-fade-in-up" style={{ animationDelay: "50ms" }}>
        <CardHeader>
          <CardTitle>{t("settings.security")}</CardTitle>
          {user?.password_changed_at ? (
            <p className="text-xs text-muted-foreground">
              {t("settings.passwordChangedAt", {
                date: new Date(user.password_changed_at).toLocaleDateString(locale, {
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }),
              })}
            </p>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-8">
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              setUsernameStatus(null);
              changeUsername.mutate();
            }}
          >
            <div>
              <Label className="mb-1.5 block" htmlFor="new-username">
                {t("settings.newUsername")}
              </Label>
              <Input
                id="new-username"
                name="username"
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                minLength={3}
                required
              />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="username-current-password">
                {t("settings.currentPassword")}
              </Label>
              <Input
                id="username-current-password"
                name="current-password"
                type="password"
                autoComplete="current-password"
                value={usernamePassword}
                onChange={(e) => setUsernamePassword(e.target.value)}
                required
              />
            </div>
            <div className="flex items-center gap-3 md:col-span-2">
              <Button type="submit" variant="outline" disabled={changeUsername.isPending}>
                {t("settings.changeUsername")}
              </Button>
              {usernameStatus === "error" ? (
                <span className="text-sm text-danger">{t("settings.wrongPassword")}</span>
              ) : null}
            </div>
          </form>

          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              setPasswordStatus(null);
              changePassword.mutate();
            }}
          >
            <div>
              <Label className="mb-1.5 block" htmlFor="change-current-password">
                {t("settings.currentPassword")}
              </Label>
              <Input
                id="change-current-password"
                name="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="change-new-password">
                {t("settings.newPassword")}
              </Label>
              <Input
                id="change-new-password"
                name="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
            <div className="flex items-center gap-3 md:col-span-2">
              <Button type="submit" variant="outline" disabled={changePassword.isPending}>
                {t("settings.changePassword")}
              </Button>
              {passwordStatus === "error" ? (
                <span className="text-sm text-danger">{t("settings.wrongPassword")}</span>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="animate-fade-in-up" style={{ animationDelay: "225ms" }}>
        <CardHeader>
          <CardTitle>{t("settings.tokens")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <p className="text-xs text-muted-foreground">{t("settings.tokensHint")}</p>

          <div className="flex flex-col gap-3">
            {accessTokens && accessTokens.items.length > 0 ? (
              accessTokens.items.map((token) => (
                <div
                  key={token.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{token.name}</span>
                      <Badge variant={token.scope === "write" ? "warning" : "neutral"}>
                        {t(
                          token.scope === "write"
                            ? "settings.tokenScopeWrite"
                            : "settings.tokenScopeRead",
                        )}
                      </Badge>
                      {token.revoked_at ? (
                        <Badge variant="danger">{t("settings.tokenRevoked")}</Badge>
                      ) : null}
                    </div>
                    <div className="mt-1.5 font-mono text-xs text-muted-foreground">
                      {token.token_prefix}…
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {t("settings.tokenCreatedAt")} · {formatTokenDate(token.created_at)}
                      </span>
                      <span>
                        {t("settings.tokenLastUsed")} ·{" "}
                        {token.last_used_at
                          ? formatTokenDate(token.last_used_at)
                          : t("settings.tokenNeverUsed")}
                      </span>
                      <span>
                        {t("settings.tokenExpires")} ·{" "}
                        {token.expires_at
                          ? formatTokenDate(token.expires_at)
                          : t("settings.tokenNeverExpires")}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {token.revoked_at ? null : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokeToken.isPending}
                        onClick={() => revokeToken.mutate(token.id)}
                      >
                        {t("settings.tokenRevoke")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-danger"
                      onClick={() => setDeletingToken(token)}
                    >
                      {t("settings.tokenDelete")}
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                {t("settings.tokensEmpty")}
              </p>
            )}
          </div>

          <form
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              setTokenError(false);
              createToken.mutate();
            }}
          >
            <div className="lg:col-span-2">
              <Label className="mb-1.5 block">{t("settings.tokenName")}</Label>
              <Input
                value={tokenForm.name}
                onChange={(event) => setTokenForm({ ...tokenForm, name: event.target.value })}
                placeholder={t("settings.tokenNamePlaceholder")}
                maxLength={100}
                required
              />
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.tokenScope")}</Label>
              <Select
                value={tokenForm.scope}
                onChange={(event) =>
                  setTokenForm({ ...tokenForm, scope: event.target.value as AccessTokenScope })
                }
              >
                <option value="read">{t("settings.tokenScopeRead")}</option>
                <option value="write">{t("settings.tokenScopeWrite")}</option>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">{t("settings.tokenExpiry")}</Label>
              <Select
                value={tokenForm.expiresIn}
                onChange={(event) =>
                  setTokenForm({ ...tokenForm, expiresIn: event.target.value })
                }
              >
                <option value="30">{t("settings.tokenExpiry30")}</option>
                <option value="90">{t("settings.tokenExpiry90")}</option>
                <option value="365">{t("settings.tokenExpiry365")}</option>
                <option value="never">{t("settings.tokenExpiryNever")}</option>
              </Select>
            </div>
            <div className="flex items-center gap-3 lg:col-span-4">
              <Button type="submit" disabled={createToken.isPending}>
                {t(createToken.isPending ? "settings.tokenCreating" : "settings.tokenCreate")}
              </Button>
              {tokenError ? (
                <span className="text-sm text-danger">{t("common.error")}</span>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card
        className="animate-fade-in-up border-danger/40"
        style={{ animationDelay: "250ms" }}
      >
        <CardHeader>
          <CardTitle className="text-danger">{t("settings.dangerZone")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">{t("settings.dangerZoneHint")}</p>

          <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium">{t("settings.exportFirst")}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("settings.exportFirstHint")}
              </p>
            </div>
            <Link href="/account?tab=data" className="shrink-0">
              <Button type="button" variant="outline">
                <Download className="h-4 w-4" />
                {t("settings.exportGoToData")}
              </Button>
            </Link>
          </div>

          <form
            className="flex flex-col gap-3 rounded-lg border border-danger/40 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              setDeleteError(null);
              deleteAccount.mutate();
            }}
          >
            <div>
              <div className="text-sm font-medium">{t("settings.deleteAccount")}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("settings.deleteAccountHint")}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="mb-1.5 block">
                  {t("settings.deleteAccountConfirm", { username: user?.username ?? "" })}
                </Label>
                <Input
                  autoComplete="off"
                  value={confirmUsername}
                  onChange={(event) => setConfirmUsername(event.target.value)}
                  required
                />
              </div>
              <div>
                <Label className="mb-1.5 block">{t("settings.currentPassword")}</Label>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                variant="danger"
                disabled={
                  deleteAccount.isPending ||
                  !deletePassword ||
                  confirmUsername !== (user?.username ?? "")
                }
              >
                {t("settings.deleteAccountButton")}
              </Button>
              {deleteError === "password" ? (
                <span className="text-sm text-danger">{t("settings.wrongPassword")}</span>
              ) : null}
              {deleteError === "lastAdmin" ? (
                <span className="text-sm text-danger">{t("settings.deleteAccountLastAdmin")}</span>
              ) : null}
              {deleteError === "failed" ? (
                <span className="text-sm text-danger">{t("common.error")}</span>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>
        </>
      ) : null}

      <Dialog
        open={Boolean(createdToken)}
        onClose={() => {
          setCreatedToken(null);
          setCopied(false);
        }}
        title={t("settings.tokenCreatedTitle")}
        variant="responsive"
      >
        <p className="text-sm text-muted-foreground">{t("settings.tokenCreatedHint")}</p>
        <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 select-all break-all font-mono text-xs">
            {createdToken}
          </code>
          <Button type="button" variant="outline" size="sm" onClick={() => void copyToken()}>
            {t(copied ? "settings.tokenCopied" : "settings.tokenCopy")}
          </Button>
        </div>
        <div className="mt-6 flex justify-end">
          <Button
            type="button"
            onClick={() => {
              setCreatedToken(null);
              setCopied(false);
            }}
          >
            {t("common.close")}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(deletingToken)}
        onClose={() => {
          if (!deleteToken.isPending) setDeletingToken(null);
        }}
        title={t("common.confirmDelete")}
        variant="responsive"
      >
        <p className="text-sm text-muted-foreground">{t("settings.tokenDeleteConfirm")}</p>
        {deleteToken.isError ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t("common.error")}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={deleteToken.isPending}
            onClick={() => setDeletingToken(null)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={deleteToken.isPending}
            onClick={() => {
              if (deletingToken) deleteToken.mutate(deletingToken.id);
            }}
          >
            {t(deleteToken.isPending ? "common.loading" : "common.delete")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
