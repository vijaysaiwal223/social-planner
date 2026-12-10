import { auth } from "@/server/auth";
import { prisma } from "@/server/db";

/** Serve account photos from our origin when a browser blocks a provider CDN. */
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response(null, { status: 401 });

  const params = new URL(request.url).searchParams;
  let sourceImage: string | null | undefined;
  if (params.get("source") === "user") {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { image: true },
    });
    sourceImage = user?.image;
  } else {
    const providerAccountId = params.get("id");
    if (!providerAccountId || providerAccountId.length > 256)
      return new Response(null, { status: 400 });
    const profile = await prisma.channelProfile.findUnique({
      where: {
        provider_providerAccountId: { provider: "linkedin", providerAccountId },
      },
      select: { userId: true, image: true },
    });
    if (!profile || profile.userId !== session.user.id)
      return new Response(null, { status: 404 });
    sourceImage = profile.image;
  }
  if (!sourceImage) return new Response(null, { status: 404 });

  let imageUrl: URL;
  try {
    imageUrl = new URL(sourceImage);
  } catch {
    return new Response(null, { status: 404 });
  }
  if (
    imageUrl.protocol !== "https:" ||
    !["media.licdn.com", "lh3.googleusercontent.com"].includes(imageUrl.hostname)
  )
    return new Response(null, { status: 404 });

  try {
    const image = await fetch(imageUrl, {
      headers: { Accept: "image/jpeg" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!image.ok || image.headers.get("content-type")?.split(";")[0] !== "image/jpeg")
      return new Response(null, { status: 502 });
    const bytes = await image.arrayBuffer();
    if (bytes.byteLength > 2 * 1024 * 1024)
      return new Response(null, { status: 502 });
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
