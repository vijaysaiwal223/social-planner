import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { failInterruptedPublishes, publishPost } from "@/server/services/publish";
import { logger } from "@/server/logger";

const log = logger("cron");

// Instagram media processing can take time; give the worker the Hobby maximum.
export const maxDuration = 60;

/**
 * Publishes every scheduled post whose time has come.
 * Call on the GitHub Actions five-minute schedule:
 *   GET /api/cron/publish  with  Authorization: Bearer $CRON_SECRET
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const interrupted = await failInterruptedPublishes();
  const due = await prisma.post.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { scheduledAt: "asc" },
    take: 25, // stay within serverless time limits; next run picks up the rest
  });

  const outcomes = [];
  const deadline = Date.now() + 45_000;
  for (const { id } of due) {
    if (Date.now() >= deadline) break;
    try {
      const outcome = await publishPost(id);
      if (outcome) outcomes.push({ postId: id, status: outcome.status });
    } catch (error) {
      log.error(`cron could not publish post=${id}`, error);
      outcomes.push({ postId: id, status: "ERROR" });
    }
  }

  log.info(`cron run: processed ${outcomes.length} due post(s)`, outcomes);
  return NextResponse.json({ processed: outcomes.length, interrupted, outcomes });
}
