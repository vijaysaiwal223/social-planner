"use client";

import { useSyncExternalStore } from "react";
import { AlertCircle, CheckCircle, InfoCircle, X } from "@untitledui/icons";
import { cx } from "@/utils/cx";

/**
 * Minimal toast system. Keeps the `toast.success(...)` / `<Toaster />` API the
 * app already used, so call sites did not need reworking, without pulling in
 * another dependency.
 */
type ToastVariant = "success" | "error" | "info";
type ToastItem = { id: number; variant: ToastVariant; message: string };

const DISMISS_AFTER_MS = 4000;

let nextId = 1;
const listeners = new Set<(items: ToastItem[]) => void>();
let items: ToastItem[] = [];
const emptyItems: ToastItem[] = [];

function subscribe(onStoreChange: () => void) {
    const listener = () => onStoreChange();
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function emit() {
    for (const listener of listeners) listener(items);
}

function push(variant: ToastVariant, message: string) {
    const id = nextId++;
    items = [...items, { id, variant, message }];
    emit();
    // The Toaster also renders a close button; this is just the auto-dismiss.
    setTimeout(() => dismiss(id), DISMISS_AFTER_MS);
    return id;
}

function dismiss(id: number) {
    items = items.filter((t) => t.id !== id);
    emit();
}

export const toast = {
    success: (message: string) => push("success", message),
    error: (message: string) => push("error", message),
    info: (message: string) => push("info", message),
    dismiss,
};

const variantStyles: Record<
    ToastVariant,
    { icon: typeof CheckCircle; iconColor: string }
> = {
    success: { icon: CheckCircle, iconColor: "text-fg-success-primary" },
    error: { icon: AlertCircle, iconColor: "text-fg-error-primary" },
    info: { icon: InfoCircle, iconColor: "text-fg-quaternary" },
};

export const Toaster = () => {
    const current = useSyncExternalStore(
        subscribe,
        () => items,
        () => emptyItems,
    );

    if (current.length === 0) return null;

    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2"
        >
            {current.map((item) => {
                const { icon: Icon, iconColor } = variantStyles[item.variant];
                return (
                    <div
                        key={item.id}
                        className={cx(
                            "pointer-events-auto flex items-start gap-2 rounded-lg border border-secondary bg-primary px-3 py-2.5",
                            "text-sm text-primary shadow-lg animate-in fade-in slide-in-from-bottom-2",
                            "w-[min(22rem,calc(100vw-2rem))]",
                        )}
                    >
                        <Icon aria-hidden className={cx("mt-0.5 size-4 shrink-0", iconColor)} />
                        <span className="min-w-0 flex-1">{item.message}</span>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={() => dismiss(item.id)}
                            className="text-fg-quaternary transition hover:text-fg-primary"
                        >
                            <X className="size-4" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
};

export default Toaster;
