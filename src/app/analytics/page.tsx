import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Navbar from "@/frontend/components/navbar";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";
import { PROVIDER_LABELS } from "@/shared/limits";

export const metadata: Metadata = { title: "Analytics — Social Planner" };

export default async function AnalyticsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;
  const postCounts = await prisma.post.groupBy({
    by: ["status"],
    where: { userId },
    _count: { _all: true },
  });
  const channelCounts = await prisma.postTarget.groupBy({
    by: ["provider", "status"],
    where: { post: { userId } },
    _count: { _all: true },
  });
  const count = (status: string) => postCounts.find((item) => item.status === status)?._count._all ?? 0;
  const published = count("PUBLISHED") + count("PARTIAL");
  const channels = [...new Set(channelCounts.map((item) => item.provider))];

  return (
    <div className="flex min-h-dvh flex-col bg-black">
      <Navbar
        user={{ name: session.user.name ?? null, email: session.user.email ?? null, image: session.user.image ?? null }}
        creditsUsed={published}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="m-2 flex flex-1 justify-center rounded-xl bg-white px-4 py-8">
        <div className="w-full max-w-[960px]">
          <h1 className="text-2xl font-medium text-primary">Analytics</h1>
          <p className="mt-1 text-sm text-tertiary">Post and channel results from your Social Planner activity.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Published or partial" value={published} />
            <Stat label="Scheduled" value={count("SCHEDULED")} />
            <Stat label="Drafts" value={count("DRAFT")} />
            <Stat label="Failed" value={count("FAILED")} />
          </div>
          <section className="mt-6 overflow-hidden rounded-xl border border-secondary">
            <div className="border-b border-secondary p-4">
              <h2 className="text-base font-medium text-primary">By channel</h2>
              <p className="mt-1 text-sm text-tertiary">Results count each channel targeted by a post.</p>
            </div>
            {channels.length === 0 ? <p className="p-6 text-sm text-tertiary">No channel activity yet.</p> : channels.map((provider) => (
              <div key={provider} className="flex items-center justify-between gap-3 border-b border-secondary p-4 text-sm last:border-b-0">
                <span className="font-medium text-primary">{PROVIDER_LABELS[provider] ?? provider}</span>
                <span className="text-tertiary">
                  {channelCounts.find((item) => item.provider === provider && item.status === "PUBLISHED")?._count._all ?? 0} published · {channelCounts.find((item) => item.provider === provider && item.status === "FAILED")?._count._all ?? 0} failed
                </span>
              </div>
            ))}
          </section>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-secondary bg-primary p-5"><p className="text-3xl font-medium text-primary">{value}</p><p className="mt-1 text-sm text-tertiary">{label}</p></div>;
}
