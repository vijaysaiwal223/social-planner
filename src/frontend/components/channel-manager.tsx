"use client";

/* eslint-disable @next/next/no-img-element */

import { useState, useTransition } from "react";
import { signIn } from "next-auth/react";
import { Plus, ShieldTick } from "@untitledui/icons";
import { Alert } from "@/frontend/components/base/alert/alert";
import { Button } from "@/frontend/components/base/buttons/button";
import ConfirmDialog from "@/frontend/components/confirm-dialog";
import AddChannelDialog from "@/frontend/components/add-channel-dialog";
import { ChannelAvatar } from "@/frontend/components/channel-multi-select";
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
        <p className="text-sm text-tertiary">
          {channels.length === 0
            ? "No channels connected yet."
            : `${channels.length} channel${channels.length === 1 ? "" : "s"} connected.`}
        </p>
        <Button iconLeading={Plus} onPress={() => setDialogOpen(true)}>
          Add channel
        </Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {channels.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-secondary bg-primary px-6 py-12">
          <ShieldTick className="size-10 text-fg-success-primary" />
          <p className="text-sm font-medium text-primary">Connect your first channel</p>
          <p className="max-w-[380px] text-center text-sm text-tertiary">
            Link a LinkedIn, X, Facebook or Instagram account to start
            scheduling and publishing posts.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border-secondary overflow-hidden rounded-xl border border-secondary bg-primary">
          {channels.map((c) => (
            <li key={key(c)} className="flex items-center gap-3 px-4 py-3">
              <span className="relative size-10 shrink-0">
                <ChannelAvatar option={c} size={40} />
                <img
                  src={PROVIDER_ICONS[c.provider]}
                  alt={PROVIDER_LABELS[c.provider] ?? c.provider}
                  className="absolute -bottom-1 -right-1 size-4 rounded-[4px] border border-secondary bg-primary p-0.5"
                />
              </span>

              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-primary">
                  {c.name ?? PROVIDER_LABELS[c.provider] ?? c.provider}
                </span>
                <span className="truncate text-xs text-tertiary">
                  {[
                    PROVIDER_LABELS[c.provider] ?? c.provider,
                    c.handle,
                    `connected ${new Date(c.connectedAt).toLocaleDateString()}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>

              <span className="flex shrink-0 items-center gap-2">
                <span title="Re-run the authorization to refresh tokens">
                  <Button
                    color="secondary"
                    size="sm"
                    onPress={() =>
                      signIn(c.provider, {
                        redirectTo: `/channels?connected=${c.provider}`,
                      })
                    }
                  >
                    Reconnect
                  </Button>
                </span>

                <Button
                  color="primary-destructive"
                  size="sm"
                  onPress={() => setConfirming(key(c))}
                >
                  Disconnect
                </Button>

                <ConfirmDialog
                  open={confirming === key(c)}
                  onOpenChange={(next) => setConfirming(next ? key(c) : null)}
                  title="Disconnect this channel?"
                  description={`${c.name ?? PROVIDER_LABELS[c.provider] ?? c.provider} will be removed from the composer. Posts already published stay on the platform.`}
                  confirmLabel={pending ? "Removing…" : "Yes, disconnect"}
                  isPending={pending}
                  onConfirm={() => disconnect(c)}
                />
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-quaternary">
        Disconnecting removes the stored access tokens and takes the channel
        out of the composer. Posts already published stay on the platform.
        Reconnect any time — tokens expire (Instagram’s after ~60 days), and
        reconnecting refreshes them.
      </p>
    </div>
  );
}
