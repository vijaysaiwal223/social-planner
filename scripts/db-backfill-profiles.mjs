// Backfill ChannelProfile rows for already-linked accounts using stored tokens.
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

const accounts = await p.account.findMany({
  where: { provider: { in: ["linkedin", "twitter", "facebook"] } },
});

for (const acc of accounts) {
  try {
    if (acc.provider === "linkedin") {
      const res = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${acc.access_token}` },
      });
      if (!res.ok) {
        console.log(`linkedin userinfo failed (${res.status}) — token may be expired; reconnect the channel instead`);
        continue;
      }
      const u = await res.json();
      await p.channelProfile.upsert({
        where: { provider_providerAccountId: { provider: "linkedin", providerAccountId: acc.providerAccountId } },
        create: { userId: acc.userId, provider: "linkedin", providerAccountId: acc.providerAccountId, name: u.name ?? null, image: u.picture ?? null },
        update: { userId: acc.userId, name: u.name ?? null, image: u.picture ?? null },
      });
      console.log(`linkedin profile backfilled: ${u.name}`);
    }
    if (acc.provider === "twitter") {
      const res = await fetch("https://api.x.com/2/users/me?user.fields=profile_image_url,username,name", {
        headers: { Authorization: `Bearer ${acc.access_token}` },
      });
      if (!res.ok) { console.log(`x users/me failed (${res.status}) — reconnect the channel instead`); continue; }
      const { data: u } = await res.json();
      await p.channelProfile.upsert({
        where: { provider_providerAccountId: { provider: "twitter", providerAccountId: acc.providerAccountId } },
        create: { userId: acc.userId, provider: "twitter", providerAccountId: acc.providerAccountId, name: u.name ?? null, handle: u.username ? `@${u.username}` : null, image: u.profile_image_url ?? null },
        update: { userId: acc.userId, name: u.name ?? null, handle: u.username ? `@${u.username}` : null, image: u.profile_image_url ?? null },
      });
      console.log(`x profile backfilled: ${u.name}`);
    }
    if (acc.provider === "facebook") {
      const ex = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${process.env.AUTH_FACEBOOK_ID}&client_secret=${process.env.AUTH_FACEBOOK_SECRET}&fb_exchange_token=${encodeURIComponent(acc.access_token)}`);
      const token = ex.ok ? (await ex.json()).access_token : acc.access_token;
      const res = await fetch(`https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,picture{url}&access_token=${encodeURIComponent(token)}`);
      if (!res.ok) { console.log(`facebook pages fetch failed (${res.status}): ${(await res.text()).slice(0,200)}`); continue; }
      const pages = (await res.json()).data ?? [];
      console.log(`facebook: found ${pages.length} page(s)`);
      for (const page of pages) {
        await p.channelProfile.upsert({
          where: { provider_providerAccountId: { provider: "facebook", providerAccountId: page.id } },
          create: { userId: acc.userId, provider: "facebook", providerAccountId: page.id, name: page.name, handle: "Page", image: page.picture?.data?.url ?? null, pageAccessToken: page.access_token },
          update: { userId: acc.userId, name: page.name, image: page.picture?.data?.url ?? null, pageAccessToken: page.access_token },
        });
        console.log(`facebook page backfilled: ${page.name}`);
      }
    }
  } catch (e) {
    console.log(`${acc.provider}: backfill error`, e.message);
  }
}
await p.$disconnect();
