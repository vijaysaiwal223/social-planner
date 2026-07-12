/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  resetPasswordWithToken,
  type ResetResult,
} from "@/server/services/credentials";
import { logger } from "@/server/logger";
import PendingButton from "@/frontend/components/pending-button";

const log = logger("password-reset");

const ERROR_MESSAGES: Record<string, string> = {
  InvalidToken:
    "This reset link is invalid or has expired. Request a new one below.",
  InvalidInput: `Passwords must be at least ${MIN_PASSWORD_LENGTH} characters.`,
  PasswordTooLong: `Passwords can be at most ${MAX_PASSWORD_LENGTH} characters.`,
  PasswordMismatch: "The passwords don't match.",
  ServiceUnavailable: "We couldn't reach the server. Wait a moment and try again.",
};

export const metadata: Metadata = {
  title: "Set a new password — Social Planner",
};

async function submitReset(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "");
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const back: (error: string) => never = (error) => {
    const params = new URLSearchParams({ email, token, error });
    redirect(`/reset-password?${params}`);
  };

  if (password !== confirm) back("PasswordMismatch");

  let result: ResetResult;
  try {
    result = await resetPasswordWithToken(email, token, password);
  } catch (err) {
    log.error("password reset failed", err);
    back("ServiceUnavailable");
  }
  if (!result.ok) back(result.error);
  redirect("/login?message=PasswordReset");
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string; error?: string }>;
}) {
  const { email, token, error } = await searchParams;
  const linkComplete = Boolean(email && token);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-[400px] overflow-hidden rounded-xl border border-stroke bg-white">
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-[#dce3ff] to-white px-6 pb-2 pt-8">
          <img src="/icons/header-compose.svg" alt="" className="size-10" />
          <h1 className="text-lg font-medium text-ink">Set a new password</h1>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-8 pt-2">
          {error && (
            <p className="rounded-md border border-[#f8c9c9] bg-[#fdf2f2] px-3 py-2 text-center text-xs text-[#df1c41]">
              {ERROR_MESSAGES[error] ?? ERROR_MESSAGES.InvalidToken}
            </p>
          )}

          {linkComplete ? (
            <>
              <p className="text-center text-sm text-sub">
                Choose a new password for <strong>{email}</strong>.
              </p>
              <form action={submitReset} className="flex flex-col gap-3">
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="token" value={token} />
                <input
                  type="password"
                  name="password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  placeholder="New password"
                  autoComplete="new-password"
                  className="h-10 w-full rounded-lg border border-stroke px-3 text-sm text-ink placeholder:text-soft focus:outline-none focus:ring-2 focus:ring-[#dce3ff]"
                />
                <input
                  type="password"
                  name="confirm"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  className="h-10 w-full rounded-lg border border-stroke px-3 text-sm text-ink placeholder:text-soft focus:outline-none focus:ring-2 focus:ring-[#dce3ff]"
                />
                <PendingButton pendingLabel="Updating password…">
                  Update password
                </PendingButton>
              </form>
            </>
          ) : (
            <p className="rounded-md border border-[#f8c9c9] bg-[#fdf2f2] px-3 py-2 text-center text-xs text-[#df1c41]">
              This reset link is incomplete. Use the full link from the reset
              email or server log, or request a new one.
            </p>
          )}

          <Link
            href="/forgot-password"
            className="text-center text-xs text-sub underline-offset-2 hover:underline"
          >
            Request a new link
          </Link>
        </div>
      </div>
    </main>
  );
}
