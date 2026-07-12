"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";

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
      <input
        type="email"
        name="email"
        required
        defaultValue={defaultEmail}
        placeholder="Email"
        autoComplete="email"
        className="h-10 w-full rounded-lg border border-stroke px-3 text-sm text-ink placeholder:text-soft focus:outline-none focus:ring-2 focus:ring-[#dce3ff]"
      />
      <input
        type="password"
        name="password"
        required
        minLength={minPasswordLength}
        maxLength={maxPasswordLength}
        placeholder="Password"
        autoComplete="current-password"
        className="h-10 w-full rounded-lg border border-stroke px-3 text-sm text-ink placeholder:text-soft focus:outline-none focus:ring-2 focus:ring-[#dce3ff]"
      />
      <SubmitButton
        formAction={signInAction}
        onClick={() => setSubmitted("signin")}
        pendingLabel="Signing in…"
        className="bg-ink text-white hover:opacity-90"
        showSpinnerWhen={submitted === "signin"}
      >
        Sign in
      </SubmitButton>
      <SubmitButton
        formAction={createAccountAction}
        onClick={() => setSubmitted("create")}
        pendingLabel="Creating account…"
        className="bg-white text-ink shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak"
        showSpinnerWhen={submitted === "create"}
      >
        Create account
      </SubmitButton>
      <Link
        href="/forgot-password"
        className="text-center text-xs text-sub underline-offset-2 hover:underline"
      >
        Forgot password?
      </Link>
    </form>
  );
}

function SubmitButton({
  formAction,
  onClick,
  pendingLabel,
  className,
  showSpinnerWhen,
  children,
}: {
  formAction: (formData: FormData) => Promise<void>;
  onClick: () => void;
  pendingLabel: string;
  className: string;
  showSpinnerWhen: boolean;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  const active = pending && showSpinnerWhen;
  return (
    <button
      type="submit"
      formAction={formAction}
      onClick={onClick}
      disabled={pending}
      className={`flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {active && <Spinner />}
      {active ? pendingLabel : children}
    </button>
  );
}

export function Spinner() {
  return (
    <svg className="size-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="4"
      />
      <path
        d="M22 12a10 10 0 0 0-10-10"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}
