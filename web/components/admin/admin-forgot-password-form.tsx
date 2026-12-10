"use client";

import { FormEvent, useState } from "react";
import { CheckCircle2, Mail, Send, XCircle } from "lucide-react";

import {
  AdminAuthShell,
  AuthBackLink,
  AuthCardHeading,
  Notice,
} from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminForgotPasswordForm() {
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(null);
    setError(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") || "").trim();

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(payload?.error ?? "Unable to send reset email");
        return;
      }

      setMessage(
        payload?.message ??
          "If an account exists for that email, a password reset link has been sent."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AdminAuthShell>
      <AuthBackLink href="/admin/login">Back to sign in</AuthBackLink>

      <AuthCardHeading
        icon={Mail}
        title="Set or reset your password"
        description="Enter the admin email you created in Neon Auth. We’ll send a secure password setup link."
      />

      {message ? (
        <Notice tone="success" icon={CheckCircle2} className="mt-5">
          {message}
        </Notice>
      ) : null}

      {error ? (
        <Notice tone="danger" icon={XCircle} className="mt-5">
          {error}
        </Notice>
      ) : null}

      <form className="mt-7 space-y-5" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="reset-email">Admin email</Label>
          <Input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="admin@vaya.co.za"
            className="h-12 px-4"
            required
          />
        </div>

        <Button type="submit" size="lg" className="h-12 w-full" disabled={submitting}>
          <Send />
          {submitting ? "Sending..." : "Send password setup link"}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs leading-5 text-muted">
        For security, the same confirmation message is shown whether or not the email exists.
      </p>
    </AdminAuthShell>
  );
}
