import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const posts = await p.post.findMany({
  orderBy: { createdAt: "desc" },
  include: { targets: true },
});
for (const post of posts) {
  console.log(`post=${post.id} status=${post.status} scheduledAt=${post.scheduledAt?.toISOString() ?? "-"} caption=${JSON.stringify(post.caption.slice(0, 60))}`);
  for (const t of post.targets)
    console.log(`  target ${t.provider}:${t.providerAccountId} status=${t.status} error=${t.error ?? "-"}`);
}
await p.$disconnect();
