/** Per-platform caption character limits. */
export const CAPTION_LIMITS: Record<string, number> = {
  twitter: 280,
  linkedin: 3000,
  facebook: 63206,
  instagram: 2200,
};

/** Shown when no channel is selected (matches the design's default). */
export const DEFAULT_CAPTION_LIMIT = 3000;

export const PROVIDER_LABELS: Record<string, string> = {
  facebook: "Facebook",
  linkedin: "LinkedIn",
  twitter: "X (Twitter)",
  instagram: "Instagram",
};

export const PROVIDER_ICONS: Record<string, string> = {
  facebook: "/icons/facebook.svg",
  linkedin: "/icons/linkedin.svg",
  twitter: "/icons/x-logo.svg",
  instagram: "/icons/instagram.svg",
};

/** The tightest limit across the selected providers. */
export function captionLimitFor(providers: string[]): number {
  const limits = providers
    .map((p) => CAPTION_LIMITS[p])
    .filter((n): n is number => typeof n === "number");
  return limits.length > 0 ? Math.min(...limits) : DEFAULT_CAPTION_LIMIT;
}

// A single JPEG works across all supported publishing APIs.
export const MAX_ATTACHMENTS = 1;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // X image upload limit
export const ACCEPTED_ATTACHMENT_TYPES = [
  "image/jpeg",
];
