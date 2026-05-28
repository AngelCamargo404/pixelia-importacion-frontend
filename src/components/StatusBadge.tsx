import type { ReactNode } from "react";
import type { StatusTone } from "../lib/types";

type StatusBadgeProps = {
  tone: StatusTone;
  children: ReactNode;
};

export function StatusBadge({ tone, children }: StatusBadgeProps) {
  return <span className={`status-chip status-chip-${tone}`}>{children}</span>;
}