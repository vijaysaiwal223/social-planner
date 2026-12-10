"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "@untitledui/icons";
import { cancelScheduledPost, retryFailedPost } from "@/app/actions";
import { Alert } from "@/frontend/components/base/alert/alert";
import ConfirmDialog from "@/frontend/components/confirm-dialog";
import { PROVIDER_LABELS } from "@/shared/limits";
import { cx } from "@/utils/cx";

type CalendarPost = {
  id: string;
  label: string;
  status: string;
  at: string; // ISO
  targets: {
    provider: string;
    status: string;
    error: string | null;
    publishedAt: string | null;
  }[];
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Post status colors (neutral/blue/orange/green/red).
const STATUS_DOT: Record<string, string> = {
  DRAFT: "#a1a1aa",
  SCHEDULED: "#60a5fa",
  PUBLISHING: "#f97316",
  PUBLISHED: "#10b981",
  PARTIAL: "#f97316",
  FAILED: "#f43f5e",
};
const STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "Scheduled",
  PUBLISHING: "Publishing",
  PUBLISHED: "Published",
  PARTIAL: "Partially published",
  FAILED: "Failed",
};
const STATUS_BADGE: Record<string, string> = {
  SCHEDULED: "bg-blue-50 text-blue-700",
  PUBLISHING: "bg-orange-50 text-orange-700",
  PUBLISHED: "bg-green-50 text-green-700",
  PARTIAL: "bg-orange-50 text-orange-700",
  FAILED: "bg-red-50 text-red-700",
};

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const startOfWeek = (d: Date) => {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - s.getDay());
  return s;
};

function formatTime(d: Date) {
  let h = d.getHours() % 12;
  if (h === 0) h = 12;
  const m = d.getMinutes();
  const ampm = d.getHours() < 12 ? "AM" : "PM";
  return m === 0 ? `${h} ${ampm}` : `${h}:${String(m).padStart(2, "0")} ${ampm}`;
}

