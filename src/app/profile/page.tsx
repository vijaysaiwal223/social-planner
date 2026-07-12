/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { CheckCircleSolid } from "@medusajs/icons";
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
    <div className="flex min-h-screen flex-col bg-[#fafafa]">
      <Navbar
        user={{ name: user.name, email: user.email, image: user.image }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="flex flex-1 justify-center p-6">
        <div className="flex w-full max-w-[720px] flex-col gap-4">
          <h1 className="text-lg font-medium text-ink">Profile</h1>

          {saved && (
            <p className="rounded-md border border-[#b8e5d2] bg-[#effaf6] px-3 py-2 text-xs text-[#176448]">
              Profile updated.
            </p>
          )}

          {/* Identity card */}
          <section className="overflow-hidden rounded-xl border border-stroke bg-white">
            <div className="flex items-center gap-4 bg-gradient-to-b from-[#dce3ff] to-white px-5 pb-4 pt-5">
              {user.image ? (
                <img
                  src={user.image}
                  alt=""
                  className="size-14 rounded-xl border border-[#18181b]/10 object-cover"
                />
              ) : (
                <span className="flex size-14 items-center justify-center rounded-xl bg-primary text-xl font-medium text-white">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-base font-medium text-ink">
                  {displayName}
                </span>
                <span className="truncate text-sm text-sub">{user.email}</span>
              </div>
            </div>

            <form action={updateName} className="flex flex-col gap-4 px-5 py-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="name" className="text-sm font-medium text-ink">
                  Display name
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  maxLength={80}
                  defaultValue={user.name ?? ""}
                  className="h-[34px] w-full max-w-[360px] rounded-lg border border-stroke bg-white px-3 text-sm text-ink outline-none placeholder:text-soft focus:border-primary"
                />
                <p className="text-xs text-soft">
                  Shown in the app. Channel posts always use each channel’s own
                  profile name.
                </p>
              </div>
              <div>
                <button
                  type="submit"
                  className="h-8 rounded-md bg-cta px-3 text-sm font-medium text-white hover:bg-[#e06f22]"
                >
                  Save changes
                </button>
              </div>
            </form>
          </section>

          {/* Sign-in methods */}
          <section className="rounded-xl border border-stroke bg-white">
            <h2 className="border-b border-stroke px-5 py-3 text-sm font-medium text-ink">
              Sign-in &amp; security
            </h2>
            <div className="flex flex-col divide-y divide-stroke">
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-sm text-ink">Email</span>
                  <span className="text-xs text-soft">{user.email}</span>
                </div>
                <span className="text-xs text-soft">
                  Used to sign in — can’t be changed
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-sm text-ink">Password</span>
                  <span className="text-xs text-soft">
                    {user.passwordHash
                      ? "A password is set on this account"
                      : "No password set (social sign-in only)"}
                  </span>
                </div>
                <Link
                  href="/forgot-password"
                  className="h-8 rounded-md bg-white px-3 text-sm font-medium leading-8 text-ink shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak"
                >
                  {user.passwordHash ? "Change password" : "Set password"}
                </Link>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-sm text-ink">Google sign-in</span>
                  <span className="text-xs text-soft">
                    {googleLinked
                      ? "Connected — you can sign in with Google"
                      : "Not connected"}
                  </span>
                </div>
                {googleLinked && (
                  <CheckCircleSolid
                    aria-label="Connected"
                    className="size-4 text-[#38c793]"
                  />
                )}
              </div>
            </div>
          </section>

          {/* Quick stats */}
          <section className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-stroke bg-white px-5 py-4">
              <p className="text-2xl font-medium text-ink">{channelCount}</p>
              <p className="text-sm text-sub">
                Connected channel{channelCount === 1 ? "" : "s"} —{" "}
                <Link href="/channels" className="text-primary hover:opacity-80">
                  manage
                </Link>
              </p>
            </div>
            <div className="rounded-xl border border-stroke bg-white px-5 py-4">
              <p className="text-2xl font-medium text-ink">{creditsUsed}</p>
              <p className="text-sm text-sub">
                Published post{creditsUsed === 1 ? "" : "s"} —{" "}
                <Link href="/billing" className="text-primary hover:opacity-80">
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
