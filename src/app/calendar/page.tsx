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
        { status: { in: ["PUBLISHED", "PARTIAL", "PUBLISHING"] } },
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
    },
  });

  const calendarPosts = posts.map((p) => ({
    id: p.id,
    label: p.title?.trim() || p.caption.trim() || "Untitled post",
    status: p.status,
    at: (p.scheduledAt ?? p.createdAt).toISOString(),
  }));

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar
        user={{ name: name ?? null, email: email ?? null, image: image ?? null }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="flex-1">
        <CalendarView posts={calendarPosts} />
      </main>
    </div>
  );
}
