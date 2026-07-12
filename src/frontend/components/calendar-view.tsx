"use client";

import { useEffect, useRef, useState } from "react";

type CalendarPost = {
  id: string;
  label: string;
  status: string;
  at: string; // ISO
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

const STATUS_DOT: Record<string, string> = {
  DRAFT: "#a1a1aa",
  SCHEDULED: "#3b82f6",
  PUBLISHING: "#f59e0b",
  PUBLISHED: "#22c55e",
  PARTIAL: "#f59e0b",
  FAILED: "#f43f5e",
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
  const [view, setView] = useState<"week" | "month">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [now, setNow] = useState(() => new Date());

  // Keep the current-time indicator moving.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const parsed = posts.map((p) => ({ ...p, date: new Date(p.at) }));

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
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Previous"
            onClick={() => shift(-1)}
            className="flex size-8 items-center justify-center rounded-full border border-[#e4e4e7] bg-[#f4f4f5] hover:bg-[#e9e9eb]"
          >
            <ChevronIcon dir="left" />
          </button>
          <h1 className="text-xl font-semibold leading-8 text-[#18181b]">
            {title}
          </h1>
          <button
            type="button"
            aria-label="Next"
            onClick={() => shift(1)}
            className="flex size-8 items-center justify-center rounded-full border border-[#e4e4e7] bg-[#f4f4f5] hover:bg-[#e9e9eb]"
          >
            <ChevronIcon dir="right" />
          </button>
        </div>

        <div className="flex items-center gap-px rounded-full bg-[#f1f1f1] p-0.5">
          <ViewTab label="Week" active={view === "week"} onClick={() => setView("week")} />
          <ViewTab label="Month" active={view === "month"} onClick={() => setView("month")} />
        </div>
      </div>

      {view === "month" ? (
        <MonthGrid cursor={cursor} now={now} posts={parsed} />
      ) : (
        <WeekGrid cursor={cursor} now={now} posts={parsed} />
      )}
    </div>
  );
}

function ViewTab({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-7 items-center rounded-full px-3 text-sm font-medium ${
        active ? "bg-white text-[#18181b]" : "text-[#71717a] hover:text-[#18181b]"
      }`}
    >
      {label}
    </button>
  );
}

function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      className={dir === "right" ? "rotate-180" : undefined}
      aria-hidden
    >
      <path
        d="M12.5 4.5L7 10L12.5 15.5"
        stroke="#52525b"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DateBadge({ day, isToday }: { day: number; isToday: boolean }) {
  if (isToday) {
    return (
      <span className="flex size-5 items-center justify-center rounded-[4px] bg-[#3b82f6] text-sm leading-5 text-white">
        {day}
      </span>
    );
  }
  return <span className="text-sm leading-5 text-[#71717a]">{day}</span>;
}

function PostChip({ post }: { post: CalendarPost & { date: Date } }) {
  return (
    <div
      className="flex min-w-0 items-center gap-1 rounded-[4px] bg-white px-1.5 py-0.5 shadow-[0_1px_2px_rgba(24,24,27,0.06)]"
      title={`${formatTime(post.date)} · ${post.label}`}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ background: STATUS_DOT[post.status] ?? "#a1a1aa" }}
      />
      <span className="truncate text-xs text-[#18181b]">{post.label}</span>
    </div>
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
                <span className="text-sm leading-5 text-[#71717a]">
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
            className="flex h-[120px] flex-col gap-2 overflow-hidden rounded-lg bg-[#f4f4f5] p-2"
          >
            <div className="flex h-5 shrink-0 items-center justify-between gap-2">
              <DateBadge day={slot.day} isToday={sameDay(date, now)} />
              {inFirstRow && (
                <span className="text-sm leading-5 text-[#71717a]">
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
                  <span className="px-1.5 text-xs text-[#71717a]">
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
          <div key={i} className="flex h-20 flex-col rounded-lg bg-[#f4f4f5] p-2">
            <div className="flex h-5 items-center justify-between gap-2">
              <DateBadge day={d.getDate()} isToday={sameDay(d, now)} />
              <span className="text-sm leading-5 text-[#71717a]">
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
                className="relative flex h-20 flex-col gap-1 overflow-hidden rounded-lg bg-[#f4f4f5] p-2"
              >
                {i === 0 && (
                  <span className="h-5 shrink-0 text-sm leading-5 text-[#71717a]">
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
