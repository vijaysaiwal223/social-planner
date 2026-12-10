import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Neon can take longer than Prisma's default 5 seconds to wake an idle compute.
// Keep an explicit connection timeout from DATABASE_URL when one is provided.
const databaseUrl = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL)
  : null;
if (databaseUrl && !databaseUrl.searchParams.has("connect_timeout")) {
  databaseUrl.searchParams.set("connect_timeout", "15");
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(
    databaseUrl ? { datasourceUrl: databaseUrl.toString() } : undefined
  );

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
