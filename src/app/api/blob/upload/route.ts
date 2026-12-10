import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/server/auth";
import {
  ACCEPTED_ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
} from "@/shared/limits";

// Issues short-lived client tokens so the browser uploads attachments
// straight to Vercel Blob (serverless request bodies cap at 4.5 MB, so the
// files can't round-trip through the server).
export async function POST(request: Request) {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN?.trim())
      return NextResponse.json(
        { error: "Image storage is not configured. Set BLOB_READ_WRITE_TOKEN for this deployment." },
        { status: 503 }
      );
    const body = (await request.json()) as HandleUploadBody;
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        const session = await auth();
        if (!session?.user) throw new Error("Sign in to upload attachments.");
        return {
          allowedContentTypes: [...ACCEPTED_ATTACHMENT_TYPES],
          maximumSizeInBytes: MAX_ATTACHMENT_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(jsonResponse);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 400 }
    );
  }
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to upload attachments." }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim())
    return NextResponse.json(
      { error: "Image storage is not configured. Set BLOB_READ_WRITE_TOKEN for this deployment." },
      { status: 503 }
    );
  return NextResponse.json({ ok: true });
}
