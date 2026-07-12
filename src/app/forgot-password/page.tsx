/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createPasswordResetToken } from "@/server/services/credentials";
import { logger } from "@/server/logger";
import PendingButton from "@/frontend/components/pending-button";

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
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-[400px] overflow-hidden rounded-xl border border-stroke bg-white">
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-[#dce3ff] to-white px-6 pb-2 pt-8">
          <img src="/icons/header-compose.svg" alt="" className="size-10" />
          <h1 className="text-lg font-medium text-ink">Reset your password</h1>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-8 pt-2">
          {sent ? (
            <>
              <p className="rounded-md border border-[#c8e9d3] bg-[#f0faf3] px-3 py-2 text-center text-xs text-[#1a7f43]">
                If an account exists for that email, a reset link has been
                generated. It expires in 1 hour.
              </p>
              <p className="text-center text-xs text-soft">
                No email service is configured yet, so the link is printed in
                the server logs (the terminal running the app, or{" "}
                <code>logs/app.log</code>).
              </p>
            </>
          ) : (
            <p className="text-center text-sm text-sub">
              Enter your account email and we&apos;ll generate a reset link.
            </p>
          )}

          {error && (
            <p className="rounded-md border border-[#f8c9c9] bg-[#fdf2f2] px-3 py-2 text-center text-xs text-[#df1c41]">
              We couldn&apos;t reach the server. Wait a moment and try again.
            </p>
          )}

          {!sent && (
            <form action={requestReset} className="flex flex-col gap-3">
              <input
                type="email"
                name="email"
                required
                placeholder="Email"
                autoComplete="email"
                className="h-10 w-full rounded-lg border border-stroke px-3 text-sm text-ink placeholder:text-soft focus:outline-none focus:ring-2 focus:ring-[#dce3ff]"
              />
              <PendingButton pendingLabel="Generating link…">
                Send reset link
              </PendingButton>
            </form>
          )}

          <Link
            href="/login"
            className="text-center text-xs text-sub underline-offset-2 hover:underline"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
