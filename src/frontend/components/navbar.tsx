"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Settings01, User01, LogOut01 } from "@untitledui/icons";
import { Avatar } from "@/frontend/components/base/avatar/avatar";

type NavUser = { name: string | null; email: string | null; image: string | null };

export default function Navbar({
  user,
  creditsUsed,
  signOutAction,
}: {
  user: NavUser;
  creditsUsed: number;
  signOutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const displayName = user.name ?? user.email ?? "Account";
  const avatarSrc = user.image?.startsWith("https://lh3.googleusercontent.com/")
    ? "/api/channel-avatar?source=user"
    : user.image ?? undefined;

  return (
    <header className="relative z-40 flex h-[52px] shrink-0 items-start justify-between px-4 pb-2 pt-3 max-sm:h-[100px]">
      <Link href="/" className="flex h-8 shrink-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <img src="/figma/dashboard/brand.svg" alt="" width={32} height={32} />
        <span className="font-['Gelica',Georgia,serif] text-[20px] leading-7 tracking-[-0.4px] text-white">Social Planner</span>
      </Link>

      <nav aria-label="Main navigation" className="absolute bottom-[-8px] left-1/2 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-end">
        <img src="/figma/dashboard/nav-corner-left.svg" alt="" width={14} height={14} className="rotate-180" />
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto rounded-t-xl bg-white p-2">
          <NavTab href="/" active={pathname === "/"} icon="/figma/dashboard/composer.svg" label="Composer" />
          <NavTab href="/calendar" active={pathname.startsWith("/calendar")} icon="/figma/dashboard/calendar.svg" label="Calendar" />
          <NavTab href="/content" active={pathname.startsWith("/content")} icon="/figma/dashboard/content-panel.svg" label="Content Panel" />
          <NavTab href="/analytics" active={pathname.startsWith("/analytics")} icon="/figma/dashboard/analytics.svg" label="Analytics" />
        </div>
        <img src="/figma/dashboard/nav-corner-right.svg" alt="" width={14} height={14} className="-scale-y-100" />
      </nav>

      <div ref={menuRef} className="relative ml-auto shrink-0">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-[#e4e4e7] bg-white p-1 text-black hover:bg-[#f4f4f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Avatar src={avatarSrc} initials={displayName.charAt(0).toUpperCase()} alt={displayName} size="xs" rounded={false} className="shadow-[0_1px_2px_#0000001f,0_0_0_1px_#00000014]" />
          <span className="hidden max-w-40 truncate text-[14px] font-medium leading-5 tracking-[-0.28px] sm:inline">{displayName}</span>
          <img src="/figma/dashboard/account-chevron.svg" alt="" width={15} height={15} />
        </button>

        {menuOpen && (
          <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-80 max-w-[calc(100vw-32px)] overflow-hidden rounded-lg border border-secondary bg-primary shadow-lg">
            <div className="flex items-center gap-2 border-b border-secondary p-4">
              <Avatar src={avatarSrc} initials={displayName.charAt(0).toUpperCase()} alt={displayName} size="md" />
              <div className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="truncate text-sm font-medium text-primary">{displayName}</span>
                <span className="truncate text-sm text-tertiary">{user.email}</span>
              </div>
            </div>
            <div className="border-b border-secondary px-4 py-3 text-sm text-tertiary">
              {creditsUsed} published post{creditsUsed === 1 ? "" : "s"}
            </div>
            <div className="flex flex-col gap-0.5 p-2">
              <MenuLink href="/profile" icon={<User01 className="size-5" />} label="Profile" />
              <MenuLink href="/channels" icon={<Settings01 className="size-5" />} label="Manage channels" />
              <MenuLink href="/billing" icon={<Calendar className="size-5" />} label="Usage" />
            </div>
            <button type="button" onClick={() => signOutAction()} className="flex w-full items-center gap-2 border-t border-secondary px-4 py-3.5 text-left text-sm text-primary hover:bg-secondary_hover">
              <LogOut01 className="size-5" />
              Log out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

function MenuLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return <Link href={href} className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-primary hover:bg-secondary_hover">{icon}{label}</Link>;
}

function NavTab({ icon, label, href, active }: { icon: string; label: string; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-8 items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1.5 text-[14px] leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${active ? "bg-[#e4e4e7] font-medium text-[#18181b]" : "text-[#52525b] hover:bg-[#f4f4f5]"}`}
    >
      <span className="flex size-5 items-center justify-center"><img src={icon} alt="" /></span>
      {label}
    </Link>
  );
}
