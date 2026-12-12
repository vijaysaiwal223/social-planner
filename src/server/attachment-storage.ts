export function storageConfig() {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || "post-media";
  if (!rawUrl || !/^[a-z0-9][a-z0-9_-]*$/i.test(bucket)) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash)
      return null;
    return { url: url.origin, bucket };
  } catch {
    return null;
  }
}

export function isStoredAttachmentUrl(value: string, userId?: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.search || url.hash) return false;

  // Saved drafts created before the Storage switch must remain publishable.
  if (url.hostname.endsWith(".public.blob.vercel-storage.com")) return true;

  const config = storageConfig();
  if (!config || url.origin !== config.url) return false;
  const prefix = `/storage/v1/object/public/${config.bucket}/`;
  return url.pathname.startsWith(prefix + (userId ? `${userId}/` : "")) &&
    url.pathname.length > prefix.length;
}
