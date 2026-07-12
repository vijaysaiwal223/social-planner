import { prisma } from "@/server/db";
import { logger } from "@/server/logger";
import { publishPost } from "@/server/services/publish";
import {
  captionLimitFor,
  MAX_ATTACHMENTS,
  PROVIDER_LABELS,
} from "@/shared/limits";

const log = logger("posts");

export type TargetKey = { provider: string; providerAccountId: string };

export type SavePostInput = {
  draftId?: string | null;
  title: string;
  caption: string;
  // url points at the uploaded copy in Blob storage (absent on old drafts).
  attachments: { name: string; type: string; size: number; url?: string }[];
  targets: TargetKey[];
  mode: "draft" | "schedule" | "publish";
  scheduledAt?: string | null; // ISO string
};

export type SavePostResult =
  | {
      ok: true;
      postId: string;
      status: string;
      results?: { provider: string; ok: boolean; error?: string }[];
    }
  | { ok: false; error: string };

export async function savePostForUser(
  userId: string,
  input: SavePostInput
): Promise<SavePostResult> {
  const caption = input.caption.trim();
  const title = input.title.trim();
  log.info(`savePost mode=${input.mode} user=${userId}`, {
    targets: input.targets,
    captionLength: caption.length,
    attachments: input.attachments.length,
    draftId: input.draftId ?? null,
  });

  const reject = (error: string): SavePostResult => {
    log.warn(`savePost rejected: ${error}`);
    return { ok: false, error };
  };

  // --- validation ---
  if (input.mode === "draft") {
    if (!caption && !title && input.attachments.length === 0)
      return reject("Nothing to save — write something first.");
  } else {
    if (input.targets.length === 0)
      return reject("Select at least one channel to post to.");
    if (!caption) return reject("Write a caption before publishing.");
  }
  if (input.attachments.length > MAX_ATTACHMENTS)
    return reject(`Maximum ${MAX_ATTACHMENTS} attachments.`);

  // Every target must be a channel this user actually connected.
  if (input.targets.length > 0) {
    const channels = await prisma.channelProfile.findMany({
      where: { userId, provider: { in: input.targets.map((t) => t.provider) } },
      select: { provider: true, providerAccountId: true },
    });
    const owned = new Set(
      channels.map((c) => `${c.provider}:${c.providerAccountId}`)
    );
    for (const t of input.targets) {
      if (!owned.has(`${t.provider}:${t.providerAccountId}`))
        return reject("One of the selected channels is no longer connected.");
    }
    // Instagram only publishes media posts — catch it here rather than
    // letting the publish step fail later.
    if (
      input.targets.some((t) => t.provider === "instagram") &&
      !input.attachments.some((a) => a.url)
    )
      return reject(
        "Instagram needs an image or video — attach one before scheduling or publishing."
      );
    // Per-platform caption limits.
    const limit = captionLimitFor(input.targets.map((t) => t.provider));
    if (caption.length > limit) {
      const tightest = input.targets
        .map((t) => t.provider)
        .sort((a, b) => captionLimitFor([a]) - captionLimitFor([b]))[0];
      return reject(
        `Caption is ${caption.length} characters — over the ${limit} limit for ${PROVIDER_LABELS[tightest] ?? tightest}.`
      );
    }
  }

  let scheduledAt: Date | null = null;
  if (input.mode === "schedule") {
    if (!input.scheduledAt) return reject("Pick a date and time to schedule.");
    scheduledAt = new Date(input.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()))
      return reject("That date is not valid.");
    if (scheduledAt.getTime() < Date.now() + 60_000)
      return reject("Schedule time must be at least a minute in the future.");
  }

  // --- persist ---
  const data = {
    title: title || null,
    caption,
    attachments:
      input.attachments.length > 0 ? JSON.stringify(input.attachments) : null,
    status:
      input.mode === "schedule" ? ("SCHEDULED" as const) : ("DRAFT" as const),
    scheduledAt,
  };

  let postId: string;
  if (input.draftId) {
    const existing = await prisma.post.findFirst({
      where: { id: input.draftId, userId },
    });
    if (!existing) return reject("That draft no longer exists.");
    if (existing.status !== "DRAFT") return reject("Only drafts can be edited.");
    await prisma.postTarget.deleteMany({ where: { postId: existing.id } });
    await prisma.post.update({ where: { id: existing.id }, data });
    postId = existing.id;
    log.info(`updated draft post=${postId}`);
  } else {
    const created = await prisma.post.create({ data: { ...data, userId } });
    postId = created.id;
    log.info(`created post=${postId} status=${data.status}`);
  }

  if (input.targets.length > 0) {
    await prisma.postTarget.createMany({
      data: input.targets.map((t) => ({
        postId,
        provider: t.provider,
        providerAccountId: t.providerAccountId,
      })),
      skipDuplicates: true,
    });
  }

  if (input.mode === "publish") {
    const outcome = await publishPost(postId);
    log.info(`publish outcome post=${postId} status=${outcome?.status}`, outcome?.results);
    return {
      ok: true,
      postId,
      status: outcome?.status ?? "FAILED",
      results: outcome?.results,
    };
  }

  return {
    ok: true,
    postId,
    status: input.mode === "schedule" ? "SCHEDULED" : "DRAFT",
  };
}

export async function getLatestDraftForUser(userId: string) {
  const draft = await prisma.post.findFirst({
    where: { userId, status: "DRAFT" },
    orderBy: { updatedAt: "desc" },
    include: { targets: true },
  });
  if (!draft) return null;
  return {
    id: draft.id,
    title: draft.title ?? "",
    caption: draft.caption,
    targets: draft.targets.map((t) => ({
      provider: t.provider,
      providerAccountId: t.providerAccountId,
    })),
  };
}

export async function deleteDraftForUser(userId: string, draftId: string) {
  const deleted = await prisma.post.deleteMany({
    where: { id: draftId, userId, status: "DRAFT" },
  });
  log.info(`deleted draft=${draftId} count=${deleted.count}`);
  return { ok: true as const };
}
