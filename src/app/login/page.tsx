/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { Alert } from "@/frontend/components/base/alert/alert";
import { GoogleIcon } from "@/frontend/components/base/icons/google-icon";
import { SubmitButton } from "@/frontend/components/base/buttons/submit-button";
import { auth, signIn } from "@/server/auth";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  registerWithPassword,
  type RegisterResult,
} from "@/server/services/credentials";
import { logger } from "@/server/logger";
import AuthForm from "@/frontend/components/auth-form";

const log = logger("login");

const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked:
    "That social account is already connected to a different Social Planner user.",
  CredentialsSignin: "Incorrect email or password.",
  EmailInUse:
    "An account with that email already exists. Sign in instead, or reset your password below.",
  EmailInUseOAuth:
    "That email is linked to a Google sign-in. Continue with Google, or use “Forgot password?” to add a password.",
  InvalidInput: `Enter a valid email and a password with at least ${MIN_PASSWORD_LENGTH} characters.`,
  PasswordTooLong: `Passwords can be at most ${MAX_PASSWORD_LENGTH} characters.`,
  ServiceUnavailable:
    "We couldn't reach the server. Wait a moment and try again.",
  CallbackRouteError:
    "We couldn't reach the server. Wait a moment and try again.",
};

const STATUS_MESSAGES: Record<string, string> = {
  PasswordReset: "Password updated. Sign in with your new password.",
};

export const metadata: Metadata = {
  title: "Sign in — Social Planner",
};

/** Redirect back to /login with an error code, keeping the typed email. */
function loginError(code: string, email: string): never {
  const params = new URLSearchParams({ error: code });
  if (email) params.set("email", email);
  redirect(`/login?${params}`);
}

async function signInWithPassword(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "");
  try {
    await signIn("credentials", {
      email,
      password: String(formData.get("password") ?? ""),
      redirectTo: "/",
    });
  } catch (err) {
    // signIn signals success by throwing a redirect — only map auth failures.
    if (err instanceof AuthError) loginError(err.type, email);
    throw err;
  }
}

async function createAccount(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  let result: RegisterResult;
  try {
    result = await registerWithPassword(email, password);
  } catch (err) {
    // Most likely the database is unreachable (e.g. suspended). Fail soft.
    log.error("registration failed", err);
    loginError("ServiceUnavailable", email);
  }
  if (!result.ok) loginError(result.error, email);

  try {
    await signIn("credentials", { email, password, redirectTo: "/" });
  } catch (err) {
    // The account exists at this point; if the automatic sign-in still
    // fails, land on a clean login rather than an unhandled error page.
    if (err instanceof AuthError) loginError(err.type, email);
    throw err;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; email?: string; message?: string }>;
}) {
  const { error, email, message } = await searchParams;
  const session = await auth();
  if (session?.user) {
    if (error === "OAuthAccountNotLinked")
      redirect("/channels?error=OAuthAccountNotLinked");
    redirect("/");
  }
  const status = message ? STATUS_MESSAGES[message] : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center bg-secondary p-6">
      <div className="w-full max-w-[400px] overflow-hidden rounded-xl border border-secondary bg-primary">
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-bg-secondary to-bg-primary px-6 pb-2 pt-8">
          <img src="/icons/header-compose.svg" alt="" className="size-10" />
          <h1 className="text-lg font-medium text-primary">Social Planner</h1>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-8 pt-2">
          <p className="text-center text-sm text-tertiary">
            Sign in to plan, compose and schedule your social media posts.
          </p>

          {error && (
            <Alert variant="error" className="text-center text-xs">
              {ERROR_MESSAGES[error] ??
                "Sign-in failed. Check the provider configuration and try again."}
            </Alert>
          )}
          {status && (
            <Alert variant="success" className="text-center text-xs">
              {status}
            </Alert>
          )}

          <AuthForm
            signInAction={signInWithPassword}
            createAccountAction={createAccount}
            defaultEmail={email}
            minPasswordLength={MIN_PASSWORD_LENGTH}
            maxPasswordLength={MAX_PASSWORD_LENGTH}
          />

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border-secondary" />
            <span className="text-xs text-quaternary">or</span>
            <span className="h-px flex-1 bg-border-secondary" />
          </div>

          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/" });
            }}
          >
            <SubmitButton color="secondary" className="w-full">
              <GoogleIcon className="size-5" />
              Continue with Google
            </SubmitButton>
          </form>

          <p className="text-center text-xs text-quaternary">
            Social channels (LinkedIn, X, Facebook, Instagram) are connected
            from inside the app after you sign in.
          </p>
        </div>
      </div>
    </main>
  );
}
