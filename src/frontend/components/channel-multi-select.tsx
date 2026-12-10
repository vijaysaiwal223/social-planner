"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { ChevronSelectorVertical } from "@untitledui/icons";
import { CheckboxBase } from "@/frontend/components/base/checkbox/checkbox";
import { PROVIDER_ICONS, PROVIDER_LABELS } from "@/shared/limits";

export type ChannelOption = {
  provider: string;
  providerAccountId: string;
  name: string | null;
  handle: string | null;
  image: string | null;
};

export const channelKey = (c: { provider: string; providerAccountId: string }) =>
  `${c.provider}:${c.providerAccountId}`;

export default function ChannelMultiSelect({
  options,
  selected,
  onChange,
  open,
  onOpenChange,
}: {
  options: ChannelOption[];
  selected: string[];
  onChange: (keys: string[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toggle = (key: string) =>
    onChange(
      selected.includes(key)
        ? selected.filter((k) => k !== key)
        : [...selected, key]
    );

  const selectedOptions = options.filter((o) => selected.includes(channelKey(o)));
  const hasOptions = options.length > 0;

  // Close on outside click / Escape. The panel is positioned relative to the
  // wrapper, so it does not need the popover library's trigger measurement.
  const wrapperRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        disabled={!hasOptions}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className="flex min-h-8 w-full items-center justify-between gap-2 rounded-md border border-secondary bg-primary py-1 pl-2 pr-2 text-left text-sm outline-none focus:border-brand disabled:cursor-not-allowed disabled:bg-secondary"
      >
        {selectedOptions.length === 0 ? (
          <span className="pl-1 text-quaternary">
            {hasOptions
              ? "Select the channel to post"
              : "No channels connected — add one above"}
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            {selectedOptions.map((o) => (
              <span
                key={channelKey(o)}
                className="flex items-center gap-1.5 rounded-full border border-secondary bg-secondary py-0.5 pl-0.5 pr-2"
              >
                <ChannelAvatar option={o} size={20} />
                <span className="text-xs font-medium text-primary">
                  {o.name ?? PROVIDER_LABELS[o.provider] ?? o.provider}
                </span>
              </span>
            ))}
          </span>
        )}
        <ChevronSelectorVertical className="size-5 shrink-0 text-quaternary" />
      </button>

      {hasOptions && open && (
        <div
          role="listbox"
          aria-label="Connected channels"
          aria-multiselectable="true"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-lg border border-secondary bg-primary p-1 shadow-lg"
        >
          {options.map((o) => {
            const key = channelKey(o);
            const isSelected = selected.includes(key);
            return (
              <button
                key={key}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => toggle(key)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-secondary_hover"
              >
                <CheckboxBase isSelected={isSelected} className="pointer-events-none" />
                <ChannelAvatar option={o} size={28} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium text-primary">
                    {o.name ?? PROVIDER_LABELS[o.provider] ?? o.provider}
                  </span>
                  <span className="truncate text-xs text-tertiary">
                    {o.handle ?? PROVIDER_LABELS[o.provider] ?? o.provider}
                  </span>
                </span>
                <img
                  src={PROVIDER_ICONS[o.provider]}
                  alt={PROVIDER_LABELS[o.provider] ?? o.provider}
                  className="ml-auto size-4 shrink-0"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ChannelAvatar({
  option,
  size,
}: {
  option: ChannelOption;
  size: number;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageSrc =
    option.provider === "linkedin" && option.image
      ? `/api/channel-avatar?id=${encodeURIComponent(option.providerAccountId)}`
      : option.image;
  if (imageSrc && failedUrl !== imageSrc) {
    return (
      <img
        src={imageSrc}
        alt=""
        width={size}
        height={size}
        onError={() => setFailedUrl(imageSrc)}
        className="max-w-none shrink-0 rounded-full border border-secondary bg-secondary object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const initials = (option.name ?? PROVIDER_LABELS[option.provider] ?? "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full border border-secondary bg-secondary text-xs font-semibold text-secondary"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}
