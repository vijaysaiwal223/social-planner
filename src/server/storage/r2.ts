import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const required = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL"] as const;

function config() {
  for (const name of required) if (!process.env[name]?.trim()) throw new Error(`Image storage is not configured. Set ${name}.`);
  const publicUrl = new URL(process.env.R2_PUBLIC_URL!);
  if (publicUrl.protocol !== "https:" || publicUrl.username || publicUrl.password || publicUrl.search || publicUrl.hash || publicUrl.pathname !== "/")
    throw new Error("R2_PUBLIC_URL must be an HTTPS origin without a path or query.");
  return {
    accountId: process.env.R2_ACCOUNT_ID!,
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    bucket: process.env.R2_BUCKET_NAME!,
    origin: publicUrl.origin,
  };
}

export function imageStorageReady() {
  config();
}

export function isStoredImageUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return false;
    // Existing scheduled posts and drafts may still point to Vercel Blob.
    if (url.hostname.endsWith(".public.blob.vercel-storage.com")) return true;
    const origin = process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL).origin : null;
    return url.origin === origin && /^\/posts\/[a-f0-9-]{36}\.jpg$/.test(url.pathname);
  } catch {
    return false;
  }
}

export async function createImageUpload() {
  const { accountId, accessKeyId, secretAccessKey, bucket, origin } = config();
  const key = `posts/${crypto.randomUUID()}.jpg`;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  const uploadUrl = await getSignedUrl(client, new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: "image/jpeg",
  }), { expiresIn: 60 });
  return { uploadUrl, publicUrl: `${origin}/${key}` };
}
