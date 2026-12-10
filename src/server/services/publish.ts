import type { Account } from "@prisma/client";
import { prisma } from "@/server/db";
import { logger } from "@/server/logger";
import { META_GRAPH_VERSION } from "@/server/platforms";
import { MAX_ATTACHMENT_BYTES } from "@/shared/limits";

const log = logger("publish");

export type PublishResult = { ok: boolean; error?: string };

const PLATFORM_TIMEOUT_MS = 10_000;

type StoredAttachment = { name?: string; type?: string; size?: number; url?: string };

function imageAttachment(attachments: StoredAttachment[]) {
  const image = attachments[0];
  if (!image) return null;
  if (image.type !== "image/jpeg" || !image.url || (image.size ?? Infinity) > MAX_ATTACHMENT_BYTES)
    throw new Error("Attachment must be a JPEG image under 5 MB.");
  const url = new URL(image.url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".public.blob.vercel-storage.com"))
    throw new Error("Attachment must be stored in the public image store.");
  return image.url;
}

async function imageBytes(attachments: StoredAttachment[]) {
  const url = imageAttachment(attachments);
  if (!url) return null;
  const response = await platformFetch(url);
  if (!response.ok) throw new Error(`Could not load the image (${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_ATTACHMENT_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8)
    throw new Error("Attachment must be a JPEG image under 5 MB.");
  return bytes;
}

function platformFetch(input: string, init?: RequestInit) {
  return fetch(input, { ...init, signal: AbortSignal.timeout(PLATFORM_TIMEOUT_MS) });
}

/** A timed-out function must not leave a post permanently in PUBLISHING. */
export async function failInterruptedPublishes() {
  const staleBefore = new Date(Date.now() - 10 * 60_000);
  const posts = await prisma.post.findMany({
    where: { status: "PUBLISHING", updatedAt: { lt: staleBefore } },
    select: { id: true, targets: { select: { status: true } } },
    take: 25,
  });
  let failed = 0;
  for (const { id, targets } of posts) {
    const marked = await prisma.$transaction(async (tx) => {
      const result = await tx.post.updateMany({
        where: { id, status: "PUBLISHING", updatedAt: { lt: staleBefore } },
        data: {
          status: targets.some((t) => t.status === "PUBLISHED") ? "PARTIAL" : "FAILED",
        },
      });
      if (result.count === 0) return false;
      await tx.postTarget.updateMany({
        where: { postId: id, status: "PENDING" },
        data: {
          status: "FAILED",
          error: "Publishing was interrupted. Check the platform before retrying.",
        },
      });
      return true;
    });
    if (marked) failed++;
  }
  if (failed) log.warn(`marked ${failed} interrupted post(s) as failed`);
  return failed;
}

/** Refresh an expired X (Twitter) OAuth2 token using its refresh token. */
async function refreshTwitterToken(account: Account): Promise<Account | null> {
  if (!account.refresh_token) return null;
  try {
    const basic = Buffer.from(
      `${process.env.AUTH_TWITTER_ID}:${process.env.AUTH_TWITTER_SECRET}`
    ).toString("base64");
    const res = await platformFetch("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basic}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: account.refresh_token,
      }),
    });
    if (!res.ok) return null;
    const tokens = await res.json();
    return prisma.account.update({
      where: { id: account.id },
      data: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token ?? account.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (tokens.expires_in ?? 7200),
      },
    });
  } catch {
    return null;
  }
}

function isExpired(account: Account): boolean {
  return (
    typeof account.expires_at === "number" &&
    account.expires_at * 1000 < Date.now() + 30_000
  );
}

async function publishToTwitter(
  account: Account,
  text: string,
  attachments: StoredAttachment[]
): Promise<PublishResult> {
  let acc = account;
  if (isExpired(acc)) {
    const refreshed = await refreshTwitterToken(acc);
    if (!refreshed)
      return {
        ok: false,
        error: "X access token expired — reconnect the channel.",
      };
    acc = refreshed;
  }
  const media = await imageBytes(attachments);
  let mediaId: string | undefined;
  if (media) {
    const upload = await platformFetch("https://api.x.com/2/media/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${acc.access_token}` },
      body: JSON.stringify({ media: media.toString("base64"), media_category: "tweet_image" }),
    });
    if (!upload.ok)
      return { ok: false, error: `X image upload failed (${upload.status}): ${(await upload.text()).slice(0, 200)}. Reconnect X to grant media.write if needed.` };
    const result = await upload.json();
    mediaId = result.data?.id ?? result.media_id_string;
    if (!mediaId) return { ok: false, error: "X image upload returned no media ID." };
  }
  const res = await platformFetch("https://api.x.com/2/tweets", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${acc.access_token}`,
    },
    body: JSON.stringify({ text, ...(mediaId ? { media: { media_ids: [mediaId] } } : {}) }),
  });
  if (res.ok) return { ok: true };
  const body = await res.text();
  if (res.status === 401)
    return { ok: false, error: "X access token invalid — reconnect the channel." };
  if (res.status === 403)
    return {
      ok: false,
      error:
        "X rejected the post — the app needs 'Read and write' permission in the X developer portal and the channel must be reconnected (tweet.write scope).",
    };
  return { ok: false, error: `X API error ${res.status}: ${body.slice(0, 200)}` };
}

async function publishToLinkedIn(
  account: Account,
  text: string,
  attachments: StoredAttachment[]
): Promise<PublishResult> {
  const bytes = await imageBytes(attachments);
  let imageUrn: string | undefined;
  if (bytes) {
    const init = await platformFetch("https://api.linkedin.com/rest/images?action=initializeUpload", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Restli-Protocol-Version": "2.0.0", "Linkedin-Version": "202608", Authorization: `Bearer ${account.access_token}` },
      body: JSON.stringify({ initializeUploadRequest: { owner: `urn:li:person:${account.providerAccountId}` } }),
    });
    if (!init.ok) return { ok: false, error: `LinkedIn image initialization failed (${init.status}): ${(await init.text()).slice(0, 200)}` };
    const { value } = await init.json();
    imageUrn = value?.image;
    const uploadUrl = value?.uploadUrl;
    if (!imageUrn || !uploadUrl) return { ok: false, error: "LinkedIn did not return an image upload URL." };
    const url = new URL(uploadUrl);
    if (url.protocol !== "https:" || !(url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com")))
      return { ok: false, error: "LinkedIn returned an invalid image upload URL." };
    const upload = await platformFetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg", Authorization: `Bearer ${account.access_token}` },
      body: new Uint8Array(bytes),
    });
    if (!upload.ok) return { ok: false, error: `LinkedIn image upload failed (${upload.status}): ${(await upload.text()).slice(0, 200)}` };
  }
  const res = await platformFetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "Linkedin-Version": "202608",
      Authorization: `Bearer ${account.access_token}`,
    },
    body: JSON.stringify({
      author: `urn:li:person:${account.providerAccountId}`,
      commentary: text,
      visibility: "PUBLIC",
      distribution: {
        feedDistribution: "MAIN_FEED",
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
      ...(imageUrn ? { content: { media: { id: imageUrn } } } : {}),
    }),
  });
  if (res.ok) return { ok: true };
  const body = await res.text();
  if (res.status === 401)
    return {
      ok: false,
      error: "LinkedIn access token expired — reconnect the channel.",
    };
  if (res.status === 403)
    return {
      ok: false,
      error:
        "LinkedIn rejected the post — add the 'Share on LinkedIn' product to your LinkedIn app, then reconnect the channel (w_member_social scope).",
    };
  return {
    ok: false,
    error: `LinkedIn API error ${res.status}: ${body.slice(0, 200)}`,
  };
}

async function publishToFacebookPage(
  pageId: string,
  pageAccessToken: string,
  text: string,
  attachments: StoredAttachment[]
): Promise<PublishResult> {
  const imageUrl = imageAttachment(attachments);
  const res = await platformFetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${pageId}/${imageUrl ? "photos" : "feed"}`,
    {
      method: "POST",
      body: new URLSearchParams(imageUrl
        ? { url: imageUrl, caption: text, published: "true", access_token: pageAccessToken }
        : { message: text, access_token: pageAccessToken }),
    }
  );
  if (res.ok) return { ok: true };
  const body = await res.text();
  if (res.status === 401 || res.status === 403)
    return {
      ok: false,
      error:
        "Facebook Page token was rejected — reconnect the Facebook channel (the app needs pages_manage_posts). " +
        `(API said: ${body.slice(0, 150)})`,
    };
  return {
    ok: false,
    error: `Facebook API error ${res.status}: ${body.slice(0, 200)}`,
  };
}

