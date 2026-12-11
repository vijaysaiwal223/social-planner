import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Navbar from "@/frontend/components/navbar";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";
import { PROVIDER_LABELS } from "@/shared/limits";

export const metadata: Metadata = { title: "Content Panel — Social Planner" };

export default async function ContentPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;
  const posts = await prisma.post.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      caption: true,
      title: true,
      status: true,
      scheduledAt: true,
      updatedAt: true,
      targets: { select: { provider: true } },
    },
  });
  const published = await prisma.post.count({
    where: { userId, status: { in: ["PUBLISHED", "PARTIAL"] } },
  });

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
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-medium text-primary">Content Panel</h1>
              <p className="mt-1 text-sm text-tertiary">Your latest drafts, scheduled posts, and published content.</p>
            </div>
            <Link href="/" className="rounded-lg bg-[#18181b] px-4 py-2 text-sm font-medium text-white hover:bg-[#3f3f46]">Create post</Link>
          </div>
          {posts.length === 0 ? (
            <div className="rounded-xl border border-secondary p-8 text-center">
              <p className="text-base font-medium text-primary">No content yet</p>
              <p className="mt-1 text-sm text-tertiary">Create a post to see it here.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-secondary">
              {posts.map((post) => (
                <article key={post.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-secondary p-4 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-primary">{post.title?.trim() || post.caption.trim() || "Untitled post"}</p>
                    <p className="mt-1 text-xs text-tertiary">
                      {post.targets.map((target) => PROVIDER_LABELS[target.provider] ?? target.provider).join(", ") || "No channels"}
                      {" · "}{post.scheduledAt ? `Scheduled ${post.scheduledAt.toLocaleString()}` : `Updated ${post.updatedAt.toLocaleString()}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-[#f4f4f5] px-2.5 py-1 text-xs font-medium capitalize text-[#52525b]">{post.status.toLowerCase()}</span>
                    {post.status === "DRAFT" ? <Link href={`/?draftId=${post.id}`} className="text-sm font-medium text-[#18181b] underline underline-offset-2">Edit</Link> : <Link href="/calendar" className="text-sm font-medium text-[#18181b] underline underline-offset-2">View</Link>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
