"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/button";

type SubmitButtonProps = {
  children: string;
  pendingLabel: string;
  variant?: "primary" | "secondary";
  className?: string;
};

export function SubmitButton({
  children,
  pendingLabel,
  variant,
  className,
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant={variant} disabled={pending} className={className}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
