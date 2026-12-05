import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { Spinner } from "./Spinner";
import "./Button.css";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg";

interface CommonProps {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  /** Icon after the label, for "Next >" style buttons. */
  iconEnd?: LucideIcon;
  block?: boolean;
  children?: ReactNode;
}

const iconSize = (size: Size) => (size === "lg" ? 22 : 18);

function classes(variant: Variant, size: Size, block: boolean, extra?: string): string {
  return ["ui-button", `ui-button--${variant}`, `ui-button--${size}`, block ? "ui-button--block" : "", extra ?? ""]
    .filter(Boolean)
    .join(" ");
}

export interface ButtonProps extends CommonProps, Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  loading?: boolean;
}

/** Large, clear buttons. While loading, the label stays and a spinner appears. */
export function Button({
  variant = "primary", size = "md", icon: Icon, iconEnd: IconEnd, block = false, loading = false, children, className, disabled, type = "button", ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes(variant, size, block, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={18} /> : Icon && <Icon aria-hidden="true" size={iconSize(size)} />}
      {children && <span>{children}</span>}
      {IconEnd && <IconEnd aria-hidden="true" size={iconSize(size)} />}
    </button>
  );
}

export interface ButtonLinkProps extends CommonProps, Omit<LinkProps, "children" | "className"> {
  className?: string;
}

/** A link that looks like a button (navigates; never submits). */
export function ButtonLink({ variant = "secondary", size = "md", icon: Icon, iconEnd: IconEnd, block = false, children, className, ...rest }: ButtonLinkProps) {
  return (
    <Link className={classes(variant, size, block, className)} viewTransition {...rest}>
      {Icon && <Icon aria-hidden="true" size={iconSize(size)} />}
      {children && <span>{children}</span>}
      {IconEnd && <IconEnd aria-hidden="true" size={iconSize(size)} />}
    </Link>
  );
}
