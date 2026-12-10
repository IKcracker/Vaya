"use client";
import { useState } from "react";
import { Check, X } from "lucide-react";

import { VayaLogo } from "@/components/admin/admin-ui";

const fieldClass =
  "mt-2 block h-12 w-full rounded-xl border border-transparent bg-field px-4 text-base text-body outline-none transition placeholder:text-faint hover:border-line focus:border-mark focus:bg-surface focus:ring-3 focus:ring-lime/45 disabled:opacity-50";

export function ResetPasswordForm({
  token,
  invalid,
}: {
  token: string;
  invalid: boolean;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const valid =
    !invalid && Boolean(token) && password.length >= 8 && password === confirm;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mobile/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "Unable to update password.");
      setDone(true);
      setPassword("");
      setConfirm("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to update password.",
      );
    } finally {
      setBusy(false);
    }
  }
  const broken = !done && (invalid || !token);
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-5 py-10 text-body">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <VayaLogo tone="light" />
        </div>
        <div className="rounded-3xl border border-line bg-surface px-6 py-8 shadow-[0_18px_44px_rgba(11,11,12,.06)] sm:px-9">
          {done || broken ? (
            <div
              aria-hidden="true"
              className={`mb-5 grid size-14 place-items-center rounded-full ${
                done ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
              }`}>
              {done ? <Check className="size-6" strokeWidth={2.75} /> : <X className="size-6" strokeWidth={2.75} />}
            </div>
          ) : null}
          <h1 className="text-[26px] font-extrabold leading-tight tracking-[-.035em]">
            {done ? "Password updated" : "Set a new password"}
          </h1>
          {done ? (
            <p className="mt-3 text-[15px] leading-7 text-muted">
              Return to the Vaya app and sign in with your new password.
            </p>
          ) : invalid || !token ? (
            <p role="alert" className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold leading-6 text-danger">
              This link is invalid or has expired. Open Vaya and request a new
              password reset link.
            </p>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-5">
              <label className="block text-sm text-body">
                <span className="font-bold">New password</span>
                <input
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  className={fieldClass}
                />
              </label>
              <label className="block text-sm text-body">
                <span className="font-bold">Confirm password</span>
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={busy}
                  className={fieldClass}
                />
              </label>
              <p className="text-sm text-muted">
                Use at least 8 characters. Both passwords must match.
              </p>
              {error ? (
                <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
                  {error}
                </p>
              ) : null}
              <button
                disabled={!valid || busy}
                className="min-h-12 w-full rounded-full bg-lime px-4 py-3 text-[15px] font-bold text-on-lime transition-colors duration-200 hover:bg-lime-pressed disabled:pointer-events-none disabled:opacity-50"
              >
                {busy ? "Updating…" : "Update password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
