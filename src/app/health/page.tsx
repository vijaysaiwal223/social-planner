import { prisma } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function HealthPage() {
  let dbOk = true;
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbOk = false;
  }

  const ok = dbOk;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fafafa]">
      <div className="rounded-lg border bg-white p-6 text-center shadow-sm">
        <p className={`text-lg font-semibold ${ok ? "text-green-600" : "text-red-600"}`}>
          {ok ? "All systems operational" : "Service degraded"}
        </p>
        <p className="mt-1 text-sm text-gray-500">
          Database: {dbOk ? "ok" : "unreachable"}
        </p>
      </div>
    </div>
  );
}
