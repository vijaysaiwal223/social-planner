import { prisma } from "@/server/db";
import { logger } from "@/server/logger";

const log = logger("channels");

export type DisconnectResult = { ok: true } | { ok: false; error: string };

/** Connected channels with everything the manage screen shows. */
export async function listChannelsForUser(userId: string) {
  return prisma.channelProfile.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      provider: true,
      providerAccountId: true,
      name: true,
      handle: true,
      image: true,
      createdAt: true,
    },
  });
}

/**
 * Remove a connected channel. Deletes the profile snapshot and, when the
 * channel owns its OAuth tokens (everything except Facebook Pages, whose
 * token lives on the profile itself), the stored Account tokens too.
 */
export async function disconnectChannelForUser(
  userId: string,
  provider: string,
  providerAccountId: string
): Promise<DisconnectResult> {
  const profile = await prisma.channelProfile.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
  });
  if (!profile || profile.userId !== userId)
    return { ok: false, error: "That channel is no longer connected." };

  await prisma.channelProfile.delete({ where: { id: profile.id } });

  if (provider === "facebook") {
    // Pages share one Facebook login; drop its tokens once no Pages remain.
    const pagesLeft = await prisma.channelProfile.count({
      where: { userId, provider: "facebook" },
    });
    if (pagesLeft === 0)
      await prisma.account.deleteMany({
        where: { userId, provider: "facebook" },
      });
  } else {
    await prisma.account.deleteMany({
      where: { userId, provider, providerAccountId },
    });
  }

  log.info(`disconnected ${provider}:${providerAccountId} user=${userId}`);
  return { ok: true };
}
