"use server";

// Thin server-action boundary: session check here, business logic in
// src/server/services/posts.ts.

import { revalidatePath } from "next/cache";
import { auth } from "@/server/auth";
import {
  cancelScheduledPostForUser,
  deleteDraftForUser,
  getLatestDraftForUser,
  retryFailedPostForUser,
  savePostForUser,
  type SavePostInput,
  type SavePostResult,
} from "@/server/services/posts";

export type { DraftForComposer, SavePostInput, SavePostResult, TargetKey } from "@/server/services/posts";

export async function savePost(input: SavePostInput): Promise<SavePostResult> {
  const session = await auth();
  if (!session?.user)
    return { ok: false, error: "You are signed out — sign in again." };
  const result = await savePostForUser(session.user.id, input);
  if (result.ok) {
    revalidatePath("/");
    revalidatePath("/calendar");
    revalidatePath("/content");
    revalidatePath("/analytics");
  }
  return result;
}

export async function getLatestDraft() {
  const session = await auth();
  if (!session?.user) return null;
  return getLatestDraftForUser(session.user.id);
}

export async function deleteDraft(draftId: string) {
  const session = await auth();
  if (!session?.user) return { ok: false as const };
  const result = await deleteDraftForUser(session.user.id, draftId);
  revalidatePath("/");
  revalidatePath("/content");
  revalidatePath("/analytics");
  return result;
}

export async function cancelScheduledPost(postId: string) {
  const session = await auth();
  if (!session?.user)
    return { ok: false as const, error: "You are signed out — sign in again." };
  const result = await cancelScheduledPostForUser(session.user.id, postId);
  if (result.ok) {
    revalidatePath("/calendar");
    revalidatePath("/");
    revalidatePath("/content");
    revalidatePath("/analytics");
  }
  return result;
}

export async function retryFailedPost(postId: string) {
  const session = await auth();
  if (!session?.user)
    return { ok: false as const, error: "You are signed out — sign in again." };
  const result = await retryFailedPostForUser(session.user.id, postId);
  if (result.ok) {
    revalidatePath("/calendar");
    revalidatePath("/billing");
    revalidatePath("/content");
    revalidatePath("/analytics");
  }
  return result;
}
