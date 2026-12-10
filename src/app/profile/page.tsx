/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { CheckCircle } from "@untitledui/icons";
import { Alert } from "@/frontend/components/base/alert/alert";
import { Button } from "@/frontend/components/base/buttons/button";
import { SubmitButton } from "@/frontend/components/base/buttons/submit-button";
import { Input } from "@/frontend/components/base/input/input";
import { Label } from "@/frontend/components/base/input/label";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";
import Navbar from "@/frontend/components/navbar";

export const metadata: Metadata = {
  title: "Profile — Social Planner",
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;

  // Read from the database, not the session: the JWT snapshot goes stale as
  // soon as the name is edited here.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, image: true, passwordHash: true },
  });
  if (!user) redirect("/login");

  const [creditsUsed, channelCount, googleLinked] = await Promise.all([
    prisma.post.count({
      where: { userId, status: { in: ["PUBLISHED", "PARTIAL"] } },
    }),
    prisma.channelProfile.count({ where: { userId } }),
    prisma.account
      .count({ where: { userId, provider: "google" } })
      .then((n) => n > 0),
  ]);

  const { saved } = await searchParams;

  async function updateName(formData: FormData) {
    "use server";
    const session = await auth();
    if (!session?.user) redirect("/login");
    const name = String(formData.get("name") ?? "").trim();
    if (name.length === 0 || name.length > 80) redirect("/profile");
    await prisma.user.update({
      where: { id: session.user.id },
      data: { name },
    });
    revalidatePath("/profile");
    redirect("/profile?saved=1");
  }

  const displayName = user.name ?? user.email ?? "Account";

  return (
    <div className="flex min-h-dvh flex-col  bg-black">
      <Navbar
        user={{ name: user.name, email: user.email, image: user.image }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="m-2 flex flex-1 justify-center rounded-xl bg-white p-6">
        <div className="flex w-full max-w-[720px] flex-col gap-4">
          <h1 className="text-lg font-medium text-primary">Profile</h1>

          {saved && (
            <Alert variant="success" className="text-xs">
              Profile updated.
            </Alert>
          )}

          {/* Identity card */}
          <section className="overflow-hidden rounded-xl border border-secondary bg-primary">
            <div className="flex items-center gap-4 bg-gradient-to-b from-bg-secondary to-bg-primary px-5 pb-4 pt-5">
              {user.image ? (
                <img
                  src={user.image}
                  alt=""
                  className="size-14 rounded-xl border border-secondary object-cover"
                />
              ) : (
                <span className="flex size-14 items-center justify-center rounded-xl bg-primary-solid text-xl font-medium text-white">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-base font-medium text-primary">
                  {displayName}
                </span>
                <span className="truncate text-sm text-tertiary">{user.email}</span>
              </div>
            </div>

            <form action={updateName} className="flex flex-col gap-4 px-5 py-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="name" className="text-sm font-medium text-primary">
                  Display name
                </Label>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  maxLength={80}
                  defaultValue={user.name ?? ""}
                  className="max-w-[360px]"
                />
                <p className="text-xs text-quaternary">
                  Shown in the app. Channel posts always use each channel’s own
                  profile name.
                </p>
              </div>
              <div>
                <SubmitButton>Save changes</SubmitButton>
              </div>
            </form>
          </section>

          {/* Sign-in methods */}
          <section className="rounded-xl border border-secondary bg-primary">
            <h2 className="border-b border-secondary px-5 py-3 text-sm font-medium text-primary">Sign-in &amp; security</h2>
            <div className="flex flex-col divide-y divide-border-secondary">
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-sm text-primary">Email</span>
                  <span className="text-xs text-quaternary">{user.email}</span>
                </div>
                <span className="text-xs text-quaternary">
                  Used to sign in — can’t be changed
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-sm text-primary">Password</span>
                  <span className="text-xs text-quaternary">
                    {user.passwordHash
                      ? "A password is set on this account"
                      : "No password set (social sign-in only)"}
                  </span>
                </div>
                <Button color="secondary" size="sm" href="/forgot-password">
                  {user.passwordHash ? "Change password" : "Set password"}
                </Button>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-sm text-primary">Google sign-in</span>
                  <span className="text-xs text-quaternary">
                    {googleLinked
                      ? "Connected — you can sign in with Google"
                      : "Not connected"}
                  </span>
                </div>
                {googleLinked && (
                  <CheckCircle
                    aria-label="Connected"
                    className="size-4 text-fg-success-primary"
                  />
                )}
              </div>
            </div>
          </section>

          {/* Quick stats */}
          <section className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-secondary bg-primary px-5 py-4">
              <p className="text-2xl font-medium text-primary">{channelCount}</p>
              <p className="text-sm text-tertiary">
                Connected channel{channelCount === 1 ? "" : "s"} —{" "}
                <Link href="/channels" className="text-brand-secondary hover:text-brand-secondary">
                  manage
                </Link>
              </p>
            </div>
            <div className="rounded-xl border border-secondary bg-primary px-5 py-4">
              <p className="text-2xl font-medium text-primary">{creditsUsed}</p>
              <p className="text-sm text-tertiary">
                Published post{creditsUsed === 1 ? "" : "s"} —{" "}
                <Link href="/billing" className="text-brand-secondary hover:text-brand-secondary">
                  see usage
                </Link>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
