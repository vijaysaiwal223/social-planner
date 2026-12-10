import { prisma } from "@/server/db";
import { logger } from "@/server/logger";
import { publishPost } from "@/server/services/publish";
import {
  ACCEPTED_ATTACHMENT_TYPES,
  captionLimitFor,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  PROVIDER_LABELS,
} from "@/shared/limits";

const log = logger("posts");

export type TargetKey = { provider: string; providerAccountId: string };
export type SavedAttachment = { name: string; type: string; size: number; url: string };
export type DraftForComposer = {
  id: string;
  title: string;
  caption: string;
  attachments: SavedAttachment[];
  targets: TargetKey[];
};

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
  // Server Actions can be invoked directly; validate the runtime payload too.
  if (
    !input ||
    !["draft", "schedule", "publish"].includes(input.mode) ||
    typeof input.caption !== "string" ||
    typeof input.title !== "string" ||
    !Array.isArray(input.attachments) ||
    !Array.isArray(input.targets) ||
    input.targets.length > 20 ||
    input.targets.some(
      (t) =>
        !t ||
        typeof t.provider !== "string" ||
        typeof t.providerAccountId !== "string" ||
        !Object.hasOwn(PROVIDER_LABELS, t.provider)
    )
  )
    return { ok: false, error: "Invalid post data. Refresh and try again." };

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
  if (caption.length > 10_000 || title.length > 120)
    return reject("The post is too long to save.");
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
  if (
    input.mode !== "draft" &&
    input.attachments.length > 0 &&
    input.targets.some((t) => t.provider !== "instagram")
  )
    return reject(
      "Media posts currently support Instagram only. Select only Instagram or remove the attachment."
    );
  for (const attachment of input.attachments) {
    if (
      !attachment ||
      typeof attachment.name !== "string" ||
      attachment.name.length > 255 ||
      typeof attachment.type !== "string"
    )
      return reject("An attachment is invalid.");
    if (!ACCEPTED_ATTACHMENT_TYPES.includes(attachment.type))
      return reject("Only JPEG images are supported in this MVP.");
    if (
      !Number.isFinite(attachment.size) ||
      attachment.size <= 0 ||
      attachment.size > MAX_ATTACHMENT_BYTES
    )
      return reject("An attachment is too large or invalid.");
    let url: URL;
    try {
      url = new URL(attachment.url ?? "");
    } catch {
      return reject("Upload the attachment before saving this post.");
    }
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".public.blob.vercel-storage.com")
    )
      return reject("Upload the attachment before saving this post.");
  }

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
      input.mode !== "draft" &&
      input.targets.some((t) => t.provider === "instagram") &&
      !input.attachments.some((a) => a.url)
    )
      return reject(
        "Instagram needs a JPEG image — attach one before scheduling or publishing."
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
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.post.updateMany({
        where: { id: input.draftId!, userId, status: "DRAFT" },
        data,
      });
      if (result.count === 0) return false;
      await tx.postTarget.deleteMany({ where: { postId: input.draftId! } });
      if (input.targets.length > 0) {
        await tx.postTarget.createMany({
          data: input.targets.map((t) => ({
            postId: input.draftId!,
            provider: t.provider,
            providerAccountId: t.providerAccountId,
          })),
          skipDuplicates: true,
        });
      }
      return true;
    });
    if (!updated) return reject("That draft is no longer available to edit.");
    postId = input.draftId;
    log.info(`updated draft post=${postId}`);
  } else {
    const created = await prisma.post.create({
      data: {
        ...data,
        userId,
        targets: {
          createMany: {
            data: input.targets.map((t) => ({
              provider: t.provider,
              providerAccountId: t.providerAccountId,
            })),
            skipDuplicates: true,
          },
        },
      },
    });
    postId = created.id;
    log.info(`created post=${postId} status=${data.status}`);
  }

  if (input.mode === "publish") {
    const outcome = await publishPost(postId, true);
    if (!outcome)
      return reject("This post is already being published. Check its status before trying again.");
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

function draftForComposer(draft: {
  id: string;
  title: string | null;
  caption: string;
  attachments: string | null;
  targets: TargetKey[];
}): DraftForComposer {
  let attachments: SavedAttachment[] = [];
  try {
    const parsed: unknown = JSON.parse(draft.attachments ?? "[]");
    if (Array.isArray(parsed)) {
      attachments = parsed.filter(
        (value): value is SavedAttachment =>
          value !== null &&
          typeof value === "object" &&
          typeof value.name === "string" &&
          typeof value.type === "string" &&
          typeof value.size === "number" &&
          typeof value.url === "string"
      );
    }
  } catch {
    // Old drafts may contain invalid attachment metadata.
  }
  return {
    id: draft.id,
    title: draft.title ?? "",
    caption: draft.caption,
    attachments,
    targets: draft.targets.map((t) => ({
      provider: t.provider,
      providerAccountId: t.providerAccountId,
    })),
  };
}

export async function getDraftForUser(userId: string, draftId: string) {
  const draft = await prisma.post.findFirst({
    where: { id: draftId, userId, status: "DRAFT" },
    include: { targets: true },
  });
  return draft ? draftForComposer(draft) : null;
}

export async function getLatestDraftForUser(userId: string) {
  const draft = await prisma.post.findFirst({
    where: { userId, status: "DRAFT" },
    orderBy: { updatedAt: "desc" },
    include: { targets: true },
  });
  return draft ? draftForComposer(draft) : null;
}

export async function cancelScheduledPostForUser(userId: string, postId: string) {
  const updated = await prisma.post.updateMany({
    where: { id: postId, userId, status: "SCHEDULED" },
    data: { status: "DRAFT", scheduledAt: null },
  });
  return updated.count === 1
    ? { ok: true as const }
    : { ok: false as const, error: "This post is no longer scheduled." };
}

export async function retryFailedPostForUser(userId: string, postId: string) {
  const post = await prisma.post.findFirst({
    where: {
      id: postId,
      userId,
      status: { in: ["FAILED", "PARTIAL"] },
      targets: { some: { status: "FAILED" } },
    },
    select: { id: true },
  });
  if (!post)
    return { ok: false as const, error: "No failed channels are available to retry." };
  const outcome = await publishPost(post.id, false, true);
  if (!outcome)
    return { ok: false as const, error: "This post is already being retried." };
  return { ok: true as const, status: outcome.status, results: outcome.results };
}

export async function deleteDraftForUser(userId: string, draftId: string) {
  const deleted = await prisma.post.deleteMany({
    where: { id: draftId, userId, status: "DRAFT" },
  });
  log.info(`deleted draft=${draftId} count=${deleted.count}`);
  return { ok: true as const };
}
