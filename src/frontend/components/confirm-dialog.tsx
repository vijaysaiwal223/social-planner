"use client";

import type { ReactNode } from "react";
import { Dialog, Modal, ModalOverlay } from "@/frontend/components/application/modals/modal";
import { Button } from "@/frontend/components/base/buttons/button";

/**
 * Confirmation dialog. Replaces Medusa's `Prompt`, which bundled trigger +
 * content; here the trigger stays at the call site and this owns only the
 * confirmation surface.
 */
export default function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  isPending = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  isPending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <ModalOverlay isOpen={open} onOpenChange={onOpenChange} isDismissable>
      <Modal className="max-w-[420px]">
        <Dialog>
          <div className="flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-base font-medium text-primary">{title}</h2>
              <p className="text-sm text-tertiary">{description}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                color="secondary"
                size="sm"
                isDisabled={isPending}
                onPress={() => onOpenChange(false)}
              >
                {cancelLabel}
              </Button>
              <Button
                color="primary-destructive"
                size="sm"
                isDisabled={isPending}
                onPress={onConfirm}
              >
                {confirmLabel}
              </Button>
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
