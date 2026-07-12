"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect } from "react";
import { signIn } from "next-auth/react";
import { CheckCircleSolid, ShieldCheck } from "@medusajs/icons";

const PLATFORMS = [
  {
    id: "linkedin",
    name: "LinkedIn",
    subtitle: "Business Page or Profile",
    icon: "/icons/linkedin.svg",
  },
  {
    id: "facebook",
    name: "Facebook",
    subtitle: "Business Page",
    icon: "/icons/facebook.svg",
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    subtitle: "Business or Creator",
    icon: "/icons/x-logo.svg",
  },
  {
    id: "instagram",
    name: "Instagram",
    subtitle: "Business or Creator",
    icon: "/icons/instagram.svg",
  },
] as const;

export default function AddChannelDialog({
  open,
  onClose,
  connected = [],
  redirectBase = "/",
}: {
  open: boolean;
  onClose: () => void;
  connected?: string[];
  /** Page to land on (with ?connected=<provider>) after the OAuth flow. */
  redirectBase?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-channel-title"
        className="w-full max-w-[560px] overflow-hidden rounded-xl bg-white shadow-[0_16px_40px_rgba(10,13,20,0.16)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-col gap-3 px-4 pb-3 pt-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-6 text-[#38c793]" />
            <h2 id="add-channel-title" className="text-base font-medium text-ink">
              Authorized channels
            </h2>
          </div>
          <p className="text-sm text-sub">
            Select platforms you wish to connect to this Sketchnote group. Add
            accounts you wish to classify into this group.
          </p>
        </div>

        {/* Platform grid */}
        <div className="grid grid-cols-1 gap-3 px-4 pb-4 pt-3 sm:grid-cols-2">
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                signIn(p.id, { redirectTo: `${redirectBase}?connected=${p.id}` })
              }
              className="flex items-center gap-3 rounded-lg border border-stroke bg-white p-2 text-left hover:border-primary hover:bg-weak"
            >
              <img src={p.icon} alt="" className="size-5 shrink-0" />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium leading-5 text-ink">
                  {p.name}
                </span>
                <span className="text-xs leading-4 text-sub">{p.subtitle}</span>
              </span>
              {connected.includes(p.id) && (
                <CheckCircleSolid
                  aria-label="Connected"
                  className="ml-auto size-4 shrink-0 text-[#38c793]"
                />
              )}
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="flex h-12 items-center justify-end border-t border-stroke bg-weak px-4 py-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-lg bg-white px-3 text-sm font-medium text-[#303030] shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak"
          >
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}
