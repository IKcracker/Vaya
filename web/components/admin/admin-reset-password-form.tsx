"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, XCircle } from "lucide-react";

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

export function AdminResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const formData = new FormData(event.currentTarget);
    const newPassword = String(formData.get("newPassword") || "");
    const confirmPassword = String(formData.get("confirmPassword") || "");

    if (!token) {
      setError("This reset link is missing its token.");
      setSubmitting(false);
      return;
    }

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      setSubmitting(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(payload?.error ?? "Unable to reset password");
        return;
      }

      setSuccess(true);

      window.setTimeout(() => {
        router.replace("/admin/login?reset=success");
        router.refresh();
      }, 1200);
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <AdminAuthShell>
        <div className="py-4 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="size-7" />
          </div>
          <p className="eyebrow mt-6 text-olive">Admin console</p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-[1.1] tracking-[-.035em] text-body">
            Password set successfully
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Redirecting you to the admin sign-in page.
          </p>
        </div>
      </AdminAuthShell>
    );
  }

  return (
    <AdminAuthShell>
      <AuthBackLink href="/admin/login">Back to sign in</AuthBackLink>

      <AuthCardHeading
        icon={KeyRound}
        title="Choose your admin password"
        description="Create a password you’ll use to sign in to the Vaya Admin CRM."
      />

      {!token ? (
        <Notice tone="danger" icon={XCircle} className="mt-5">
          This reset link is invalid because the token is missing. Request a new password setup link.
        </Notice>
      ) : null}

      {error ? (
        <Notice tone="danger" icon={XCircle} className="mt-5">
          {error}
        </Notice>
      ) : null}

      <form className="mt-7 space-y-5" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <div className="relative">
            <Input
              id="new-password"
              name="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              className="h-12 px-4 pr-12"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((show) => !show)}
              className={passwordToggleClass}
              aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm password</Label>
          <div className="relative">
            <Input
              id="confirm-password"
              name="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              className="h-12 px-4 pr-12"
              required
            />
            <button
              type="button"
              onClick={() => setShowConfirm((show) => !show)}
              className={passwordToggleClass}
              aria-label={showConfirm ? "Hide password" : "Show password"}>
              {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" size="lg" className="h-12 w-full" disabled={submitting || !token}>
          {submitting ? "Setting password..." : "Set admin password"}
        </Button>
      </form>
    </AdminAuthShell>
  );
}
