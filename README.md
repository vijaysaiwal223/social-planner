# Social Planner MVP

Compose text posts for LinkedIn personal profiles, X, and Facebook Pages, with an optional JPEG image (up to 5 MB). Instagram professional accounts require one JPEG image. Save drafts, publish immediately, or schedule a post. The calendar shows scheduled posts and per-channel failures; a scheduled post can be cancelled and edited before the worker claims it. Failed channels can be retried manually after checking the platform for an ambiguous timeout.

## Local setup

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL`, `AUTH_SECRET`, and the OAuth credentials for the channels you want to connect. Add the matching callback URLs in each provider's developer portal.
3. Apply the Prisma schema with `npx prisma migrate deploy` (or use `npx prisma migrate dev` when creating a new local database).
4. Run `npm run dev` or `npm run dev:https` according to the callback requirements of the providers you configure.
5. Create a Cloudflare R2 bucket, attach a public custom domain, and set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_URL` locally and in Vercel. The R2 token needs Object Read & Write permission for that bucket. Configure the bucket CORS policy to allow `PUT` and the `Content-Type` header from your app's production and local origins. Existing saved Vercel Blob images remain publishable.

Google is for app sign-in. A social channel must be connected from **Manage channels** under the signed-in Social Planner account before it can receive a post. If a channel is already linked to a different Social Planner account, sign into that account and disconnect it there first.

### R2 bucket CORS

In **R2 → your bucket → Settings → CORS policy**, use the app origins that will upload images (origins have no path). For example:

```json
[
  {
    "AllowedOrigins": ["https://social-planner-sooty.vercel.app", "http://localhost:3000", "https://localhost:3000"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"]
  }
]
```

The browser uploads through a short-lived presigned R2 S3 URL. `R2_PUBLIC_URL` is the separate public read origin used by social platforms; use a custom domain for production. Existing Vercel Blob URLs stored in drafts and scheduled posts continue to be accepted, so keep the old Blob store available until those posts are finished.

## Vercel Hobby scheduling

The worker is `GET /api/cron/publish`, protected by `Authorization: Bearer <CRON_SECRET>`. Vercel Hobby's cron frequency is insufficient for this MVP, so `.github/workflows/publish-scheduled.yml` calls the worker on a five-minute GitHub Actions schedule. To enable it:

1. Deploy the repository to Vercel and configure the same database, auth, provider, Blob, and `CRON_SECRET` environment variables there. Set the production OAuth callback URLs in each provider portal.
2. In the GitHub repository, create the Actions variable `APP_BASE_URL` with the deployed site's HTTPS origin, for example `https://example.vercel.app`.
3. Create the Actions secret `CRON_SECRET` with the **same value** as Vercel's `CRON_SECRET`.
4. Merge the workflow into the default branch. Use **Run workflow** once in GitHub Actions and check that the cron endpoint returns JSON successfully. GitHub scheduled runs can be delayed or skipped, so posting is approximate rather than guaranteed at the exact minute. Monitor the workflow and the calendar's failed/partial posts.

Each worker run claims due posts in the database before contacting providers, which prevents overlapping runs from intentionally publishing the same post twice. A run interrupted after a provider accepted a post can leave uncertain delivery; the worker marks stale attempts failed for manual inspection and does not automatically retry them. Confirm the post on the provider before rescheduling.

## Supported MVP formats

| Channel | Post format | Additional requirements |
| --- | --- | --- |
| LinkedIn | Text or one JPEG image with caption | `w_member_social` and Share on LinkedIn product |
| X | Text or one JPEG image with caption | `tweet.write` and `media.write` (reconnect existing X channels), Read and write app permission, and available X API credits |
| Facebook Pages | Text or one JPEG image with caption | A Page you manage and `pages_manage_posts` permission |
| Instagram | One JPEG image with caption | Professional account and publicly readable R2 image URL. New Meta apps use Unified Login with a configuration ID and `instagram_content_publish`; older Instagram Login apps use `instagram_business_content_publishing`. |

The app has no payment flow or in-app credit cap. The Usage page reports actual post counts. Provider access, app review, API quotas, and credits are external requirements; run one real post per channel after configuring a production deployment to verify the provider account and permissions.

## Project structure

- `src/server/auth.ts`: app sign-in, social OAuth, and channel profiles.
- `src/server/services/posts.ts`: validated draft, schedule, cancel, and publish requests.
- `src/server/services/publish.ts`: atomic post claims and provider API calls.
- `src/app/api/cron/publish/route.ts`: scheduled-post worker.
- `src/app/api/media/upload/route.ts`: authenticated R2 upload URL signing.
- `src/frontend/components/composer.tsx`: compose, upload, save, and publish UI.

Run `npm run build` and `npm run lint` before deployment. The app logs auth, save, and publish events to the server console; local development also writes `logs/app.log`.
