// One-off: merge duplicate user B (facebook-login-created) into user A (google).
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

const keep = await p.user.findUnique({ where: { email: "vijaysaiwal223@gmail.com" } });
const dupe = await p.user.findUnique({ where: { email: "vijaysaiwal280@gmail.com" } });
if (!keep) throw new Error("keeper user not found");
if (!dupe) {
  console.log("no duplicate user — nothing to do");
  process.exit(0);
}

const movedAccounts = await p.account.updateMany({
  where: { userId: dupe.id },
  data: { userId: keep.id },
});
const movedPosts = await p.post.updateMany({
  where: { userId: dupe.id },
  data: { userId: keep.id },
});
const movedProfiles = await p.channelProfile.updateMany({
  where: { userId: dupe.id },
  data: { userId: keep.id },
});
await p.user.delete({ where: { id: dupe.id } }); // cascades dupe's sessions
console.log(
  `merged: ${movedAccounts.count} account(s), ${movedPosts.count} post(s), ${movedProfiles.count} profile(s) moved; duplicate user deleted`
);
await p.$disconnect();
