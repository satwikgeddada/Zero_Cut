import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

type BaseProps = {
  children: ReactNode;
  variant?: "primary" | "secondary";
};

type ButtonProps = BaseProps &
  ButtonHTMLAttributes<HTMLButtonElement>;

type LinkButtonProps = BaseProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
  };

const styles =
  "inline-flex items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-green focus:ring-offset-2";

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  const variants = {
    primary: "bg-green text-white hover:bg-[#12633f]",
    secondary: "border border-ink/10 bg-white text-ink hover:border-green/30",
  };

  return (
    <button className={`${styles} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function LinkButton({
  children,
  href,
  variant = "primary",
  className = "",
  ...props
}: LinkButtonProps) {
  const variants = {
    primary: "bg-green text-white hover:bg-[#12633f]",
    secondary: "border border-ink/10 bg-white text-ink hover:border-green/30",
  };

  return (
    <Link
      href={href}
      className={`${styles} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </Link>
  );
}
