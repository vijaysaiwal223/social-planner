import NextAuth, { type Profile } from "next-auth";
import type { OAuth2Config } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Facebook from "next-auth/providers/facebook";
import LinkedIn from "next-auth/providers/linkedin";
import Twitter from "next-auth/providers/twitter";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/server/db";
import { verifyCredentials } from "@/server/services/credentials";
import { logger } from "@/server/logger";
import { META_GRAPH_VERSION } from "@/server/platforms";

const log = logger("auth");

// Providers that act as postable channels (google is login-only).
export const CHANNEL_PROVIDERS = [
  "facebook",
  "linkedin",
  "twitter",
  "instagram",
] as const;

type InstagramProfile = {
  user_id?: string | number;
  username?: string;
  name?: string;
  profile_picture_url?: string;
};

const INSTAGRAM_UNIFIED_SCOPE = "instagram_unified";

/** New Meta apps use Facebook Login for Business with an Instagram configuration. */
function InstagramUnified(): OAuth2Config<InstagramProfile> {
  return {
    id: "instagram",
    name: "Instagram",
    type: "oauth",
    checks: ["state"],
    client: { token_endpoint_auth_method: "client_secret_post" },
    authorization: {
      url: "https://www.facebook.com/dialog/oauth",
      params: {
        config_id: process.env.AUTH_INSTAGRAM_CONFIG_ID,
        response_type: "code",
        override_default_response_type: "true",
        prompt: "login",
      },
    },
    token: `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`,
    userinfo: {
      url: `https://graph.facebook.com/${META_GRAPH_VERSION}/me/assigned_instagram_accounts`,
      async request({ tokens }: { tokens: { access_token?: string | null } }) {
        const response = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/me/assigned_instagram_accounts?fields=id,username&access_token=${encodeURIComponent(tokens.access_token ?? "")}`
        );
        if (!response.ok) throw new Error("Could not fetch assigned Instagram accounts");
        const result = (await response.json()) as {
          data?: { id: string; username?: string }[];
        };
        const account = result.data?.[0];
        if (!account) throw new Error("No Instagram account was shared with this app");
        return { user_id: account.id, username: account.username };
      },
    },
    profile(profile) {
      return {
        id: String(profile.user_id ?? ""),
        name: profile.username ?? null,
        email: null,
        image: null,
      };
    },
    // Distinguishes Business Integration System User tokens from legacy
    // Instagram user tokens when publishing or reconnecting.
    account(tokens) {
      return {
        access_token: tokens.access_token,
        token_type: tokens.token_type,
        expires_at: tokens.expires_at,
        scope: INSTAGRAM_UNIFIED_SCOPE,
      };
    },
    clientId: process.env.AUTH_INSTAGRAM_ID,
    clientSecret: process.env.AUTH_INSTAGRAM_SECRET,
  };
}

/**
 * "Instagram API with Instagram Login" (business login). Auth.js's built-in
 * Instagram provider targets the Basic Display API, which Meta shut down in
 * Dec 2024, so the endpoints are configured by hand here. Requires an
 * Instagram professional (Business/Creator) account.
 */
function Instagram(): OAuth2Config<InstagramProfile> {
  return {
    id: "instagram",
    name: "Instagram",
    type: "oauth",
    // Instagram's business login does not support PKCE.
    checks: ["state"],
    // Instagram's token endpoint only reads client credentials from the POST
    // body — it rejects the default HTTP Basic authentication.
    client: { token_endpoint_auth_method: "client_secret_post" },
    authorization: {
      url: "https://www.instagram.com/oauth/authorize",
      params: {
          scope: "instagram_business_basic,instagram_business_content_publishing",
      },
    },
    token: {
      url: "https://api.instagram.com/oauth/access_token",
      // Instagram's token response is non-standard in two ways: it omits the
      // token_type field the OAuth spec requires (Auth.js rejects it without
      // one), and it carries extra fields (user_id, permissions) that would
      // flow into the Prisma adapter's account.create and fail on unknown
      // columns. Rebuild it with only standard fields.
      conform: async (response: Response) => {
        const body = await response.json().catch(() => ({}));
        // Errors are non-standard too ({error_type, code, error_message}) —
        // map them to OAuth-shaped errors so the real message reaches logs.
        if (!response.ok || !body.access_token) {
          log.error("instagram token endpoint error", body);
          return new Response(
            JSON.stringify({
              error: "invalid_request",
              error_description: body.error_message ?? "unknown error",
            }),
            {
              status: response.ok ? 400 : response.status,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return new Response(
          JSON.stringify({
            token_type: "bearer",
            access_token: body.access_token,
            scope: Array.isArray(body.permissions)
              ? body.permissions.join(" ")
              : undefined,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    },
    userinfo: {
      url: `https://graph.instagram.com/${META_GRAPH_VERSION}/me`,
      async request({ tokens }: { tokens: { access_token?: string | null } }) {
        const res = await fetch(
          `https://graph.instagram.com/${META_GRAPH_VERSION}/me?fields=user_id,username,name,profile_picture_url&access_token=${encodeURIComponent(tokens.access_token ?? "")}`
        );
        return res.json();
      },
    },
    profile(profile) {
      return {
        // user_id is the professional-account ID used by the publishing API.
        id: String(profile.user_id ?? ""),
        name: profile.name ?? profile.username ?? null,
        email: null,
        image: profile.profile_picture_url ?? null,
      };
    },
    clientId: process.env.AUTH_INSTAGRAM_ID,
    clientSecret: process.env.AUTH_INSTAGRAM_SECRET,
  };
}

/**
 * Instagram's OAuth flow issues 1-hour tokens; exchange for a ~60-day
 * long-lived token so scheduled publishing keeps working.
 */
async function exchangeInstagramToken(
  providerAccountId: string,
  shortLivedToken: string
) {
  try {
    const res = await fetch(
      `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${process.env.AUTH_INSTAGRAM_SECRET}&access_token=${encodeURIComponent(shortLivedToken)}`
    );
    if (!res.ok) {
      log.error("instagram token exchange failed", await res.text());
      return;
    }
    const tokens = await res.json();
    await prisma.account.update({
      where: {
        provider_providerAccountId: {
          provider: "instagram",
          providerAccountId,
        },
      },
      data: {
        access_token: tokens.access_token,
        expires_at:
          Math.floor(Date.now() / 1000) +
          (tokens.expires_in ?? 60 * 60 * 24 * 60),
      },
    });
    log.info(`instagram long-lived token stored for ${providerAccountId}`);
  } catch (err) {
    log.error("instagram token exchange failed", err);
  }
}

/** Extract display name / handle / avatar from each provider's raw OAuth profile. */
function extractChannelProfile(provider: string, profile: Profile) {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const p = profile as any;
  switch (provider) {
    case "instagram":
      return {
        providerAccountId: String(p?.user_id ?? ""),
        name: p?.name ?? p?.username ?? null,
        handle: p?.username ? `@${p.username}` : null,
        image: p?.profile_picture_url ?? null,
      };
    case "twitter":
      return {
        providerAccountId: String(p?.data?.id ?? ""),
        name: p?.data?.name ?? null,
        handle: p?.data?.username ? `@${p.data.username}` : null,
        image: p?.data?.profile_image_url ?? null,
      };
    case "linkedin":
      return {
        providerAccountId: String(p?.sub ?? ""),
        name:
          p?.name ??
          [p?.given_name, p?.family_name].filter(Boolean).join(" ") ??
          null,
        handle: null,
        image: p?.picture ?? null,
      };
    default:
      return null;
  }
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

async function upsertChannelProfile(
  userId: string,
  provider: string,
  providerAccountId: string,
  data: {
    name?: string | null;
    handle?: string | null;
    image?: string | null;
    pageAccessToken?: string | null;
  }
) {
  if (!providerAccountId) return;
  try {
    await prisma.channelProfile.upsert({
      where: { provider_providerAccountId: { provider, providerAccountId } },
      create: { userId, provider, providerAccountId, ...data },
      update: { userId, ...data },
    });
  } catch (err) {
    // Profile capture must never break the auth flow.
    log.error("channel profile upsert failed", err);
  }
}

/**
 * Facebook: the postable channels are the user's Pages, not their profile.
 * Exchange the short-lived user token for a long-lived one, then store each
 * Page (with its own long-lived page token) as a channel.
 */
async function syncFacebookPages(userId: string, userAccessToken: string) {
  try {
    const exchangeRes = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${process.env.AUTH_FACEBOOK_ID}&client_secret=${process.env.AUTH_FACEBOOK_SECRET}&fb_exchange_token=${encodeURIComponent(userAccessToken)}`
    );
    const longLived = exchangeRes.ok
      ? (await exchangeRes.json()).access_token
      : userAccessToken;

    const pagesRes = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/me/accounts?fields=id,name,access_token,picture{url}&access_token=${encodeURIComponent(longLived)}`
    );
    if (!pagesRes.ok) {
      log.error("facebook pages fetch failed", await pagesRes.text());
      return;
    }
    const pages: {
      id: string;
      name: string;
      access_token: string;
      picture?: { data?: { url?: string } };
    }[] = (await pagesRes.json()).data ?? [];

    log.info(`facebook pages sync user=${userId}: found ${pages.length} page(s)`);
    for (const page of pages) {
      await upsertChannelProfile(userId, "facebook", page.id, {
        name: page.name,
        handle: "Page",
        image: page.picture?.data?.url ?? null,
        pageAccessToken: page.access_token,
      });
    }
  } catch (err) {
    log.error("facebook pages sync failed", err);
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  // Credentials sign-in only works with JWT sessions; the adapter is still
  // used for users, OAuth accounts and channel linking.
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const email = credentials?.email;
        const password = credentials?.password;
        if (typeof email !== "string" || typeof password !== "string")
          return null;
        const user = await verifyCredentials(email, password);
        if (!user) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        };
      },
    }),
    Google,
    Facebook({
      authorization: {
        params: {
          scope:
            "public_profile,pages_show_list,pages_read_engagement,pages_manage_posts",
        },
      },
    }),
    LinkedIn({
      authorization: {
        params: { scope: "openid profile email w_member_social" },
      },
    }),
    Twitter({
      // The Twitter provider's default `authorization` is a plain URL string,
      // so overriding it with an object replaces the URL entirely — the `url`
      // must be restated here or sign-in fails with `TypeError: Invalid URL`.
      authorization: {
        url: "https://x.com/i/oauth2/authorize",
        params: { scope: "users.read tweet.read tweet.write media.write offline.access" },
      },
    }),
    process.env.AUTH_INSTAGRAM_CONFIG_ID ? InstagramUnified() : Instagram(),
  ],
  pages: {
    signIn: "/login",
  },
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
  events: {
    // Fires when an OAuth account is linked to a user (first connect).
    async linkAccount({ user, account, profile }) {
      if (!(CHANNEL_PROVIDERS as readonly string[]).includes(account.provider))
        return;
      if (!user.id) return;
      if (account.provider === "facebook") {
        if (account.access_token)
          await syncFacebookPages(user.id, account.access_token);
        return;
      }
      await upsertChannelProfile(
        user.id,
        account.provider,
        account.providerAccountId,
        {
          name: profile.name ?? null,
          image: profile.image ?? null,
        }
      );
    },
    // Fires on every sign-in; refresh stored tokens and name/handle/avatar
    // (and FB pages). Auth.js only persists tokens at first link, so without
    // this a reconnect would keep using the old, expired token.
    async signIn({ user, account, profile }) {
      if (
        !account ||
        !user.id ||
        !(CHANNEL_PROVIDERS as readonly string[]).includes(account.provider)
      )
        return;
      if (account.access_token) {
        try {
          await prisma.account.update({
            where: {
              provider_providerAccountId: {
                provider: account.provider,
                providerAccountId: account.providerAccountId,
              },
            },
            data: {
              access_token: account.access_token,
              refresh_token: account.refresh_token ?? undefined,
              expires_at: account.expires_at ?? undefined,
              scope:
                account.provider === "instagram" && process.env.AUTH_INSTAGRAM_CONFIG_ID
                  ? INSTAGRAM_UNIFIED_SCOPE
                  : account.scope ?? undefined,
              id_token: account.id_token ?? undefined,
              token_type: account.token_type ?? undefined,
            },
          });
          log.info(
            `refreshed stored tokens for ${account.provider}:${account.providerAccountId}`
          );
        } catch (err) {
          log.error("token refresh on sign-in failed", err);
        }
      }
      if (account.provider === "facebook") {
        if (account.access_token)
          await syncFacebookPages(user.id, account.access_token);
        return;
      }
      // Upgrade Instagram's short-lived OAuth token (runs after the generic
      // token persist above so the long-lived token wins).
      if (account.provider === "instagram" && account.access_token && !process.env.AUTH_INSTAGRAM_CONFIG_ID)
        await exchangeInstagramToken(
          account.providerAccountId,
          account.access_token
        );
      if (!profile) return;
      const extracted = extractChannelProfile(account.provider, profile);
      if (!extracted) return;
      await upsertChannelProfile(
        user.id,
        account.provider,
        account.providerAccountId || extracted.providerAccountId,
        {
          name: extracted.name,
          handle: extracted.handle,
          image: extracted.image,
        }
      );
    },
  },
});
