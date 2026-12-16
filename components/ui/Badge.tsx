import type { HTMLAttributes, ReactNode } from "react";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  children: ReactNode;
  tone?: "green" | "gray" | "coral";
};

export function Badge({
  children,
  tone = "green",
  className = "",
  ...props
}: BadgeProps) {
  const tones = {
    green: "bg-mint text-green",
    gray: "bg-ink/[0.06] text-ink/70",
    coral: "bg-coral/20 text-[#9A4D1F]",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${tones[tone]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
