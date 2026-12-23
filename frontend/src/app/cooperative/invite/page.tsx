"use client";

import { useCallback, useId, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type InviteRole = "member" | "treasurer" | "admin";

export interface InviteFormValues {
  email: string;
  role: InviteRole;
}

export function validateInvite(values: InviteFormValues): Partial<Record<keyof InviteFormValues, string>> {
  const errors: Partial<Record<keyof InviteFormValues, string>> = {};
  const email = values.email.trim();
  if (!email) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!["member", "treasurer", "admin"].includes(values.role)) {
    errors.role = "Select a valid role.";
  }
  return errors;
}

export default function CooperativeInvitePage() {
  const { token, isAuthenticated, isLoading: authLoading } = useAuth();
  const emailId = useId();
  const roleId = useId();
  const emailErrorId = useId();
  const roleErrorId = useId();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>("member");
  const [errors, setErrors] = useState<Partial<Record<keyof InviteFormValues, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSuccessMessage(null);
      setFailureMessage(null);

      const nextErrors = validateInvite({ email, role });
      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) return;

      if (!token) {
        setFailureMessage("You must be signed in to invite cooperative members.");
        return;
      }

      setSubmitting(true);
      try {
        await api.cooperative.inviteMember(token, { email: email.trim(), role });
        setSuccessMessage(`Invitation sent to ${email.trim()}.`);
        setEmail("");
        setRole("member");
      } catch (err) {
        setFailureMessage(
          err instanceof Error ? err.message : "Unable to send the invitation. Please try again.",
        );
      } finally {
        setSubmitting(false);
      }
    },
    [email, role, token],
  );

  if (authLoading) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <p role="status" aria-live="polite">
          Checking your session…
        </p>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-2xl font-semibold">Invite cooperative members</h1>
        <p role="alert" className="mt-4">
          You need to sign in to invite members to your cooperative.
        </p>
        <Link href="/login" className="mt-4 inline-block underline">
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm">
        <Link href="/cooperative" className="underline">
          Cooperative
        </Link>
        <span aria-hidden="true"> / </span>
        <span>Invite members</span>
      </nav>

      <h1 className="text-2xl font-semibold">Invite cooperative members</h1>
      <p className="mt-2 text-sm">
        Send an invitation to join your cooperative. Invitees receive an email with a link to accept.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor={emailId} className="block text-sm font-medium">
            Email address
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? emailErrorId : undefined}
            className="mt-1 w-full rounded border px-3 py-2"
          />
          {errors.email && (
            <p id={emailErrorId} role="alert" className="mt-1 text-sm text-red-600">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={roleId} className="block text-sm font-medium">
            Role
          </label>
          <select
            id={roleId}
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value as InviteRole)}
            aria-invalid={Boolean(errors.role)}
            aria-describedby={errors.role ? roleErrorId : undefined}
            className="mt-1 w-full rounded border px-3 py-2"
          >
            <option value="member">Member</option>
            <option value="treasurer">Treasurer</option>
            <option value="admin">Admin</option>
          </select>
          {errors.role && (
            <p id={roleErrorId} role="alert" className="mt-1 text-sm text-red-600">
              {errors.role}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {submitting ? "Sending invitation…" : "Send invitation"}
        </button>
      </form>

      {successMessage && (
        <p role="status" aria-live="polite" className="mt-4 text-green-700">
          {successMessage}
        </p>
      )}
      {failureMessage && (
        <p role="alert" className="mt-4 text-red-600">
          {failureMessage}
        </p>
      )}
    </main>
  );
}
