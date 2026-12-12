"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ChevronDown,
  Paperclip,
  Edit01,
  Plus,
  Trash01,
  X,
} from "@untitledui/icons";
import { Alert } from "@/frontend/components/base/alert/alert";
import { Button } from "@/frontend/components/base/buttons/button";
import { Label } from "@/frontend/components/base/input/label";
import { TextArea } from "@/frontend/components/base/textarea/textarea";
import { cx } from "@/utils/cx";
import AddChannelDialog from "@/frontend/components/add-channel-dialog";
import ChannelMultiSelect, {
  channelKey,
  type ChannelOption,
} from "@/frontend/components/channel-multi-select";
import PostPreviews, {
  type AttachmentPreview,
} from "@/frontend/components/post-previews";
import { deleteDraft, getLatestDraft, savePost, type DraftForComposer, type SavePostResult } from "@/app/actions";
import {
  ACCEPTED_ATTACHMENT_TYPES,
  captionLimitFor,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  PROVIDER_LABELS,
} from "@/shared/limits";

type Feedback = { kind: "success" | "error" | "info"; text: string } | null;

/** Format a Date for <input type="datetime-local">, which expects local time. */
function toLocalInputValue(d: Date | null): string {
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Composer({
  profiles = [],
  initialDraft = null,
}: {
  profiles?: ChannelOption[];
  initialDraft?: DraftForComposer | null;
}) {
  const [selected, setSelected] = useState<string[]>(
    () => initialDraft?.targets.map(channelKey) ?? []
  );
  const [selectOpen, setSelectOpen] = useState(false);
  const [caption, setCaption] = useState(initialDraft?.caption ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [savedAttachments, setSavedAttachments] = useState(
    initialDraft?.attachments ?? []
  );
  const [channelDialogOpen, setChannelDialogOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState<Date | null>(null);
  const [publishMenuOpen, setPublishMenuOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(initialDraft?.id ?? null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedChannels = useMemo(
    () => profiles.filter((p) => selected.includes(channelKey(p))),
    [profiles, selected]
  );
  const selectedProviders = useMemo(
    () => [...new Set(selectedChannels.map((c) => c.provider))],
    [selectedChannels]
  );

  const limit = captionLimitFor(selectedProviders);
  const remaining = limit - caption.length;
  const hasContent =
    caption.trim() !== "" || files.length > 0 || savedAttachments.length > 0;

  // Object URLs for attachment previews.
  const filePreviews: AttachmentPreview[] = useMemo(
    () =>
      files.map((f) => ({
        name: f.name,
        type: f.type,
        url: URL.createObjectURL(f),
      })),
    [files]
  );
  useEffect(() => {
    const urls = filePreviews.map((a) => a.url);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [filePreviews]);
  const attachmentPreviews = [
    ...savedAttachments.map((a) => ({ name: a.name, type: a.type, url: a.url })),
    ...filePreviews,
  ];

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    const rejected: string[] = [];
    for (const f of Array.from(list)) {
      if (!ACCEPTED_ATTACHMENT_TYPES.includes(f.type)) {
        rejected.push(`${f.name} (unsupported type)`);
        continue;
      }
      if (f.size > MAX_ATTACHMENT_BYTES) {
        rejected.push(`${f.name} (over 5 MB)`);
        continue;
      }
      if (next.length + savedAttachments.length >= MAX_ATTACHMENTS) {
        rejected.push(`${f.name} (one attachment per post)`);
        continue;
      }
      next.push(f);
    }
    setFiles(next);
    setFeedback(
      rejected.length > 0
        ? { kind: "error", text: `Skipped: ${rejected.join(", ")}` }
        : null
    );
  };

  const clearForm = () => {
    setSelected([]);
    setCaption("");
    setFiles([]);
    setSavedAttachments([]);
    setScheduleAt(null);
    setDraftId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = (mode: "draft" | "schedule" | "publish", scheduledAt?: string) => {
    setPublishMenuOpen(false);
    setScheduleOpen(false);
    startTransition(async () => {
      // Upload attachments to public storage first — publishing needs each
      // file at a public URL (also used directly by Meta's publishing APIs).
      let attachments: { name: string; type: string; size: number; url: string }[];
      try {
        const uploaded = await Promise.all(
          files.map(async (f) => {
            const prepared = await fetch("/api/storage/upload", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ type: f.type, size: f.size }),
            });
            const details = await prepared.json();
            if (!prepared.ok)
              throw new Error(details.error ?? "Could not prepare image upload.");
            const uploaded = await fetch(details.uploadUrl, {
              method: "PUT",
              headers: { "Content-Type": f.type },
              body: f,
            });
            if (!uploaded.ok)
              throw new Error(`Storage rejected the image (${uploaded.status}).`);
            return { name: f.name, type: f.type, size: f.size, url: details.publicUrl as string };
          })
        );
        attachments = [...savedAttachments, ...uploaded];
      } catch (err) {
        const reason = err instanceof Error ? err.message : "unknown error";
        setFeedback({
          kind: "error",
          text: `Attachment upload failed: ${reason}`,
        });
        return;
      }
      let result: SavePostResult;
      try {
        result = await savePost({
          draftId,
          title: "",
          caption,
          attachments,
          targets: selectedChannels.map((c) => ({
            provider: c.provider,
            providerAccountId: c.providerAccountId,
          })),
          mode,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        });
      } catch {
        setFeedback({
          kind: "error",
          text: "The server could not confirm this post. Check the calendar and your channels before trying again.",
        });
        return;
      }
      if (!result.ok) {
        setFeedback({ kind: "error", text: result.error });
        return;
      }
      if (mode === "draft") {
        setDraftId(result.postId);
        setFeedback({ kind: "success", text: "Draft saved." });
        return;
      }
      if (mode === "schedule") {
        clearForm();
        setFeedback({
          kind: "success",
          text: `Post scheduled for ${new Date(scheduledAt!).toLocaleString()}.`,
        });
        return;
      }
      // publish
      const failures = (result.results ?? []).filter((r) => !r.ok);
      // The server created a post record even when a provider failed. A new
      // submit would create another record and could duplicate a timed-out post.
      clearForm();
      if (failures.length === 0) {
        setFeedback({ kind: "success", text: "Published to all channels." });
      } else {
        setFeedback({
          kind: "error",
          text: failures
            .map((f) => `${PROVIDER_LABELS[f.provider] ?? f.provider}: ${f.error}`)
            .join(" — ") + " Check the calendar before retrying failed channels.",
        });
      }
    });
  };

  const loadDraft = () => {
    startTransition(async () => {
      const draft = await getLatestDraft();
      if (!draft) {
        setFeedback({ kind: "info", text: "No saved drafts yet." });
        return;
      }
      setDraftId(draft.id);
      setCaption(draft.caption);
      setSelected(draft.targets.map(channelKey));
      setFiles([]);
      setSavedAttachments(draft.attachments);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFeedback({ kind: "info", text: "Loaded your latest draft." });
    });
  };

  const onTrash = () => {
    if (draftId) {
      startTransition(async () => {
        await deleteDraft(draftId);
        clearForm();
        setFeedback({ kind: "info", text: "Draft deleted." });
      });
    } else {
      clearForm();
      setFeedback(null);
    }
  };

  const [minScheduleValue, setMinScheduleValue] = useState<Date | undefined>();
  const actionsRef = useRef<HTMLDivElement>(null);

  // Close the schedule/publish popovers on outside click or Escape.
  useEffect(() => {
    if (!scheduleOpen && !publishMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!actionsRef.current?.contains(e.target as Node)) {
        setScheduleOpen(false);
        setPublishMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setScheduleOpen(false);
        setPublishMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [scheduleOpen, publishMenuOpen]);

  const openSchedulePopover = () => {
    const d = new Date(Date.now() + 5 * 60_000);
    d.setSeconds(0, 0);
    setMinScheduleValue(d);
    setScheduleOpen((v) => !v);
    setPublishMenuOpen(false);
  };

  return (
    <div className="flex w-[1200px] max-w-full min-h-[800px] overflow-hidden rounded-xl border border-secondary bg-primary">
      <AddChannelDialog
        open={channelDialogOpen}
        onClose={() => setChannelDialogOpen(false)}
        connected={[...new Set(profiles.map((p) => p.provider))]}
      />

      {/* ===== Left: composer form ===== */}
      <section className="flex w-1/2 flex-col border-r border-secondary bg-primary">
        {/* Header */}
        <header className="flex h-14 shrink-0 items-center gap-3 bg-gradient-to-b from-bg-secondary to-bg-primary px-4 py-3">
          <img src="/icons/header-compose.svg" alt="" className="size-8" />
          <h1 className="text-base font-medium text-primary">Create a New Post</h1>
          {draftId && (
            <span className="rounded-full border border-secondary bg-primary px-2 py-0.5 text-xs text-tertiary">
              Editing draft
            </span>
          )}
        </header>

        {/* Fields */}
        <div className="flex flex-1 flex-col gap-4 px-4 py-3">
          {/* Channels */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-sm font-medium text-primary">Channels</Label>
              <Button
                color="link-color"
                size="sm"
                iconLeading={Plus}
                onPress={() => setChannelDialogOpen(true)}
              >
                Add channel
              </Button>
            </div>
            <ChannelMultiSelect
              options={profiles}
              selected={selected}
              onChange={setSelected}
              open={selectOpen}
              onOpenChange={setSelectOpen}
            />
          </div>

          {/* Caption */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="caption" className="text-sm font-medium text-primary">
                Caption
              </Label>
            </div>
            <div className="flex flex-col rounded-lg border border-secondary bg-primary">
              <TextArea
                id="caption"
                value={caption}
                onChange={setCaption}
                placeholder="Write a caption to your post"
                textAreaClassName="h-[120px] w-full resize-none border-none bg-transparent p-3 text-sm text-primary shadow-none ring-0 placeholder:text-quaternary"
              />
              <div className="flex h-8 items-center justify-between px-2 py-1">
                <span className="text-xs text-quaternary">Text for LinkedIn, X and Facebook; media for Instagram</span>
                <span
                  title={
                    selectedProviders.length > 0
                      ? `Tightest limit across ${selectedProviders
                        .map((p) => PROVIDER_LABELS[p] ?? p)
                        .join(", ")}`
                      : undefined
                  }
                  className={`rounded-full border px-2 py-1 text-xs leading-4 ${remaining < 0
                      ? "border-error bg-error-primary font-medium text-error-primary"
                      : "border-secondary bg-primary text-tertiary"
                    }`}
                >
                  {remaining}
                </span>
              </div>
            </div>
          </div>

          {/* Attachments */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-primary">Attachments</span>
              <span className="text-xs text-quaternary">Instagram: one JPEG, up to 8 MB</span>
            </div>
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className="flex w-full cursor-pointer items-center gap-4 rounded-md border border-dashed border-secondary bg-primary p-3 text-left hover:border-brand"
            >
              <Paperclip className="size-8 text-brand-secondary" />
              <span className="flex min-w-0 flex-col gap-2">
                <span className="text-xs font-medium leading-4 text-primary">
                  {attachmentPreviews.length > 0
                    ? `${attachmentPreviews.length} file${attachmentPreviews.length > 1 ? "s" : ""} selected`
                    : "Attachments"}
                </span>
                <span className="truncate text-xs leading-4 text-quaternary">
                  {attachmentPreviews.length > 0
                    ? attachmentPreviews.map((f) => f.name).join(", ")
                    : "Click to upload a JPEG image"}
                </span>
              </span>
              {attachmentPreviews.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear attachments"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFiles([]);
                    setSavedAttachments([]);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="ml-auto flex size-6 shrink-0 items-center justify-center rounded border border-secondary bg-primary transition hover:bg-secondary_hover"
                >
                  <X className="size-4 text-tertiary" />
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_ATTACHMENT_TYPES.join(",")}
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
          </div>

          {/* Feedback */}
          {feedback && (
            <Alert variant={feedback.kind} className="text-xs">
              {feedback.text}
            </Alert>
          )}
        </div>

        {/* Action panel */}
        <footer className="relative flex h-14 shrink-0 items-center justify-between border-t border-secondary bg-secondary px-3 py-3">
          <div className="flex overflow-hidden rounded-lg bg-primary shadow-xs">
            <button
              type="button"
              onClick={loadDraft}
              disabled={pending}
              className="flex size-8 items-center justify-center transition hover:bg-secondary_hover disabled:opacity-50"
              aria-label="Load latest draft"
              title="Load latest draft"
            >
              <Edit01 className="size-5 text-tertiary" />
            </button>
            <span className="w-px self-stretch bg-border-secondary" />
            <button
              type="button"
              onClick={onTrash}
              disabled={pending}
              className="flex size-8 items-center justify-center transition hover:bg-secondary_hover disabled:opacity-50"
              aria-label={draftId ? "Delete draft" : "Clear post"}
              title={draftId ? "Delete draft" : "Clear post"}
            >
              <Trash01 className="size-5 text-tertiary" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              color="secondary"
              onPress={() => submit("draft")}
              isDisabled={pending || !hasContent}
            >
              Save draft
            </Button>
            <div ref={actionsRef} className="relative">
              <div className="flex h-8 overflow-hidden rounded-md bg-primary-solid shadow-xs">
                <button
                  type="button"
                  onClick={openSchedulePopover}
                  disabled={pending}
                  className="px-3 text-sm font-medium text-white hover:opacity-90 disabled:opacity-70"
                >
                  {pending ? "Working…" : "Schedule"}
                </button>
                <span className="w-px self-stretch bg-border-secondary" />
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setPublishMenuOpen((v) => !v);
                    setScheduleOpen(false);
                  }}
                  className="flex w-8 items-center justify-center hover:opacity-90 disabled:opacity-70"
                  aria-label="More publishing options"
                  aria-expanded={publishMenuOpen}
                >
                  <ChevronDown className="size-4 text-white" />
                </button>
              </div>

              {scheduleOpen && (
                <div className="absolute bottom-full right-0 z-40 mb-2 w-72 rounded-lg border border-secondary bg-primary p-3 shadow-lg">
                  <Label htmlFor="schedule-at" className="mb-2 block text-sm font-medium text-primary">
                    Schedule for
                  </Label>
                  {/* Native datetime-local: the schedule needs date *and* time,
                      which React Aria's date picker does not cover in one field. */}
                  <input
                    id="schedule-at"
                    type="datetime-local"
                    value={toLocalInputValue(scheduleAt)}
                    min={toLocalInputValue(minScheduleValue ?? null)}
                    onChange={(e) =>
                      setScheduleAt(e.target.value ? new Date(e.target.value) : null)
                    }
                    className="mb-3 w-full rounded-md border border-secondary bg-primary px-2.5 py-1.5 text-sm text-primary outline-none focus:ring-2 focus:ring-brand"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      color="secondary"
                      size="sm"
                      onPress={() => setScheduleOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      isDisabled={!scheduleAt || pending}
                      onPress={() => submit("schedule", scheduleAt!.toISOString())}
                    >
                      Confirm
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-tertiary">
                    Scheduled posts are checked about every five minutes.
                  </p>
                </div>
              )}

              {publishMenuOpen && (
                <div
                  role="menu"
                  className="absolute bottom-full right-0 z-40 mb-2 w-44 overflow-hidden rounded-lg border border-secondary bg-primary p-1 shadow-lg"
                >
                  <button
                    type="button"
                    onClick={() => submit("publish")}
                    disabled={pending}
                    className={cx(
                      "w-full rounded-md px-2 py-2 text-left text-sm text-primary hover:bg-secondary_hover",
                      pending && "pointer-events-none opacity-50",
                    )}
                  >
                    Publish now
                  </button>
                </div>
              )}
            </div>
          </div>
        </footer>
      </section>

      {/* ===== Right: post preview ===== */}
      <section className="flex w-1/2 flex-col bg-primary">
        <header className="flex h-14 shrink-0 items-center gap-3 bg-gradient-to-b  from-bg-secondary to-bg-primary px-4 py-3">
          <img src="/icons/header-preview.svg" alt="" className="size-8" />
          <h2 className="text-base font-medium text-primary">Post Preview</h2>

        </header>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden px-4 py-3">
          {selectedChannels.length > 0 ? (
            <PostPreviews
              channels={selectedChannels}
              caption={caption}
              attachments={attachmentPreviews}
            />
          ) : (
            <>
              <img src="/icons/preview-badge.svg" alt="" className="size-16" />
              <div className="flex flex-col items-center gap-2">
                <p className="text-base font-medium text-primary">
                  No preview available
                </p>
                <p className="max-w-[485px] text-center text-sm text-tertiary">
                  {hasContent && selectedChannels.length === 0
                    ? "Select a channel above to see how your post will appear."
                    : "Select a channel above to see its profile preview."}
                </p>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