const IG_GRAPH = `https://graph.instagram.com/${META_GRAPH_VERSION}`;
const META_IG_GRAPH = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

/** Pull the human-readable message out of a Graph API error response. */
async function igError(res: Response): Promise<string> {
  const body = await res.text();
  try {
    const msg = JSON.parse(body)?.error?.message;
    if (msg) return msg;
  } catch {
    // fall through to the raw body
  }
  return body.slice(0, 200);
}

/** Refresh a long-lived Instagram token (they last ~60 days). */
async function refreshInstagramToken(account: Account): Promise<Account | null> {
  if (!account.access_token) return null;
  try {
    const res = await platformFetch(
      `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(account.access_token)}`
    );
    if (!res.ok) return null;
    const tokens = await res.json();
    return prisma.account.update({
      where: { id: account.id },
      data: {
        access_token: tokens.access_token,
        expires_at:
          Math.floor(Date.now() / 1000) +
          (tokens.expires_in ?? 60 * 60 * 24 * 60),
      },
    });
  } catch {
    return null;
  }
}

/**
 * Instagram publishing is a two-step flow: create a media container from a
 * publicly hosted image/video URL, wait for processing, then publish it.
 */
async function publishToInstagram(
  account: Account,
  text: string,
  attachments: StoredAttachment[]
): Promise<PublishResult> {
  let acc = account;
  const unified = acc.scope === "instagram_unified";
  if (isExpired(acc) && unified)
    return { ok: false, error: "Instagram access token expired — reconnect the channel." };
  if (isExpired(acc)) {
    const refreshed = await refreshInstagramToken(acc);
    if (!refreshed)
      return {
        ok: false,
        error: "Instagram access token expired — reconnect the channel.",
      };
    acc = refreshed;
  }
  const media = attachments.find(
    (a) =>
      a.url && (a.type?.startsWith("image/") || a.type?.startsWith("video/"))
  );
  if (!media?.url)
    return {
      ok: false,
      error:
        "Instagram requires a JPEG image — attach one to this post.",
    };
  const isVideo = media.type?.startsWith("video/") ?? false;
  const igUserId = acc.providerAccountId;
  const token = acc.access_token ?? "";
  const graph = unified ? META_IG_GRAPH : IG_GRAPH;

  // 1. Create the media container.
  const params = new URLSearchParams({ caption: text, access_token: token });
  if (isVideo) {
    params.set("media_type", "REELS");
    params.set("video_url", media.url);
  } else {
    params.set("image_url", media.url);
  }
  const containerRes = await platformFetch(`${graph}/${igUserId}/media`, {
    method: "POST",
    body: params,
  });
  if (containerRes.status === 401 || containerRes.status === 403)
    return {
      ok: false,
      error: "Instagram access token was rejected — reconnect the channel.",
    };
  if (!containerRes.ok)
    return {
      ok: false,
      error: `Instagram rejected the media: ${await igError(containerRes)}`,
    };
  const creationId = (await containerRes.json()).id as string;

  // 2. Wait for processing (images are near-instant, videos take a while).
  let status = "IN_PROGRESS";
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const res = await platformFetch(
      `${graph}/${creationId}?fields=status_code&access_token=${encodeURIComponent(token)}`
    );
    if (!res.ok) break; // container status unavailable — try publishing anyway
    status = (await res.json()).status_code;
    if (status === "FINISHED" || status === "ERROR") break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (status === "ERROR")
    return {
      ok: false,
      error:
        "Instagram could not process the media — JPEG images and MP4 videos work best.",
    };

  // 3. Publish the container.
  const publishRes = await platformFetch(`${graph}/${igUserId}/media_publish`, {
    method: "POST",
    body: new URLSearchParams({ creation_id: creationId, access_token: token }),
  });
  if (publishRes.ok) return { ok: true };
  if (status !== "FINISHED")
    return {
      ok: false,
      error:
        "Instagram is still processing the media — try publishing again in a minute.",
    };
  return {
    ok: false,
    error: `Instagram API error ${publishRes.status}: ${await igError(publishRes)}`,
  };
}

