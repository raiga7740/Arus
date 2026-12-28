import type { ComponentPropsWithoutRef } from "react";

type InputProps = ComponentPropsWithoutRef<"input"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  requiredOnSubmit?: boolean;
};

export function Input({
  id,
  label,
  hint,
  error,
  className,
  requiredOnSubmit,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: InputProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const description = [error && errorId, hint && hintId, describedBy].filter(Boolean).join(" ");

  return (
    <div className="grid min-w-0 gap-2">
      <label className="font-medium" htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        aria-required={requiredOnSubmit || props["aria-required"]}
        data-required-on-submit={requiredOnSubmit || undefined}
        aria-describedby={description || undefined}
        aria-invalid={error ? true : invalid}
        className={[
          "min-h-[44px] w-full min-w-0 rounded-control border bg-surface px-3 py-2 text-foreground placeholder:text-muted",
          error ? "border-expense" : "border-control-border",
          className,
        ].filter(Boolean).join(" ")}
      />
      {hint && <p id={hintId} className="text-meta">{hint}</p>}
      {error && <p id={errorId} className="text-sm font-medium text-expense">{error}</p>}
    </div>
  );
}
