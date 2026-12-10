import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Navbar from "@/frontend/components/navbar";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";

export const metadata: Metadata = { title: "Usage — Social Planner" };

export default async function UsagePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;
  const { name, email, image } = session.user;
  const [published, scheduled, failed, channels] = await Promise.all([
    prisma.post.count({ where: { userId, status: { in: ["PUBLISHED", "PARTIAL"] } } }),
    prisma.post.count({ where: { userId, status: "SCHEDULED" } }),
    prisma.post.count({ where: { userId, status: "FAILED" } }),
    prisma.channelProfile.count({ where: { userId } }),
  ]);

  return (
    <div className="flex min-h-dvh flex-col  bg-black">
      <Navbar
        user={{ name: name ?? null, email: email ?? null, image: image ?? null }}
        creditsUsed={published}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="m-2 flex flex-1 justify-center rounded-xl bg-white p-6">
        <div className="flex w-full max-w-[720px] flex-col gap-4">
          <h1 className="text-lg font-medium text-primary">Usage</h1>
          <section className="rounded-xl border border-secondary bg-primary p-5">
            <h2 className="text-base font-medium text-primary">Your activity</h2>
            <p className="mt-1 text-sm text-tertiary">
              Posting is available without an in-app plan or credit limit. Social platforms may apply their own API limits and charges.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat value={published} label="Published or partial" />
              <Stat value={scheduled} label="Scheduled" />
              <Stat value={failed} label="Failed" />
              <Stat value={channels} label="Channels" />
            </div>
          </section>
          <p className="text-sm text-tertiary">
            Review scheduled and failed posts in the <Link href="/calendar" className="text-brand-secondary hover:underline">calendar</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg bg-secondary p-3">
      <p className="text-2xl font-medium text-primary">{value}</p>
      <p className="text-xs text-tertiary">{label}</p>
    </div>
  );
}