async function publishToTargetProvider(
  provider: string,
  providerAccountId: string,
  userId: string,
  text: string,
  attachments: StoredAttachment[]
): Promise<PublishResult> {
  try {
    if (provider === "facebook") {
      // Facebook targets are Pages; the token lives on the channel profile.
      const page = await prisma.channelProfile.findUnique({
        where: {
          provider_providerAccountId: { provider, providerAccountId },
        },
      });
      if (!page || page.userId !== userId || !page.pageAccessToken)
        return {
          ok: false,
          error: "Facebook Page is not connected — reconnect the channel.",
        };
      return await publishToFacebookPage(
        providerAccountId,
        page.pageAccessToken,
        text,
        attachments
      );
    }

    const account = await prisma.account.findUnique({
      where: {
        provider_providerAccountId: { provider, providerAccountId },
      },
    });
    if (!account || account.userId !== userId)
      return { ok: false, error: "Channel is no longer connected." };

    switch (provider) {
      case "twitter":
        return await publishToTwitter(account, text, attachments);
      case "linkedin":
        return await publishToLinkedIn(account, text, attachments);
      case "instagram":
        return await publishToInstagram(account, text, attachments);
      default:
        return { ok: false, error: `Unsupported provider: ${provider}` };
    }
  } catch (err) {
    return {
      ok: false,
      error: `Network error publishing to ${provider}: ${
        err instanceof Error ? err.message : "unknown"
      }`,
    };
  }
}

