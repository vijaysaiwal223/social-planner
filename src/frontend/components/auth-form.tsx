"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Input } from "@/frontend/components/base/input/input";
import { SubmitButton } from "@/frontend/components/base/buttons/submit-button";

/**
 * Email/password form for the login page. Client component so the submit
 * buttons can show a pending state — registration hashes with bcrypt and may
 * wake a cold database, which takes several seconds.
 */
export default function AuthForm({
  signInAction,
  createAccountAction,
  defaultEmail,
  minPasswordLength,
  maxPasswordLength,
}: {
  signInAction: (formData: FormData) => Promise<void>;
  createAccountAction: (formData: FormData) => Promise<void>;
  defaultEmail?: string;
  minPasswordLength: number;
  maxPasswordLength: number;
}) {
  const [submitted, setSubmitted] = useState<"signin" | "create" | null>(null);

  return (
    <form className="flex flex-col gap-3">
      <Input
        type="email"
        name="email"
        defaultValue={defaultEmail}
        placeholder="Email"
        autoComplete="email"
        aria-label="Email"
      />
      <Input
        type="password"
        name="password"
        minLength={minPasswordLength}
        maxLength={maxPasswordLength}
        placeholder="Password"
        autoComplete="current-password"
        aria-label="Password"
      />
      <PendingSubmit
        formAction={signInAction}
        onClick={() => setSubmitted("signin")}
        pendingLabel="Signing in…"
        color="primary"
        showSpinnerWhen={submitted === "signin"}
      >
        Sign in
      </PendingSubmit>
      <PendingSubmit
        formAction={createAccountAction}
        onClick={() => setSubmitted("create")}
        pendingLabel="Creating account…"
        color="secondary"
        showSpinnerWhen={submitted === "create"}
      >
        Create account
      </PendingSubmit>
      <Link
        href="/forgot-password"
        className="text-center text-xs text-tertiary underline-offset-2 hover:underline"
      >
        Forgot password?
      </Link>
    </form>
  );
}

function PendingSubmit({
  formAction,
  onClick,
  pendingLabel,
  color,
  showSpinnerWhen,
  children,
}: {
  formAction: (formData: FormData) => Promise<void>;
  onClick: () => void;
  pendingLabel: string;
  color: "primary" | "secondary";
  showSpinnerWhen: boolean;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  const active = pending && showSpinnerWhen;
  return (
    <SubmitButton
      formAction={formAction}
      onClick={onClick}
      disabled={pending}
      isLoading={active}
      color={color}
      className="w-full"
    >
      {active ? pendingLabel : children}
    </SubmitButton>
  );
}
