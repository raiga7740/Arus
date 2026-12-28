import type { ComponentPropsWithoutRef } from "react";

const variants = {
  primary: "border-primary bg-primary text-on-primary enabled:hover:brightness-90",
  secondary: "border-control-border bg-surface text-foreground enabled:hover:bg-background",
} as const;

type ButtonVariant = keyof typeof variants;

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
};

export function Button({ variant = "primary", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={[
        "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-2 rounded-control border px-4 py-2 text-center font-medium transition-colors duration-[var(--duration-surface)] disabled:cursor-not-allowed disabled:border-control-border disabled:bg-background disabled:text-muted",
        variants[variant],
        className,
      ].filter(Boolean).join(" ")}
    />
  );
}

