import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";
import {
  disconnectChannelForUser,
  listChannelsForUser,
} from "@/server/services/channels";
import Navbar from "@/frontend/components/navbar";
import ChannelManager from "@/frontend/components/channel-manager";
import ConnectToast from "@/frontend/components/connect-toast";

export const metadata: Metadata = {
  title: "Manage channels — Social Planner",
};

export default async function ChannelsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;
  const { name, email, image } = session.user;

  const [creditsUsed, channels] = await Promise.all([
    prisma.post.count({
      where: { userId, status: { in: ["PUBLISHED", "PARTIAL"] } },
    }),
    listChannelsForUser(userId),
  ]);

  async function disconnectChannel(provider: string, providerAccountId: string) {
    "use server";
    const session = await auth();
    if (!session?.user)
      return { ok: false as const, error: "You are signed out — sign in again." };
    const result = await disconnectChannelForUser(
      session.user.id,
      provider,
      providerAccountId
    );
    revalidatePath("/channels");
    revalidatePath("/");
    return result;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa]">
      <Navbar
        user={{ name: name ?? null, email: email ?? null, image: image ?? null }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="flex flex-1 justify-center p-6">
        <div className="flex w-full max-w-[720px] flex-col gap-4">
          <h1 className="text-lg font-medium text-ink">Manage channels</h1>
          <ChannelManager
            channels={channels.map((c) => ({
              provider: c.provider,
              providerAccountId: c.providerAccountId,
              name: c.name,
              handle: c.handle,
              image: c.image,
              connectedAt: c.createdAt.toISOString(),
            }))}
            disconnectAction={disconnectChannel}
          />
        </div>
      </main>
      <Suspense fallback={null}>
        <ConnectToast />
      </Suspense>
    </div>
  );
}
