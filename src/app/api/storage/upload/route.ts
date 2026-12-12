import { createClient } from "@supabase/supabase-js";
import { auth } from "@/server/auth";
import { ACCEPTED_ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES } from "@/shared/limits";
import { storageConfig } from "@/server/attachment-storage";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id)
    return Response.json({ error: "Sign in to upload attachments." }, { status: 401 });

  const config = storageConfig();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!config || !secret)
    return Response.json({ error: "Image storage is not configured." }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid upload request." }, { status: 400 });
  }
  const file = body as { type?: unknown; size?: unknown } | null;
  if (
    !file ||
    typeof file.type !== "string" ||
    !ACCEPTED_ATTACHMENT_TYPES.includes(file.type) ||
    typeof file.size !== "number" ||
    !Number.isFinite(file.size) ||
    file.size <= 0 ||
    file.size > MAX_ATTACHMENT_BYTES
  )
    return Response.json({ error: "Only JPEG images under 5 MB are supported." }, { status: 400 });

  const path = `${session.user.id}/${crypto.randomUUID()}.jpg`;
  const supabase = createClient(config.url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const bucket = supabase.storage.from(config.bucket);
  const { data, error } = await bucket.createSignedUploadUrl(path);
  if (error || !data)
    return Response.json(
      { error: error?.message ?? "Could not prepare image upload." },
      { status: 502 }
    );

  return Response.json({
    uploadUrl: data.signedUrl,
    publicUrl: bucket.getPublicUrl(path).data.publicUrl,
  });
}
