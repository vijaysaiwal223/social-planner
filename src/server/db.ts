import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Each serverless instance owns its own Prisma pool. Keep it small so multiple
// instances do not exhaust Neon's connection limit, and allow a cold compute
// enough time to wake. Explicit DATABASE_URL settings take precedence.
const databaseUrl = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL)
  : null;
if (databaseUrl) {
  if (!databaseUrl.searchParams.has("connection_limit")) {
    databaseUrl.searchParams.set("connection_limit", "5");
  }
  if (!databaseUrl.searchParams.has("connect_timeout")) {
    databaseUrl.searchParams.set("connect_timeout", "15");
  }
  if (!databaseUrl.searchParams.has("pool_timeout")) {
    databaseUrl.searchParams.set("pool_timeout", "30");
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(
    databaseUrl ? { datasourceUrl: databaseUrl.toString() } : undefined
  );

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
