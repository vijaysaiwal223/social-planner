"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { upload } from "@vercel/blob/client";
import {
  ChevronDown,
  FaceSmile,
  Link,
  MapPin,
  PaperClip,
  PencilSquare,
  Plus,
  Sparkles,
  Trash,
  XMark,
} from "@medusajs/icons";
import AddChannelDialog from "@/frontend/components/add-channel-dialog";
import ChannelMultiSelect, {
  channelKey,
  type ChannelOption,
} from "@/frontend/components/channel-multi-select";
import PostPreviews, {
  type AttachmentPreview,
} from "@/frontend/components/post-previews";
import { deleteDraft, getLatestDraft, savePost } from "@/app/actions";
import {
  ACCEPTED_ATTACHMENT_TYPES,
  captionLimitFor,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  PROVIDER_LABELS,
} from "@/shared/limits";

type Feedback = { kind: "success" | "error" | "info"; text: string } | null;

export default function Composer({
  profiles = [],
}: {
  profiles?: ChannelOption[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [selectOpen, setSelectOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [channelDialogOpen, setChannelDialogOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [publishMenuOpen, setPublishMenuOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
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
  const hasContent = title.trim() !== "" || caption.trim() !== "" || files.length > 0;

  // Object URLs for attachment previews.
  const attachmentPreviews: AttachmentPreview[] = useMemo(
    () =>
      files.map((f) => ({
        name: f.name,
        type: f.type,
        url: URL.createObjectURL(f),
      })),
    [files]
  );
  useEffect(() => {
    const urls = attachmentPreviews.map((a) => a.url);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [attachmentPreviews]);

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
        rejected.push(`${f.name} (over 20 MB)`);
        continue;
      }
      if (next.length >= MAX_ATTACHMENTS) {
        rejected.push(`${f.name} (max ${MAX_ATTACHMENTS} files)`);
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
    setTitle("");
    setCaption("");
    setFiles([]);
    setScheduleAt("");
    setDraftId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = (mode: "draft" | "schedule" | "publish", scheduledAt?: string) => {
    setPublishMenuOpen(false);
    setScheduleOpen(false);
    startTransition(async () => {
      // Upload attachments to Blob storage first — publishing needs each
      // file at a public URL (Instagram's API fetches media from one).
      let attachments: { name: string; type: string; size: number; url: string }[];
      try {
        attachments = await Promise.all(
          files.map(async (f) => {
            const blob = await upload(f.name, f, {
              access: "public",
              handleUploadUrl: "/api/blob/upload",
            });
            return { name: f.name, type: f.type, size: f.size, url: blob.url };
          })
        );
      } catch (err) {
        setFeedback({
          kind: "error",
          text: `Attachment upload failed: ${
            err instanceof Error ? err.message : "unknown error"
          }`,
        });
        return;
      }
      const result = await savePost({
        draftId,
        title,
        caption,
        attachments,
        targets: selectedChannels.map((c) => ({
          provider: c.provider,
          providerAccountId: c.providerAccountId,
        })),
        mode,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });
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
      if (failures.length === 0) {
        clearForm();
        setFeedback({ kind: "success", text: "Published to all channels." });
      } else {
        setFeedback({
          kind: "error",
          text: failures
            .map((f) => `${PROVIDER_LABELS[f.provider] ?? f.provider}: ${f.error}`)
            .join(" — "),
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
      setTitle(draft.title);
      setCaption(draft.caption);
      setSelected(draft.targets.map(channelKey));
      setFiles([]);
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

  const [minScheduleValue, setMinScheduleValue] = useState("");

  const openSchedulePopover = () => {
    const d = new Date(Date.now() + 5 * 60_000);
    d.setSeconds(0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    setMinScheduleValue(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    );
    setScheduleOpen((v) => !v);
    setPublishMenuOpen(false);
  };

  return (
    <div className="flex w-[1200px] max-w-full min-h-[800px] overflow-hidden rounded-xl border border-stroke bg-white">
      <AddChannelDialog
        open={channelDialogOpen}
        onClose={() => setChannelDialogOpen(false)}
        connected={[...new Set(profiles.map((p) => p.provider))]}
      />

      {/* ===== Left: composer form ===== */}
      <section className="flex w-1/2 flex-col border-r border-stroke bg-white">
        {/* Header */}
        <header className="flex h-14 shrink-0 items-center gap-3 bg-gradient-to-b from-[#dce3ff] to-white px-4 py-3">
          <img src="/icons/header-compose.svg" alt="" className="size-8" />
          <h1 className="text-base font-medium text-ink">Create a New Post</h1>
          {draftId && (
            <span className="rounded-full border border-stroke bg-white px-2 py-0.5 text-xs text-sub">
              Editing draft
            </span>
          )}
        </header>

        {/* Fields */}
        <div className="flex flex-1 flex-col gap-4 px-4 py-3">
          {/* Channels */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">Channels</span>
              <button
                type="button"
                onClick={() => setChannelDialogOpen(true)}
                className="flex items-center gap-2 rounded-md text-sm font-medium text-primary hover:opacity-80"
              >
                <Plus className="size-4" />
                Add channel
              </button>
            </div>
            <ChannelMultiSelect
              options={profiles}
              selected={selected}
              onChange={setSelected}
              open={selectOpen}
              onOpenChange={setSelectOpen}
            />
          </div>

          {/* Post title */}
          <div className="flex flex-col gap-2">
            <label htmlFor="title" className="text-sm font-medium text-ink">
              Post title
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter the post title"
              className="h-[34px] w-full rounded-lg border border-stroke bg-white px-3 text-sm text-ink outline-none placeholder:text-soft focus:border-primary"
            />
          </div>

          {/* Caption */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="caption" className="text-sm font-medium text-ink">
                Caption
              </label>
              <button
                type="button"
                className="flex items-center gap-1.5 rounded p-0.5 pr-1 text-sm font-medium text-ai hover:opacity-80"
              >
                <Sparkles className="size-4" />
                Compose with AI
              </button>
            </div>
            <div className="flex flex-col rounded-lg border border-stroke bg-weak">
              <textarea
                id="caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a caption to your post"
                className="h-[120px] w-full resize-none rounded-lg border border-stroke bg-white p-3 text-sm text-ink outline-none placeholder:text-soft focus:border-primary"
              />
              <div className="flex h-8 items-center justify-between px-2 py-1">
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Add emoji" className="text-[#525866] hover:opacity-75">
                    <FaceSmile className="size-4" />
                  </button>
                  <button type="button" aria-label="Add link" className="text-[#525866] hover:opacity-75">
                    <Link className="size-4" />
                  </button>
                  <button type="button" aria-label="Add location" className="text-[#525866] hover:opacity-75">
                    <MapPin className="size-4" />
                  </button>
                </div>
                <span
                  title={
                    selectedProviders.length > 0
                      ? `Tightest limit across ${selectedProviders
                          .map((p) => PROVIDER_LABELS[p] ?? p)
                          .join(", ")}`
                      : undefined
                  }
                  className={`rounded-full border px-2 py-1 text-xs leading-4 ${
                    remaining < 0
                      ? "border-[#f8c9c9] bg-[#fdf2f2] font-medium text-[#df1c41]"
                      : "border-stroke bg-white text-sub"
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
              <span className="text-sm font-medium text-ink">Attachments</span>
              <button
                type="button"
                className="flex items-center gap-1.5 rounded p-0.5 text-xs font-medium text-sub hover:opacity-80"
              >
                <img src="/icons/canva.svg" alt="" className="size-4" />
                Import from Canva
              </button>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center gap-4 rounded-md border border-dashed border-stroke bg-weak p-3 text-left hover:border-primary"
            >
              <PaperClip className="size-8 text-primary" />
              <span className="flex min-w-0 flex-col gap-2">
                <span className="text-xs font-medium leading-4 text-ink">
                  {files.length > 0
                    ? `${files.length} file${files.length > 1 ? "s" : ""} selected`
                    : "Attachments"}
                </span>
                <span className="truncate text-xs leading-4 text-soft">
                  {files.length > 0
                    ? files.map((f) => f.name).join(", ")
                    : "Click to upload images and videos (JPG, PNG, MP4, MOV)"}
                </span>
              </span>
              {files.length > 0 && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setFiles([]);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      setFiles([]);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }
                  }}
                  className="ml-auto shrink-0 rounded-md border border-stroke bg-white px-2 py-1 text-xs text-sub hover:bg-weak"
                >
                  Clear
                </span>
              )}
            </button>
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
            <p
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${
                feedback.kind === "error"
                  ? "border-[#f8c9c9] bg-[#fdf2f2] text-[#df1c41]"
                  : feedback.kind === "success"
                    ? "border-[#b8e5d2] bg-[#effaf6] text-[#176448]"
                    : "border-stroke bg-weak text-sub"
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>

        {/* Action panel */}
        <footer className="relative flex h-14 shrink-0 items-center justify-between border-t border-stroke bg-weak px-3 py-3">
          <div className="flex overflow-hidden rounded-lg bg-white shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9]">
            <button
              type="button"
              onClick={loadDraft}
              disabled={pending}
              className="flex size-8 items-center justify-center hover:bg-weak disabled:opacity-50"
              aria-label="Load latest draft"
              title="Load latest draft"
            >
              <PencilSquare className="size-5 text-[#525866]" />
            </button>
            <span className="w-px self-stretch bg-stroke" />
            <button
              type="button"
              onClick={onTrash}
              disabled={pending}
              className="flex size-8 items-center justify-center hover:bg-weak disabled:opacity-50"
              aria-label={draftId ? "Delete draft" : "Clear post"}
              title={draftId ? "Delete draft" : "Clear post"}
            >
              <Trash className="size-5 text-[#525866]" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => submit("draft")}
              disabled={pending || !hasContent}
              className="h-8 rounded-md bg-white px-3 text-sm font-medium text-ink shadow-[0_1px_2px_rgba(10,13,20,0.06),0_0_0_1px_#e2e4e9] hover:bg-weak disabled:opacity-50"
            >
              Save draft
            </button>
            <div className="flex h-8 overflow-hidden rounded-md bg-cta shadow-[0_1px_2px_rgba(10,13,20,0.1)]">
              <button
                type="button"
                onClick={openSchedulePopover}
                disabled={pending}
                className="px-3 text-sm font-medium text-white hover:bg-[#e06f22] disabled:opacity-70"
              >
                {pending ? "Working…" : "Schedule"}
              </button>
              <span className="w-px self-stretch bg-cta-line" />
              <button
                type="button"
                onClick={() => {
                  setPublishMenuOpen((v) => !v);
                  setScheduleOpen(false);
                }}
                disabled={pending}
                className="flex w-8 items-center justify-center hover:bg-[#e06f22] disabled:opacity-70"
                aria-label="More publishing options"
              >
                <ChevronDown className="size-4 text-white" />
              </button>
            </div>
          </div>

          {/* Schedule popover */}
          {scheduleOpen && (
            <div className="absolute bottom-full right-3 z-30 mb-2 w-72 rounded-lg border border-stroke bg-white p-3 shadow-[0_8px_24px_rgba(10,13,20,0.12)]">
              <label
                htmlFor="schedule-at"
                className="mb-2 block text-sm font-medium text-ink"
              >
                Schedule for
              </label>
              <input
                id="schedule-at"
                type="datetime-local"
                value={scheduleAt}
                min={minScheduleValue}
                onChange={(e) => setScheduleAt(e.target.value)}
                className="mb-3 w-full rounded-md border border-stroke px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleOpen(false)}
                  className="h-8 rounded-md bg-white px-3 text-sm font-medium text-ink shadow-[0_0_0_1px_#e2e4e9] hover:bg-weak"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!scheduleAt || pending}
                  onClick={() => submit("schedule", scheduleAt)}
                  className="h-8 rounded-md bg-cta px-3 text-sm font-medium text-white hover:bg-[#e06f22] disabled:opacity-50"
                >
                  Confirm
                </button>
              </div>
            </div>
          )}

          {/* Publish-now menu */}
          {publishMenuOpen && (
            <div className="absolute bottom-full right-3 z-30 mb-2 w-44 rounded-lg border border-stroke bg-white py-1 shadow-[0_8px_24px_rgba(10,13,20,0.12)]">
              <button
                type="button"
                onClick={() => submit("publish")}
                disabled={pending}
                className="w-full px-3 py-2 text-left text-sm font-medium text-ink hover:bg-weak disabled:opacity-50"
              >
                Publish now
              </button>
            </div>
          )}
        </footer>
      </section>

      {/* ===== Right: post preview ===== */}
      <section className="flex w-1/2 flex-col bg-white">
        <header className="flex h-14 shrink-0 items-center gap-3 bg-gradient-to-b from-[#ffecd4] to-white px-4 py-3">
          <img src="/icons/header-preview.svg" alt="" className="size-8" />
          <h2 className="text-base font-medium text-ink">Post Preview</h2>
          <button
            type="button"
            className="ml-auto flex size-7 items-center justify-center rounded-lg border border-stroke bg-white hover:bg-weak"
            aria-label="Close preview"
          >
            <XMark className="size-4 text-[#525866]" />
          </button>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden px-4 py-3">
          {hasContent && selectedChannels.length > 0 ? (
            <PostPreviews
              channels={selectedChannels}
              caption={caption}
              attachments={attachmentPreviews}
            />
          ) : (
            <>
              <img src="/icons/preview-badge.svg" alt="" className="size-16" />
              <div className="flex flex-col items-center gap-2">
                <p className="text-base font-medium text-ink">
                  No preview available
                </p>
                <p className="max-w-[485px] text-center text-sm text-sub">
                  {hasContent && selectedChannels.length === 0
                    ? "Select a channel above to see how your post will appear."
                    : "Start composing your post to see how it will appear on different platforms."}
                </p>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
