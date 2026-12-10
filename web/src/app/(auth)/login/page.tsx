"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-store";
import { useI18n } from "@/lib/i18n";
import { usePageTitle } from "@/lib/page-title";

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { t } = useI18n();
  usePageTitle(t("auth.login"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(false);
    try {
      // Login delivers the session as an HttpOnly cookie (spec #4.3); fetch
      // the profile through it and persist only the user record.
      await api.login(username, password);
      const user = await api.me();
      setUser(user);
      router.replace("/dashboard");
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title={t("auth.loginTitle")} subtitle={t("auth.loginHint")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div>
          <Label className="mb-2 block">{t("auth.username")}</Label>
          <Input
            className="h-12 rounded-xl bg-background/55"
            value={username}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>
        <div>
          <Label className="mb-2 block">{t("auth.password")}</Label>
          <Input
            className="h-12 rounded-xl bg-background/55"
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {t("auth.loginFailed")}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={loading}>
          {t("auth.login")}
        </Button>
      </form>
      <p className="mt-6 border-t border-border/70 pt-5 text-sm text-muted-foreground">
        {t("auth.noAccount")}{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          {t("auth.register")}
        </Link>
      </p>
    </AuthShell>
  );
}