/** Claim a post before making any external API calls. Only one worker may win. */
export async function publishPost(postId: string, allowDraft = false, allowRetry = false) {
  const claimed = await prisma.post.updateMany({
    where: {
      id: postId,
      OR: [
        { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
        ...(allowDraft ? [{ status: "DRAFT" as const }] : []),
        ...(allowRetry
          ? [{ status: { in: ["FAILED" as const, "PARTIAL" as const] } }]
          : []),
      ],
    },
    data: { status: "PUBLISHING" },
  });
  if (claimed.count === 0) return null;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { targets: true },
  });
  if (!post) return null;

  let attachments: StoredAttachment[] = [];
  try {
    attachments = JSON.parse(post.attachments ?? "[]");
  } catch {
    // Malformed attachment JSON — publish caption-only where possible.
  }

  const results: { provider: string; ok: boolean; error?: string }[] = [];
  for (const target of post.targets) {
    if (target.status === "PUBLISHED") {
      results.push({ provider: target.provider, ok: true });
      continue;
    }
    log.info(
      `publishing post=${post.id} target=${target.provider}:${target.providerAccountId}`
    );
    const result = await publishToTargetProvider(
      target.provider,
      target.providerAccountId,
      post.userId,
      post.caption,
      attachments
    );
    if (result.ok) log.info(`published post=${post.id} target=${target.provider} OK`);
    else
      log.error(
        `publish FAILED post=${post.id} target=${target.provider}: ${result.error}`
      );

    await prisma.postTarget.update({
      where: { id: target.id },
      data: {
        status: result.ok ? "PUBLISHED" : "FAILED",
        error: result.ok ? null : result.error,
        publishedAt: result.ok ? new Date() : null,
      },
    });
    results.push({ provider: target.provider, ...result });
  }

  const okCount = results.filter((r) => r.ok).length;
  const status =
    okCount === results.length && results.length > 0
      ? "PUBLISHED"
      : okCount > 0
        ? "PARTIAL"
        : "FAILED";
  await prisma.post.update({ where: { id: post.id }, data: { status } });
  log.info(
    `post=${post.id} final status=${status} (${okCount}/${results.length} targets ok)`
  );
  return { status, results };
}
