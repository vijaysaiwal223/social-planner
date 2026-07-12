/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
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
  const session = await auth();
  if (session?.user) redirect("/");
  const { error, email, message } = await searchParams;
  const status = message ? STATUS_MESSAGES[message] : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-[400px] overflow-hidden rounded-xl border border-stroke bg-white">
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-[#dce3ff] to-white px-6 pb-2 pt-8">
          <img src="/icons/header-compose.svg" alt="" className="size-10" />
          <h1 className="text-lg font-medium text-ink">Social Planner</h1>
        </div>

        <div className="flex flex-col gap-4 px-6 pb-8 pt-2">
          <p className="text-center text-sm text-sub">
            Sign in to plan, compose and schedule your social media posts.
          </p>

          {error && (
            <p className="rounded-md border border-[#f8c9c9] bg-[#fdf2f2] px-3 py-2 text-center text-xs text-[#df1c41]">
              {ERROR_MESSAGES[error] ??
                "Sign-in failed. Check the provider configuration and try again."}
            </p>
          )}
          {status && (
            <p className="rounded-md border border-[#c8e9d3] bg-[#f0faf3] px-3 py-2 text-center text-xs text-[#1a7f43]">
              {status}
            </p>
          )}

          <AuthForm
            signInAction={signInWithPassword}
            createAccountAction={createAccount}
            defaultEmail={email}
            minPasswordLength={MIN_PASSWORD_LENGTH}
            maxPasswordLength={MAX_PASSWORD_LENGTH}
          />

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-stroke" />
            <span className="text-xs text-soft">or</span>
            <span className="h-px flex-1 bg-stroke" />
          </div>

          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="flex h-10 w-full items-center justify-center gap-3 rounded-lg bg-white text-sm font-medium text-ink shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak"
            >
              <GoogleIcon />
              Continue with Google
            </button>
          </form>

          <p className="text-center text-xs text-soft">
            Social channels (LinkedIn, X, Facebook, Instagram) are connected
            from inside the app after you sign in.
          </p>
        </div>
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
