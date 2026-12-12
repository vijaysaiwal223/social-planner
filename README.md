# Social Planner MVP

Compose text posts for LinkedIn personal profiles, X, and Facebook Pages, with an optional JPEG image (up to 5 MB). Instagram professional accounts require one JPEG image. Save drafts, publish immediately, or schedule a post. The calendar shows scheduled posts and per-channel failures; a scheduled post can be cancelled and edited before the worker claims it. Failed channels can be retried manually after checking the platform for an ambiguous timeout.

## Local setup

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL`, `AUTH_SECRET`, and the OAuth credentials for the channels you want to connect. Add the matching callback URLs in each provider's developer portal.
3. Apply the Prisma schema with `npx prisma migrate deploy` (or use `npx prisma migrate dev` when creating a new local database).
4. Run `npm run dev` or `npm run dev:https` according to the callback requirements of the providers you configure.
5. Create a public Supabase Storage bucket and set `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `SUPABASE_STORAGE_BUCKET` in `.env.local` and the deployment environment.

### Supabase Storage setup

In Supabase, create a Storage bucket named `post-media` and make it **public** so Meta can fetch images when publishing. Restrict the bucket to `image/jpeg` and a maximum file size of 5 MB. Set `SUPABASE_URL` to the project's URL and `SUPABASE_SECRET_KEY` to a secret API key from the Supabase dashboard. If you use another bucket name, set `SUPABASE_STORAGE_BUCKET` to match. Keep the secret key server side. The app signs an upload at `/api/storage/upload`, then the browser sends the file directly to Supabase. Existing drafts with Vercel Blob URLs remain usable while those files are available.

Google is for app sign-in. A social channel must be connected from **Manage channels** under the signed-in Social Planner account before it can receive a post. If a channel is already linked to a different Social Planner account, sign into that account and disconnect it there first.

## Vercel Hobby scheduling

The worker is `GET /api/cron/publish`, protected by `Authorization: Bearer <CRON_SECRET>`. Vercel Hobby's cron frequency is insufficient for this MVP, so `.github/workflows/publish-scheduled.yml` calls the worker on a five-minute GitHub Actions schedule. To enable it:

1. Deploy the repository to Vercel and configure the same database, auth, provider, Supabase Storage, and `CRON_SECRET` environment variables there. Set the production OAuth callback URLs in each provider portal.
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
| Instagram | One JPEG image with caption | Professional account and public Supabase Storage bucket. New Meta apps use Unified Login with a configuration ID and `instagram_content_publish`; older Instagram Login apps use `instagram_business_content_publishing`. |

The app has no payment flow or in-app credit cap. The Usage page reports actual post counts. Provider access, app review, API quotas, and credits are external requirements; run one real post per channel after configuring a production deployment to verify the provider account and permissions.

## Project structure

- `src/server/auth.ts`: app sign-in, social OAuth, and channel profiles.
- `src/server/services/posts.ts`: validated draft, schedule, cancel, and publish requests.
- `src/server/services/publish.ts`: atomic post claims and provider API calls.
- `src/app/api/cron/publish/route.ts`: scheduled-post worker.
- `src/app/api/storage/upload/route.ts`: authenticated signed media uploads.
- `src/frontend/components/composer.tsx`: compose, upload, save, and publish UI.

Run `npm run build` and `npm run lint` before deployment. The app logs auth, save, and publish events to the server console; local development also writes `logs/app.log`.
