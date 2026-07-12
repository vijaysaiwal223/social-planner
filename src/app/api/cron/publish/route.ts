import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { publishPost } from "@/server/services/publish";
import { logger } from "@/server/logger";

const log = logger("cron");

// Instagram video publishing polls for up to 60s per post; don't let the
// platform's default (shorter) function timeout cut the run short.
export const maxDuration = 60;

/**
 * Publishes every scheduled post whose time has come.
 * Call on a schedule (e.g. Vercel Cron every minute):
 *   GET /api/cron/publish  with  Authorization: Bearer $CRON_SECRET
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const due = await prisma.post.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    select: { id: true },
    take: 25, // stay within serverless time limits; next run picks up the rest
  });

  const outcomes = [];
  for (const { id } of due) {
    const outcome = await publishPost(id);
    outcomes.push({ postId: id, status: outcome?.status });
  }

  log.info(`cron run: processed ${outcomes.length} due post(s)`, outcomes);
  return NextResponse.json({ processed: outcomes.length, outcomes });
}
