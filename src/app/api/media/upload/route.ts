import { NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { createImageUpload } from "@/server/storage/r2";
import { MAX_ATTACHMENT_BYTES } from "@/shared/limits";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to upload attachments." }, { status: 401 });
  try {
    const body = await request.json();
    if (body?.type !== "image/jpeg" || !Number.isFinite(body.size) || body.size <= 0 || body.size > MAX_ATTACHMENT_BYTES)
      return NextResponse.json({ error: "Choose a JPEG image under 5 MB." }, { status: 400 });
    return NextResponse.json(await createImageUpload());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not prepare image upload." }, { status: 503 });
  }
}
