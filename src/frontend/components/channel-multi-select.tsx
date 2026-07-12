"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef } from "react";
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
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  const toggle = (key: string) =>
    onChange(
      selected.includes(key)
        ? selected.filter((k) => k !== key)
        : [...selected, key]
    );

  const selectedOptions = options.filter((o) => selected.includes(channelKey(o)));
  const hasOptions = options.length > 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={!hasOptions}
        onClick={() => onOpenChange(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex min-h-8 w-full items-center justify-between gap-2 rounded-md border border-stroke bg-white py-1 pl-2 pr-2 text-left text-sm outline-none focus:border-primary disabled:cursor-not-allowed disabled:bg-weak"
      >
        {selectedOptions.length === 0 ? (
          <span className="pl-1 text-soft">
            {hasOptions
              ? "Select the channel to post"
              : "No channels connected — add one above"}
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            {selectedOptions.map((o) => (
              <span
                key={channelKey(o)}
                className="flex items-center gap-1.5 rounded-full border border-stroke bg-weak py-0.5 pl-0.5 pr-2"
              >
                <ChannelAvatar option={o} size={20} />
                <span className="text-xs font-medium text-ink">
                  {o.name ?? PROVIDER_LABELS[o.provider] ?? o.provider}
                </span>
              </span>
            ))}
          </span>
        )}
        <img src="/icons/triangles.svg" alt="" className="size-5 shrink-0" />
      </button>

      {open && hasOptions && (
        <ul
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-lg border border-stroke bg-white py-1 shadow-[0_8px_24px_rgba(10,13,20,0.12)]"
        >
          {options.map((o) => {
            const key = channelKey(o);
            const isSelected = selected.includes(key);
            return (
              <li key={key} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-weak"
                >
                  <span
                    className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                      isSelected
                        ? "border-primary bg-primary"
                        : "border-stroke bg-white"
                    }`}
                  >
                    {isSelected && (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path
                          d="M1.5 5.5L4 8L8.5 2.5"
                          stroke="white"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                  <ChannelAvatar option={o} size={28} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium text-ink">
                      {o.name ?? PROVIDER_LABELS[o.provider] ?? o.provider}
                    </span>
                    <span className="truncate text-xs text-sub">
                      {o.handle ?? PROVIDER_LABELS[o.provider] ?? o.provider}
                    </span>
                  </span>
                  <img
                    src={PROVIDER_ICONS[o.provider]}
                    alt={PROVIDER_LABELS[o.provider] ?? o.provider}
                    className="ml-auto size-4 shrink-0"
                  />
                </button>
              </li>
            );
          })}
        </ul>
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
  if (option.image) {
    return (
      <img
        src={option.image}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full border border-stroke object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <img
      src={PROVIDER_ICONS[option.provider]}
      alt=""
      className="shrink-0"
      style={{ width: size * 0.8, height: size * 0.8 }}
    />
  );
}
