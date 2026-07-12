"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircleSolid, XMark } from "@medusajs/icons";
import { PROVIDER_ICONS, PROVIDER_LABELS } from "@/shared/limits";

/**
 * Shows a toast when the user lands back on the composer after connecting a
 * channel (the Add Channel dialog redirects to /?connected=<provider>).
 * The toast lives as long as the query param; dismissal cleans the URL.
 */
export default function ConnectToast() {
  const params = useSearchParams();
  const router = useRouter();
  const connected = params.get("connected");

  useEffect(() => {
    if (!connected) return;
    const timer = setTimeout(() => router.replace("/", { scroll: false }), 5000);
    return () => clearTimeout(timer);
  }, [connected, router]);

  if (!connected) return null;
  const label = PROVIDER_LABELS[connected] ?? connected;

  return (
    <div
      role="status"
      className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-lg border border-[#b8e5d2] bg-[#effaf6] py-3 pl-3.5 pr-2.5 shadow-[0_8px_24px_rgba(10,13,20,0.12)]"
    >
      {PROVIDER_ICONS[connected] && (
        <img src={PROVIDER_ICONS[connected]} alt="" className="size-5" />
      )}
      <span className="text-sm font-medium text-[#176448]">
        {label} connected successfully
      </span>
      <CheckCircleSolid className="size-4 text-[#38c793]" />
      <button
        type="button"
        onClick={() => router.replace("/", { scroll: false })}
        aria-label="Dismiss"
        className="ml-1 flex size-6 items-center justify-center rounded-md hover:bg-[#d9f2e7]"
      >
        <XMark className="size-3.5 text-[#525866]" />
      </button>
    </div>
  );
}
