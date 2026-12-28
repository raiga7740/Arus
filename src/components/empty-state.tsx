import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
};

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="grid justify-items-start gap-3 rounded-card border border-border bg-surface p-6">
      {icon}
      <h2>{title}</h2>
      <p className="max-w-prose text-muted">{description}</p>
      {action}
    </div>
  );
}
