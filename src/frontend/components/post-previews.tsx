"use client";

/* eslint-disable @next/next/no-img-element */

import { Fragment, useState } from "react";

import { CAPTION_LIMITS, PROVIDER_ICONS, PROVIDER_LABELS } from "@/shared/limits";
import {
  ChannelAvatar,
  channelKey,
  type ChannelOption,
} from "@/frontend/components/channel-multi-select";

export type AttachmentPreview = {
  name: string;
  type: string;
  url: string; // object URL
};

export default function PostPreviews({
  channels,
  caption,
  attachments,
}: {
  channels: ChannelOption[];
  caption: string;
  attachments: AttachmentPreview[];
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // Fall back to the first channel when none is picked yet or the picked one
  // was deselected in the composer.
  const active =
    channels.find((c) => channelKey(c) === activeKey) ?? channels[0];

  if (!active) return null;
  const resolvedKey = channelKey(active);

  return (
    <div className="flex w-full flex-col items-center gap-4 overflow-y-auto py-2">
      <div
        role="tablist"
        aria-label="Preview platform"
        className="flex items-center rounded-xl bg-weak p-1"
      >
        {channels.map((c, i) => {
          const key = channelKey(c);
          const selected = key === resolvedKey;
          const prevSelected =
            i > 0 && channelKey(channels[i - 1]) === resolvedKey;
          const label =
            (PROVIDER_LABELS[c.provider] ?? c.provider) +
            (c.name ? ` · ${c.name}` : "");
          return (
            <Fragment key={key}>
              {i > 0 && (
                <span
                  className={`h-5 w-px ${
                    selected || prevSelected ? "bg-transparent" : "bg-stroke"
                  }`}
                />
              )}
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                title={label}
                aria-label={label}
                onClick={() => setActiveKey(key)}
                className={`flex h-9 w-14 items-center justify-center rounded-lg ${
                  selected
                    ? "border border-stroke bg-white shadow-[0_1px_2px_rgba(10,13,20,0.06)]"
                    : "hover:bg-white/60"
                }`}
              >
                <img
                  src={PROVIDER_ICONS[c.provider]}
                  alt=""
                  className="size-5"
                />
              </button>
            </Fragment>
          );
        })}
      </div>

      <PlatformPreview
        channel={active}
        caption={caption}
        attachments={attachments}
      />
    </div>
  );
}

function PlatformPreview({
  channel,
  caption,
  attachments,
}: {
  channel: ChannelOption;
  caption: string;
  attachments: AttachmentPreview[];
}) {
  const limit = CAPTION_LIMITS[channel.provider];
  const over = limit !== undefined && caption.length > limit;
  const displayName =
    channel.name ?? PROVIDER_LABELS[channel.provider] ?? channel.provider;

  return (
    <div className="w-full max-w-[440px]">
      {over && (
        <div className="mb-1.5 flex justify-end">
          <span className="text-xs font-medium text-[#df1c41]">
            {caption.length - limit} characters over limit
          </span>
        </div>
      )}

      <div
        className={`rounded-lg border bg-white p-3 shadow-[0_1px_2px_rgba(10,13,20,0.06)] ${
          over ? "border-[#f8c9c9]" : "border-stroke"
        }`}
      >
        {/* Author row */}
        <div className="flex items-center gap-2">
          <ChannelAvatar option={channel} size={36} />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-ink">
              {displayName}
            </span>
            <span className="truncate text-xs text-soft">
              {channel.handle ? `${channel.handle} · ` : ""}Just now
            </span>
          </div>
          <span
            title={PROVIDER_LABELS[channel.provider] ?? channel.provider}
            className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-full border border-stroke bg-white"
          >
            <img
              src={PROVIDER_ICONS[channel.provider]}
              alt=""
              className="size-4"
            />
          </span>
        </div>

        {/* Body */}
        {caption && (
          <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-5 text-ink">
            {limit !== undefined && caption.length > limit ? (
              <>
                {caption.slice(0, limit)}
                <span className="bg-[#fdf2f2] text-[#df1c41]">
                  {caption.slice(limit)}
                </span>
              </>
            ) : (
              caption
            )}
          </p>
        )}

        {/* Attachments */}
        {attachments.length > 0 && (
          <div
            className={`mt-2.5 grid gap-1 overflow-hidden rounded-lg ${
              attachments.length === 1 ? "grid-cols-1" : "grid-cols-2"
            }`}
          >
            {attachments.slice(0, 4).map((a, i) => (
              <div key={a.url} className="relative">
                {a.type.startsWith("image/") ? (
                  <img
                    src={a.url}
                    alt={a.name}
                    className="h-40 w-full object-cover"
                  />
                ) : (
                  <video src={a.url} className="h-40 w-full object-cover" muted />
                )}
                {i === 3 && attachments.length > 4 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-lg font-semibold text-white">
                    +{attachments.length - 4}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Platform action row */}
        <ActionRow provider={channel.provider} />
      </div>
    </div>
  );
}

function ActionRow({ provider }: { provider: string }) {
  const actions =
    provider === "twitter"
      ? ["Reply", "Repost", "Like", "Share"]
      : provider === "linkedin"
        ? ["Like", "Comment", "Repost", "Send"]
        : ["Like", "Comment", "Share"];
  return (
    <div className="mt-3 flex items-center justify-around border-t border-stroke pt-2">
      {actions.map((a) => (
        <span key={a} className="text-xs font-medium text-soft">
          {a}
        </span>
      ))}
    </div>
  );
}
