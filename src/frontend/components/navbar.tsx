"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Adjustments,
  ArrowRightOnRectangle,
  BellAlert,
  Bug,
  Calendar,
  ChevronUpDown,
  CreditCard,
  InformationCircleSolid,
  QueueList,
  Sparkles,
  User,
} from "@medusajs/icons";
import { FREE_PLAN_CREDITS } from "@/shared/limits";

const CREDITS_TOTAL = FREE_PLAN_CREDITS;

type NavUser = {
  name: string | null;
  email: string | null;
  image: string | null;
};

export default function Navbar({
  user,
  creditsUsed,
  signOutAction,
}: {
  user: NavUser;
  creditsUsed: number;
  signOutAction: () => Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const displayName = user.name ?? user.email ?? "Account";
  const creditsPct = Math.min(100, (creditsUsed / CREDITS_TOTAL) * 100);

  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-[#e4e4e7] bg-white px-4 py-3 sm:px-6">
      <div className="mx-auto flex h-full w-full max-w-[1200px] items-center justify-between gap-3">
      {/* Left: logo + tabs */}
      <div className="flex min-w-0 items-center gap-4">
        <img src="/icons/nav/logo.svg" alt="Social Planner" className="size-8 shrink-0" />
        <nav className="flex items-center gap-px rounded-full bg-[#f1f1f1] p-0.5">
          <NavTab
            href="/"
            active={pathname === "/"}
            icon={<Sparkles className="size-4" />}
            label="Composer"
          />
          <NavTab
            href="/calendar"
            active={pathname.startsWith("/calendar")}
            icon={<Calendar className="size-4" />}
            label="Calendar"
          />
          <NavTab icon={<QueueList className="size-4" />} label="Posts" />
        </nav>
      </div>

      {/* Right: notifications + profile */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          aria-label="Notifications"
          className="flex size-8 items-center justify-center rounded-lg bg-[#f4f4f5] text-[#71717a] hover:bg-[#e9e9eb]"
        >
          <BellAlert className="size-5" />
        </button>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-[#f4f4f5] p-1 pr-1.5 hover:bg-[#e9e9eb]"
          >
            <Avatar image={user.image} name={displayName} size={24} />
            <span className="hidden whitespace-nowrap text-sm font-medium text-[#18181b] sm:inline">
              {displayName}
            </span>
            <span className="hidden h-5 items-center rounded-full bg-[#18181b]/15 px-2 text-xs font-medium text-white sm:flex">
              FREE
            </span>
            <ChevronUpDown className="size-4 shrink-0 text-[#71717a]" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_rgba(24,24,27,0.06),0_8px_16px_rgba(24,24,27,0.08),0_24px_48px_rgba(24,24,27,0.10)]"
            >
              {/* User header */}
              <div className="flex items-center gap-2 border-b border-[#e4e4e7] p-4">
                <Avatar image={user.image} name={displayName} size={40} />
                <div className="flex min-w-0 flex-1 flex-col justify-center">
                  <span className="truncate text-sm font-medium text-ink">
                    {displayName}
                  </span>
                  <span className="truncate text-sm text-[#71717a]">
                    {user.email}
                  </span>
                </div>
                <span className="flex h-5 shrink-0 items-center rounded-full bg-[#18181b]/15 px-2 text-xs font-medium text-white">
                  FREE
                </span>
              </div>

              {/* Credits */}
              <div className="flex flex-col gap-2 border-b border-[#e4e4e7] px-2 pb-3 pt-2">
                <div className="flex items-center justify-between px-1">
                  <span className="flex items-center gap-1 text-sm font-medium text-[#18181b]">
                    credits
                    <InformationCircleSolid className="size-4 text-[#71717a]" />
                  </span>
                  <span className="text-sm text-[#52525b]">
                    {creditsUsed} / {CREDITS_TOTAL}
                  </span>
                </div>
                <div className="relative mx-1 grid h-2 grid-cols-4 overflow-hidden rounded-[2px] border-[0.5px] border-[#d4d4d8] bg-[#f4f4f5]">
                  <span
                    className="absolute inset-y-0 left-0 bg-[#18181b]"
                    style={{ width: `${creditsPct}%` }}
                  />
                  <span className="border-r-[0.5px] border-[#d4d4d8]" />
                  <span className="border-r-[0.5px] border-[#d4d4d8]" />
                  <span className="border-r-[0.5px] border-[#d4d4d8]" />
                  <span />
                </div>
              </div>

              {/* Menu items */}
              <div className="flex flex-col gap-0.5 p-2">
                <MenuItem
                  icon={<User className="size-5" />}
                  label="Profile"
                  href="/profile"
                  onNavigate={() => setMenuOpen(false)}
                />
                <MenuItem
                  icon={<Adjustments className="size-5" />}
                  label="Manage channels"
                  href="/channels"
                  onNavigate={() => setMenuOpen(false)}
                />
                <MenuItem
                  icon={<CreditCard className="size-5" />}
                  label="Billing"
                  href="/billing"
                  onNavigate={() => setMenuOpen(false)}
                />
                <MenuItem icon={<Bug className="size-5" />} label="Report a bug" />
              </div>

              {/* Log out */}
              <form action={signOutAction}>
                <button
                  type="submit"
                  role="menuitem"
                  className="flex w-full items-center gap-2 border-t border-[#e4e4e7] px-4 py-3.5 text-left text-sm text-ink hover:bg-weak"
                >
                  <ArrowRightOnRectangle className="size-5" />
                  Log out
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
      </div>
    </header>
  );
}

function NavTab({
  icon,
  label,
  href,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  href?: string;
  active?: boolean;
}) {
  const className = `flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-sm font-medium sm:px-3 ${
    active
      ? "bg-white text-[#18181b] shadow-[0_1px_2px_rgba(24,24,27,0.06)]"
      : "text-[#71717a] hover:text-[#18181b]"
  }`;
  const content = (
    <>
      <span className="shrink-0">{icon}</span>
      <span className="hidden md:inline">{label}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={className}>
      {content}
    </button>
  );
}

function MenuItem({
  icon,
  label,
  href,
  onNavigate,
}: {
  icon: React.ReactNode;
  label: string;
  href?: string;
  onNavigate?: () => void;
}) {
  const className =
    "flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-[#18181b] hover:bg-weak";
  if (href) {
    return (
      <Link href={href} role="menuitem" className={className} onClick={onNavigate}>
        {icon}
        {label}
      </Link>
    );
  }
  return (
    <button type="button" role="menuitem" className={className}>
      {icon}
      {label}
    </button>
  );
}

function Avatar({
  image,
  name,
  size,
}: {
  image: string | null;
  name: string;
  size: number;
}) {
  if (image) {
    return (
      <img
        src={image}
        alt=""
        width={size}
        height={size}
        className="rounded-md border border-[#18181b]/10 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center rounded-md bg-primary font-medium text-white"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
