import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckMini } from "@medusajs/icons";
import { auth, signOut } from "@/server/auth";
import { prisma } from "@/server/db";
import { FREE_PLAN_CREDITS } from "@/shared/limits";
import Navbar from "@/frontend/components/navbar";

export const metadata: Metadata = {
  title: "Billing — Social Planner",
};

const FREE_FEATURES = [
  `${FREE_PLAN_CREDITS} published posts`,
  "All channels (LinkedIn, X, Facebook, Instagram)",
  "Post scheduling & calendar",
  "Image & video attachments",
];

const PRO_FEATURES = [
  "Unlimited published posts",
  "Multiple accounts per channel",
  "Team members",
  "Priority support",
];

export default async function BillingPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;
  const { name, email, image } = session.user;

  const [creditsUsed, scheduledCount, channelCount] = await Promise.all([
    prisma.post.count({
      where: { userId, status: { in: ["PUBLISHED", "PARTIAL"] } },
    }),
    prisma.post.count({ where: { userId, status: "SCHEDULED" } }),
    prisma.channelProfile.count({ where: { userId } }),
  ]);
  const creditsPct = Math.min(100, (creditsUsed / FREE_PLAN_CREDITS) * 100);
  const creditsLeft = Math.max(0, FREE_PLAN_CREDITS - creditsUsed);

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa]">
      <Navbar
        user={{ name: name ?? null, email: email ?? null, image: image ?? null }}
        creditsUsed={creditsUsed}
        signOutAction={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      />
      <main className="flex flex-1 justify-center p-6">
        <div className="flex w-full max-w-[720px] flex-col gap-4">
          <h1 className="text-lg font-medium text-ink">Billing</h1>

          {/* Current plan + usage */}
          <section className="overflow-hidden rounded-xl border border-stroke bg-white">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-b from-[#dce3ff] to-white px-5 pb-4 pt-5">
              <div className="flex flex-col">
                <span className="text-base font-medium text-ink">Free plan</span>
                <span className="text-sm text-sub">
                  Your current plan — no payment method on file
                </span>
              </div>
              <span className="flex h-6 items-center rounded-full bg-[#18181b] px-3 text-xs font-medium text-white">
                CURRENT
              </span>
            </div>

            <div className="flex flex-col gap-3 px-5 py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">
                  Publish credits
                </span>
                <span className="text-sm text-sub">
                  {creditsUsed} / {FREE_PLAN_CREDITS} used
                </span>
              </div>
              <div className="relative h-2 overflow-hidden rounded-full bg-[#f4f4f5]">
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-[#18181b]"
                  style={{ width: `${creditsPct}%` }}
                />
              </div>
              <p className="text-xs text-soft">
                {creditsLeft > 0
                  ? `${creditsLeft} publish credit${creditsLeft === 1 ? "" : "s"} remaining. Each successfully published post uses one credit.`
                  : "You've used all free credits — upgrade to keep publishing."}
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-stroke border-t border-stroke">
              <Stat value={creditsUsed} label="Published" />
              <Stat value={scheduledCount} label="Scheduled" />
              <Stat value={channelCount} label="Channels" />
            </div>
          </section>

          {/* Plans */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <PlanCard
              title="Free"
              price="$0"
              features={FREE_FEATURES}
              action={
                <span className="flex h-8 items-center justify-center rounded-md bg-weak px-3 text-sm font-medium text-sub">
                  Current plan
                </span>
              }
            />
            <PlanCard
              title="Pro"
              price="$12"
              suffix="/month"
              highlighted
              features={PRO_FEATURES}
              action={
                <button
                  type="button"
                  disabled
                  title="Payments aren't wired up yet"
                  className="h-8 cursor-not-allowed rounded-md bg-cta px-3 text-sm font-medium text-white opacity-60"
                >
                  Coming soon
                </button>
              }
            />
          </section>

          {/* Invoices */}
          <section className="rounded-xl border border-stroke bg-white">
            <h2 className="border-b border-stroke px-5 py-3 text-sm font-medium text-ink">
              Billing history
            </h2>
            <p className="px-5 py-6 text-center text-sm text-soft">
              No invoices yet — you’re on the free plan.
            </p>
          </section>

          <p className="text-xs text-soft">
            Questions about your plan?{" "}
            <Link href="/profile" className="text-primary hover:opacity-80">
              Check your profile
            </Link>{" "}
            or reach out once support is set up.
          </p>
        </div>
      </main>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-4 py-3">
      <span className="text-lg font-medium text-ink">{value}</span>
      <span className="text-xs text-sub">{label}</span>
    </div>
  );
}

function PlanCard({
  title,
  price,
  suffix,
  features,
  action,
  highlighted = false,
}: {
  title: string;
  price: string;
  suffix?: string;
  features: string[];
  action: React.ReactNode;
  highlighted?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-xl border bg-white p-5 ${
        highlighted ? "border-primary shadow-[0_0_0_1px_var(--color-primary)]" : "border-stroke"
      }`}
    >
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-ink">{title}</span>
        <span className="text-2xl font-medium text-ink">
          {price}
          {suffix && <span className="text-sm font-normal text-sub">{suffix}</span>}
        </span>
      </div>
      <ul className="flex flex-1 flex-col gap-2">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-sm text-sub">
            <CheckMini className="mt-0.5 size-4 shrink-0 text-primary" />
            {f}
          </li>
        ))}
      </ul>
      {action}
    </div>
  );
}
