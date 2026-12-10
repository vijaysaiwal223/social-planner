"use client";

/* eslint-disable @next/next/no-img-element */

import { signIn } from "next-auth/react";
import { CheckCircle, ShieldTick } from "@untitledui/icons";
import { Dialog, Modal, ModalOverlay } from "@/frontend/components/application/modals/modal";
import { Button } from "@/frontend/components/base/buttons/button";

const PLATFORMS = [
  {
    id: "linkedin",
    name: "LinkedIn",
    subtitle: "Business Page or Profile",
    icon: "/icons/linkedin.svg",
  },
  {
    id: "facebook",
    name: "Facebook",
    subtitle: "Business Page",
    icon: "/icons/facebook.svg",
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    subtitle: "Business or Creator",
    icon: "/icons/x-logo.svg",
  },
  {
    id: "instagram",
    name: "Instagram",
    subtitle: "Business or Creator",
    icon: "/icons/instagram.svg",
  },
] as const;

export default function AddChannelDialog({
  open,
  onClose,
  connected = [],
  redirectBase = "/",
}: {
  open: boolean;
  onClose: () => void;
  connected?: string[];
  /** Page to land on (with ?connected=<provider>) after the OAuth flow. */
  redirectBase?: string;
}) {
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(next) => !next && onClose()}
      isDismissable
    >
      <Modal className="max-w-[560px]">
        <Dialog>
          <div className="flex items-center gap-2 border-b border-secondary px-4 py-3">
            <ShieldTick className="size-5 text-fg-success-primary" />
            <h2 className="text-base font-medium text-primary">
              Authorized channels
            </h2>
          </div>

          <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
            <p className="text-sm text-tertiary">
              Select platforms you wish to connect to this Sketchnote group. Add
              accounts you wish to classify into this group.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PLATFORMS.map((p) => (
                <Button
                  key={p.id}
                  color="secondary"
                  onPress={() =>
                    signIn(p.id, { redirectTo: `${redirectBase}?connected=${p.id}` })
                  }
                  className="h-auto w-full justify-start gap-3 p-2 text-left font-normal"
                >
                  <img src={p.icon} alt="" className="size-5 shrink-0" />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium leading-5 text-primary">
                      {p.name}
                    </span>
                    <span className="text-xs leading-4 text-tertiary">
                      {p.subtitle}
                    </span>
                  </span>
                  {connected.includes(p.id) && (
                    <CheckCircle
                      aria-label="Connected"
                      className="ml-auto size-4 shrink-0 text-fg-success-primary"
                    />
                  )}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex justify-end border-t border-secondary px-4 py-3">
            <Button color="secondary" onPress={onClose}>
              Discard
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
