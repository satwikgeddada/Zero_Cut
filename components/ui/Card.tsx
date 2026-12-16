import type { HTMLAttributes, ReactNode } from "react";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function Card({ children, className = "", ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-ink/[0.08] bg-white shadow-sm ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
