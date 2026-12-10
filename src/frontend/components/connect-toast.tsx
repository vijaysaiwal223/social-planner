"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/frontend/components/base/toast/toast";
import { PROVIDER_LABELS } from "@/shared/limits";

/**
 * Shows a toast after connecting a channel and removes the callback marker
 * without navigating away from the page that started the connection.
 */
export default function ConnectToast() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const connected = params.get("connected");

  useEffect(() => {
    if (!connected) return;
    const label = PROVIDER_LABELS[connected] ?? connected;
    toast.success(`${label} connected successfully`);
    const nextParams = new URLSearchParams(params.toString());
    nextParams.delete("connected");
    router.replace(
      `${pathname}${nextParams.size ? `?${nextParams}` : ""}`,
      { scroll: false }
    );
  }, [connected, params, pathname, router]);

  return null;
}
