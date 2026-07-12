"use client";

import { useFormStatus } from "react-dom";
import { Spinner } from "@/frontend/components/auth-form";

/** Submit button that disables itself and shows a spinner while its form is pending. */
export default function PendingButton({
  pendingLabel,
  children,
}: {
  pendingLabel: string;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-ink text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending && <Spinner />}
      {pending ? pendingLabel : children}
    </button>
  );
}
