"use client";

/* eslint-disable @next/next/no-img-element */

import { useState, useTransition } from "react";
import { signIn } from "next-auth/react";
import { Plus, ShieldCheck } from "@medusajs/icons";
import AddChannelDialog from "@/frontend/components/add-channel-dialog";
import { PROVIDER_ICONS, PROVIDER_LABELS } from "@/shared/limits";

export type ManagedChannel = {
  provider: string;
  providerAccountId: string;
  name: string | null;
  handle: string | null;
  image: string | null;
  connectedAt: string; // ISO
};

export default function ChannelManager({
  channels,
  disconnectAction,
}: {
  channels: ManagedChannel[];
  disconnectAction: (
    provider: string,
    providerAccountId: string
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const key = (c: ManagedChannel) => `${c.provider}:${c.providerAccountId}`;

  const disconnect = (c: ManagedChannel) => {
    setError(null);
    startTransition(async () => {
      const result = await disconnectAction(c.provider, c.providerAccountId);
      if (!result.ok) setError(result.error ?? "Could not disconnect.");
      setConfirming(null);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <AddChannelDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        connected={[...new Set(channels.map((c) => c.provider))]}
        redirectBase="/channels"
      />

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-sub">
          {channels.length === 0
            ? "No channels connected yet."
            : `${channels.length} channel${channels.length === 1 ? "" : "s"} connected.`}
        </p>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="flex h-8 items-center gap-2 rounded-md bg-cta px-3 text-sm font-medium text-white hover:bg-[#e06f22]"
        >
          <Plus className="size-4" />
          Add channel
        </button>
      </div>

      {error && (
        <p className="rounded-md border border-[#f8c9c9] bg-[#fdf2f2] px-3 py-2 text-xs text-[#df1c41]">
          {error}
        </p>
      )}

      {channels.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-stroke bg-white px-6 py-12">
          <ShieldCheck className="size-10 text-[#38c793]" />
          <p className="text-sm font-medium text-ink">Connect your first channel</p>
          <p className="max-w-[380px] text-center text-sm text-sub">
            Link a LinkedIn, X, Facebook or Instagram account to start
            scheduling and publishing posts.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-stroke overflow-hidden rounded-xl border border-stroke bg-white">
          {channels.map((c) => (
            <li key={key(c)} className="flex items-center gap-3 px-4 py-3">
              <span className="relative shrink-0">
                {c.image ? (
                  <img
                    src={c.image}
                    alt=""
                    className="size-10 rounded-lg border border-[#18181b]/10 object-cover"
                  />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-lg bg-weak">
                    <img
                      src={PROVIDER_ICONS[c.provider]}
                      alt=""
                      className="size-5"
                    />
                  </span>
                )}
                <img
                  src={PROVIDER_ICONS[c.provider]}
                  alt={PROVIDER_LABELS[c.provider] ?? c.provider}
                  className="absolute -bottom-1 -right-1 size-4 rounded-[4px] border border-stroke bg-white p-0.5"
                />
              </span>

              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-ink">
                  {c.name ?? PROVIDER_LABELS[c.provider] ?? c.provider}
                </span>
                <span className="truncate text-xs text-sub">
                  {[
                    PROVIDER_LABELS[c.provider] ?? c.provider,
                    c.handle,
                    `connected ${new Date(c.connectedAt).toLocaleDateString()}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>

              {confirming === key(c) ? (
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-sub">Disconnect?</span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => disconnect(c)}
                    className="h-8 rounded-md bg-[#df1c41] px-3 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {pending ? "Removing…" : "Yes, disconnect"}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setConfirming(null)}
                    className="h-8 rounded-md bg-white px-3 text-sm font-medium text-ink shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      signIn(c.provider, {
                        redirectTo: `/channels?connected=${c.provider}`,
                      })
                    }
                    title="Re-run the authorization to refresh tokens"
                    className="h-8 rounded-md bg-white px-3 text-sm font-medium text-ink shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak"
                  >
                    Reconnect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setConfirming(key(c));
                    }}
                    className="h-8 rounded-md bg-white px-3 text-sm font-medium text-[#df1c41] shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-[#fdf2f2]"
                  >
                    Disconnect
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-soft">
        Disconnecting removes the stored access tokens and takes the channel
        out of the composer. Posts already published stay on the platform.
        Reconnect any time — tokens expire (Instagram’s after ~60 days), and
        reconnecting refreshes them.
      </p>
    </div>
  );
}
