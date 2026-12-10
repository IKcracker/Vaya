"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole, XCircle } from "lucide-react";

import {
  AdminAuthShell,
  AuthBackLink,
  AuthCardHeading,
  Notice,
  passwordToggleClass,
} from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reason = searchParams.get("reason");
  const reset = searchParams.get("reset");
  const requestedNext = searchParams.get("next");
  const next =
    requestedNext && requestedNext.startsWith("/admin")
      ? requestedNext
      : "/admin";

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");

    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(payload?.error ?? "Unable to sign in");
        return;
      }

      router.replace(next);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AdminAuthShell>
      <AuthBackLink href="/" className="lg:hidden">
        Back to Vaya
      </AuthBackLink>

      <AuthCardHeading
        icon={LockKeyhole}
        title="Admin sign in"
        description="Use an account with Vaya admin access."
      />

      {reset === "success" ? (
        <Notice tone="success" icon={CheckCircle2} className="mt-5">
          Your password has been set. You can sign in now.
        </Notice>
      ) : null}

      {reason === "forbidden" ? (
        <Notice tone="warning" icon={AlertTriangle} className="mt-5">
          Your account is signed in but does not have admin access.
        </Notice>
      ) : null}

      {reason === "unconfigured" ? (
        <Notice tone="danger" icon={XCircle} className="mt-5">
          Neon Auth is not configured for this environment yet.
        </Notice>
      ) : null}

      {error ? (
        <Notice tone="danger" icon={XCircle} className="mt-5">
          {error}
        </Notice>
      ) : null}

      <form className="mt-7 space-y-5" onSubmit={signIn}>
        <div className="space-y-2">
          <Label htmlFor="admin-email">Email</Label>
          <Input
            id="admin-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="admin@vaya.co.za"
            className="h-12 px-4"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="admin-password">Password</Label>
          <div className="relative">
            <Input
              id="admin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="h-12 px-4 pr-12"
              minLength={8}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((show) => !show)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className={passwordToggleClass}>
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <Link
            href="/admin/forgot-password"
            className="text-[13px] font-bold text-olive underline-offset-4 transition-colors hover:text-olive-dark hover:underline">
            Forgot or need to set your password?
          </Link>
        </div>

        <Button type="submit" size="lg" className="h-12 w-full" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in to Admin CRM"}
          {submitting ? null : <ArrowRight data-icon="inline-end" />}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs leading-5 text-muted">
        Access is restricted to approved Vaya administrators.
      </p>
    </AdminAuthShell>
  );
}
