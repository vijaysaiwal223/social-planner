import { redirect } from "next/navigation";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";
import Navbar from "@/frontend/components/navbar";
import CalendarView from "@/frontend/components/calendar-view";

export default async function CalendarPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { name, email, image } = session.user;

  const creditsUsed = await prisma.post.count({
    where: {
      userId: session.user.id,
      status: { in: ["PUBLISHED", "PARTIAL"] },
    },
  });

  // Everything that occupies a slot on the calendar: scheduled posts plus
  // already-published ones (immediate publishes fall back to createdAt).
  const posts = await prisma.post.findMany({
    where: {
      userId: session.user.id,
      OR: [
        { scheduledAt: { not: null } },
        { status: { in: ["PUBLISHED", "PARTIAL", "PUBLISHING", "FAILED"] } },
      ],
    },
    orderBy: { scheduledAt: "asc" },
    select: {
      id: true,
      title: true,
      caption: true,
      status: true,
      scheduledAt: true,
      createdAt: true,
      targets: {
        select: { provider: true, status: true, error: true, publishedAt: true },
      },
    },
  });

  const calendarPosts = posts.map((p) => ({
    id: p.id,
    label: p.title?.trim() || p.caption.trim() || "Untitled post",
    status: p.status,
    at: (p.scheduledAt ?? p.createdAt).toISOString(),
    targets: p.targets.map((target) => ({
      provider: target.provider,
      status: target.status,
      error: target.error,
      publishedAt: target.publishedAt?.toISOString() ?? null,
    })),
  }));

  return (
    <div className="flex h-dvh flex-col overflow-hidden rounded-2xl bg-black">
      <Navbar
        user={{ name: name ?? null, email: email ?? null, image: image ?? null }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="flex min-h-0 flex-1 p-2">
        <section className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-xl bg-white">
          <CalendarView posts={calendarPosts} />
        </section>
      </main>
    </div>
  );
}
