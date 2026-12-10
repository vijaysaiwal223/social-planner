import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth, signOut, CHANNEL_PROVIDERS } from "@/server/auth";
import { prisma } from "@/server/db";
import { getDraftForUser } from "@/server/services/posts";
import { PROVIDER_LABELS } from "@/shared/limits";
import Composer from "@/frontend/components/composer";
import ConnectToast from "@/frontend/components/connect-toast";
import Navbar from "@/frontend/components/navbar";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ draftId?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { draftId } = await searchParams;
  const { name, email, image } = session.user;

  const creditsUsed = await prisma.post.count({
    where: {
      userId: session.user.id,
      status: { in: ["PUBLISHED", "PARTIAL"] },
    },
  });

  // Connected channels: profile snapshots (name/handle/avatar) captured at
  // OAuth time. For Facebook these are the user's Pages; for LinkedIn/X the
  // authorized profile itself.
  const channelProfiles = await prisma.channelProfile.findMany({
    where: {
      userId: session.user.id,
      provider: { in: [...CHANNEL_PROVIDERS] },
    },
    orderBy: { createdAt: "asc" },
    select: {
      provider: true,
      providerAccountId: true,
      name: true,
      handle: true,
      image: true,
    },
  });
  const profiles = channelProfiles.map((p) => ({
    provider: p.provider,
    providerAccountId: p.providerAccountId,
    name: p.name ?? PROVIDER_LABELS[p.provider] ?? p.provider,
    handle: p.handle,
    image: p.image,
  }));
  const initialDraft = draftId
    ? await getDraftForUser(session.user.id, draftId)
    : null;

  return (
    <div className="flex min-h-dvh flex-col  bg-black">
      <Navbar
        user={{ name: name ?? null, email: email ?? null, image: image ?? null }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="flex flex-1 p-2">
        <section className="flex min-w-0 flex-1 items-center justify-center rounded-xl bg-white px-4 py-8">
          <Composer profiles={profiles} initialDraft={initialDraft} />
        </section>
      </main>
      <Suspense fallback={null}>
        <ConnectToast />
      </Suspense>
    </div>
  );
}
