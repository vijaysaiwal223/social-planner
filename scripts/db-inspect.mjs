import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const users = await p.user.findMany({
  include: {
    accounts: { select: { provider: true, providerAccountId: true } },
    sessions: { select: { expires: true } },
    posts: { select: { id: true } },
    profiles: { select: { provider: true, name: true } },
  },
});
for (const u of users) {
  console.log(`user=${u.id} email=${u.email} name=${u.name}`);
  console.log(`  accounts: ${u.accounts.map(a => a.provider + ":" + a.providerAccountId).join(", ") || "none"}`);
  console.log(`  sessions: ${u.sessions.length}, posts: ${u.posts.length}, profiles: ${u.profiles.map(x => x.provider + "/" + x.name).join(", ") || "none"}`);
}
await p.$disconnect();
