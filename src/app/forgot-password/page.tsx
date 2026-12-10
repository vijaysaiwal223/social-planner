/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createPasswordResetToken } from "@/server/services/credentials";
import { logger } from "@/server/logger";
import PendingButton from "@/frontend/components/pending-button";
import { Input } from "@/frontend/components/base/input/input";

const log = logger("password-reset");

export const metadata: Metadata = {
  title: "Forgot password — Social Planner",
};

async function requestReset(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "");
  try {
    const result = await createPasswordResetToken(email);
    if (result) {
      // No email service is configured, so the link is delivered through the
      // server log. Single-user deployment: the operator is the user.
      log.info(
        `password reset link for ${result.email}: ${result.resetUrl}`
      );
    }
  } catch (err) {
    log.error("reset token creation failed", err);
    redirect("/forgot-password?error=1");
  }
  // Same destination whether or not the account exists — no enumeration.
  redirect("/forgot-password?sent=1");
}

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-secondary p-6">
      <div className="w-full max-w-[400px] overflow-hidden rounded-xl border border-secondary bg-primary">
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-bg-secondary to-bg-primary px-6 pb-2 pt-8">
          <img src="/icons/header-compose.svg" alt="" className="size-10" />
          <h1 className="text-lg font-medium text-primary">Reset your password</h1>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-8 pt-2">
          {sent ? (
            <>
              <p className="rounded-md border border-secondary bg-success-primary px-3 py-2 text-center text-xs text-success-primary">
                If an account exists for that email, a reset link has been
                generated. It expires in 1 hour.
              </p>
              <p className="text-center text-xs text-quaternary">
                No email service is configured yet, so the link is printed in
                the server logs (the terminal running the app, or{" "}
                <code>logs/app.log</code>).
              </p>
            </>
          ) : (
            <p className="text-center text-sm text-tertiary">
              Enter your account email and we&apos;ll generate a reset link.
            </p>
          )}

          {error && (
            <p className="rounded-md border border-error bg-error-primary px-3 py-2 text-center text-xs text-error-primary">
              We couldn&apos;t reach the server. Wait a moment and try again.
            </p>
          )}

          {!sent && (
            <form action={requestReset} className="flex flex-col gap-3">
              <Input
                type="email"
                name="email"
                isRequired
                placeholder="Email"
                autoComplete="email"
              />
              <PendingButton pendingLabel="Generating link…">
                Send reset link
              </PendingButton>
            </form>
          )}

          <Link
            href="/login"
            className="text-center text-xs text-tertiary underline-offset-2 hover:underline"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