export default function CalendarView({ posts }: { posts: CalendarPost[] }) {
  const router = useRouter();
  const [view, setView] = useState<"week" | "month">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [now, setNow] = useState(() => new Date());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [retryId, setRetryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const cancelAndEdit = (postId: string) => {
    setBusyId(postId);
    setError(null);
    startTransition(async () => {
      const result = await cancelScheduledPost(postId);
      if (result.ok) router.push(`/?draftId=${encodeURIComponent(postId)}`);
      else {
        setError(result.error);
        setBusyId(null);
      }
    });
  };

  const retry = (postId: string) => {
    setBusyId(postId);
    setError(null);
    startTransition(async () => {
      try {
        const result = await retryFailedPost(postId);
        if (result.ok) router.refresh();
        else setError(result.error);
      } catch {
        setError("The server could not confirm the retry. Check each channel before trying again.");
      } finally {
        setRetryId(null);
        setBusyId(null);
      }
    });
  };

  // Keep the current-time indicator moving.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  // The publisher runs outside this browser. Refresh server data while a post
  // can still change status, and whenever the user returns to the tab.
  const hasUnfinishedPosts = posts.some((p) =>
    ["SCHEDULED", "PUBLISHING"].includes(p.status)
  );
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const interval = hasUnfinishedPosts
      ? window.setInterval(refreshIfVisible, 30_000)
      : null;
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      if (interval !== null) window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [hasUnfinishedPosts, router]);

  const parsed = posts.map((p) => ({ ...p, date: new Date(p.at) }));
  const weekStart = startOfWeek(cursor);
  const nextWeekStart = new Date(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate() + 7
  );
  const visiblePosts = parsed
    .filter((p) =>
      view === "month"
        ? p.date.getFullYear() === cursor.getFullYear() &&
          p.date.getMonth() === cursor.getMonth()
        : p.date >= weekStart && p.date < nextWeekStart
    )
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const shift = (dir: -1 | 1) => {
    setCursor((c) =>
      view === "month"
        ? new Date(c.getFullYear(), c.getMonth() + dir, 1)
        : new Date(c.getFullYear(), c.getMonth(), c.getDate() + dir * 7),
    );
  };

  const title = `${MONTHS[cursor.getMonth()]} ${String(cursor.getFullYear() % 100).padStart(2, "0")}`;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-6 pb-16 pt-4 xl:px-0">
      <ConfirmDialog
        open={retryId !== null}
        onOpenChange={(open) => { if (!open) setRetryId(null); }}
        title="Retry failed channels?"
        description="Check the channel first. A timed-out request may have published even when this app recorded a failure. Only channels marked failed will be retried."
        confirmLabel="Retry failed"
        isPending={pending}
        onConfirm={() => { if (retryId) retry(retryId); }}
      />
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Previous"
            onClick={() => shift(-1)}
            className="flex size-8 items-center justify-center rounded-full border border-secondary bg-secondary transition hover:bg-secondary_hover"
          >
            <ChevronLeft className="size-5 text-tertiary" />
          </button>
          <h1 className="text-xl font-semibold leading-8 text-primary">{title}</h1>
          <button
            type="button"
            aria-label="Next"
            onClick={() => shift(1)}
            className="flex size-8 items-center justify-center rounded-full border border-secondary bg-secondary transition hover:bg-secondary_hover"
          >
            <ChevronRight className="size-5 text-tertiary" />
          </button>
        </div>

        <div role="tablist" className="flex rounded-full bg-secondary p-0.5">
          {(["week", "month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cx(
                "rounded-full px-3 py-1 text-sm font-medium capitalize transition",
                view === v
                  ? "bg-primary text-primary shadow-xs"
                  : "text-tertiary hover:text-primary",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === "month" ? (
        <MonthGrid cursor={cursor} now={now} posts={parsed} />
      ) : (
        <WeekGrid cursor={cursor} now={now} posts={parsed} />
      )}

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold text-primary">Post status</h2>
          <p className="text-sm text-tertiary">
            Published posts stay on their scheduled date. Status updates while this page is open.
          </p>
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        {visiblePosts.length === 0 ? (
          <p className="text-sm text-tertiary">No posts in this {view}.</p>
        ) : (
          <ul className="divide-y divide-border-secondary overflow-hidden rounded-lg border border-secondary bg-primary">
            {visiblePosts.map((post) => (
              <li key={post.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-primary">{post.label}</p>
                  <p className="text-xs text-tertiary">
                    {post.date.toLocaleString()} · {post.targets
                      .map((t) => `${PROVIDER_LABELS[t.provider] ?? t.provider}: ${t.status.toLowerCase()}`)
                      .join(" · ")}
                  </p>
                  {post.status === "PUBLISHED" &&
                    post.targets.some((t) => t.publishedAt) && (
                      <p className="text-xs text-tertiary">
                        Published {new Date(
                          Math.max(...post.targets
                            .filter((t) => t.publishedAt)
                            .map((t) => new Date(t.publishedAt!).getTime()))
                        ).toLocaleString()}
                      </p>
                    )}
                  {post.targets.filter((t) => t.error).map((t) => (
                    <p key={`${t.provider}:${t.error}`} className="text-xs text-error-primary">
                      {PROVIDER_LABELS[t.provider] ?? t.provider}: {t.error}
                    </p>
                  ))}
                </div>
                <StatusBadge status={post.status} />
                {post.status === "SCHEDULED" && (
                  <button
                    type="button"
                    onClick={() => cancelAndEdit(post.id)}
                    disabled={pending}
                    className="rounded-lg border border-secondary px-3 py-1.5 text-sm font-medium text-primary hover:bg-secondary disabled:opacity-50"
                  >
                    {busyId === post.id && pending ? "Opening…" : "Cancel and edit"}
                  </button>
                )}
                {["FAILED", "PARTIAL"].includes(post.status) &&
                  post.targets.some((t) => t.status === "FAILED") && (
                  <button
                    type="button"
                    onClick={() => setRetryId(post.id)}
                    disabled={pending}
                    className="rounded-lg border border-secondary px-3 py-1.5 text-sm font-medium text-primary hover:bg-secondary disabled:opacity-50"
                  >
                    {busyId === post.id && pending ? "Retrying…" : "Retry failed channels"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DateBadge({ day, isToday }: { day: number; isToday: boolean }) {
  if (isToday) {
    return (
      <span className="flex size-5 items-center justify-center rounded-[4px] bg-brand-solid text-sm leading-5 text-white">
        {day}
      </span>
    );
  }
  return <span className="text-sm leading-5 text-tertiary">{day}</span>;
}

function PostChip({ post }: { post: CalendarPost & { date: Date } }) {
  return (
    <div
      className="flex min-w-0 items-center gap-1 rounded-[4px] bg-primary px-1.5 py-0.5 shadow-xs"
      title={`${formatTime(post.date)} · ${post.label} · ${STATUS_LABEL[post.status] ?? post.status}`}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ background: STATUS_DOT[post.status] ?? "#a1a1aa" }}
      />
      <span className="min-w-0 flex-1 truncate text-xs text-primary">{post.label}</span>
      <StatusBadge status={post.status} compact />
    </div>
  );
}

function StatusBadge({ status, compact = false }: { status: string; compact?: boolean }) {
  return (
    <span
      className={cx(
        "shrink-0 rounded-full font-medium",
        compact ? "px-1 py-0.5 text-[9px]" : "px-2 py-1 text-xs",
        STATUS_BADGE[status] ?? "bg-gray-100 text-gray-700"
      )}
    >
      {compact && status === "PARTIAL"
        ? "Partial"
        : STATUS_LABEL[status] ?? status.toLowerCase()}
    </span>
  );
}

function MonthGrid({
  cursor,
  now,
  posts,
}: {
  cursor: Date;
  now: Date;
  posts: (CalendarPost & { date: Date })[];
}) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const slots: { day: number | null; weekday: number }[] = [];
  for (let i = 0; i < firstWeekday; i++) slots.push({ day: null, weekday: i });
  for (let d = 1; d <= daysInMonth; d++)
    slots.push({ day: d, weekday: (firstWeekday + d - 1) % 7 });

  return (
    <div className="grid grid-cols-7 gap-1">
      {slots.map((slot, i) => {
        const inFirstRow = i < 7;
        if (slot.day === null) {
          // Leading offset: no cell fill, but the column still gets its
          // weekday label so the first row always names all seven columns.
          return (
            <div key={`empty-${i}`} className="h-[120px] p-2">
              <div className="flex h-5 items-center justify-end">
                <span className="text-sm leading-5 text-tertiary">
                  {WEEKDAYS[slot.weekday]}
                </span>
              </div>
            </div>
          );
        }
        const date = new Date(year, month, slot.day);
        const dayPosts = posts.filter((p) => sameDay(p.date, date));
        const visible = dayPosts.slice(0, 2);
        const overflow = dayPosts.length - visible.length;
        return (
          <div
            key={slot.day}
            className="flex h-[120px] flex-col gap-2 overflow-hidden rounded-lg bg-secondary p-2"
          >
            <div className="flex h-5 shrink-0 items-center justify-between gap-2">
              <DateBadge day={slot.day} isToday={sameDay(date, now)} />
              {inFirstRow && (
                <span className="text-sm leading-5 text-tertiary">
                  {WEEKDAYS[slot.weekday]}
                </span>
              )}
            </div>
            {visible.length > 0 && (
              <div className="flex min-h-0 flex-col gap-1">
                {visible.map((p) => (
                  <PostChip key={p.id} post={p} />
                ))}
                {overflow > 0 && (
                  <span className="px-1.5 text-xs text-tertiary">
                    +{overflow} more
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function WeekGrid({
  cursor,
  now,
  posts,
}: {
  cursor: Date;
  now: Date;
  posts: (CalendarPost & { date: Date })[];
}) {
  const weekStart = startOfWeek(cursor);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
  const nowRowRef = useRef<HTMLDivElement>(null);

  // Bring the current hour into view when the week grid mounts.
  useEffect(() => {
    nowRowRef.current?.scrollIntoView({ block: "center" });
  }, []);

  const hourLabel = (h: number) => {
    const twelve = h % 12 === 0 ? 12 : h % 12;
    return `${twelve} ${h < 12 ? "AM" : "PM"}`;
  };

  return (
    <div className="flex flex-col gap-1">
      {/* Day header row */}
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => (
          <div key={i} className="flex h-20 flex-col rounded-lg bg-secondary p-2">
            <div className="flex h-5 items-center justify-between gap-2">
              <DateBadge day={d.getDate()} isToday={sameDay(d, now)} />
              <span className="text-sm leading-5 text-tertiary">
                {WEEKDAYS[i]}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Hour rows */}
      {Array.from({ length: 24 }, (_, hour) => (
        <div
          key={hour}
          ref={hour === now.getHours() ? nowRowRef : undefined}
          className="grid grid-cols-7 gap-1"
        >
          {days.map((d, i) => {
            const isNowCell = sameDay(d, now) && hour === now.getHours();
            const cellPosts = posts.filter(
              (p) => sameDay(p.date, d) && p.date.getHours() === hour,
            );
            return (
              <div
                key={i}
                className="relative flex h-20 flex-col gap-1 overflow-hidden rounded-lg bg-secondary p-2"
              >
                {i === 0 && (
                  <span className="h-5 shrink-0 text-sm leading-5 text-tertiary">
                    {hourLabel(hour)}
                  </span>
                )}
                {cellPosts.slice(0, i === 0 ? 1 : 2).map((p) => (
                  <PostChip key={p.id} post={p} />
                ))}
                {isNowCell && (
                  <div
                    className="pointer-events-none absolute inset-x-0"
                    style={{ top: `${(now.getMinutes() / 60) * 100}%` }}
                  >
                    <div className="relative h-px bg-[#f43f5e]">
                      <span className="absolute -left-px top-1/2 -translate-y-1/2 border-y-[3px] border-r-[5px] border-y-transparent border-r-[#f43f5e]" />
                      <span className="absolute -right-px top-1/2 -translate-y-1/2 border-y-[3px] border-l-[5px] border-y-transparent border-l-[#f43f5e]" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
