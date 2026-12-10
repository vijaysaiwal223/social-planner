"use client";

import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/frontend/components/base/buttons/submit-button";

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
    <SubmitButton className="w-full" isLoading={pending} disabled={pending}>
      {pending ? pendingLabel : children}
    </SubmitButton>
  );
}
