import { Badge } from "@/frontend/components/base/badges/badges";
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
    <div className="flex min-h-screen items-center justify-center bg-secondary">
      <div className="flex max-w-sm flex-col items-center gap-3 rounded-xl border border-secondary bg-primary p-6 text-center">
        <h1 className="text-lg font-medium text-primary">
          {ok ? "All systems operational" : "Service degraded"}
        </h1>
        <Badge color={dbOk ? "success" : "error"} type="pill-color">
          Database: {dbOk ? "ok" : "unreachable"}
        </Badge>
        <p className="text-sm text-tertiary">{new Date().toLocaleString()}</p>
      </div>
    </div>
  );
}
