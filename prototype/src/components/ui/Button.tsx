import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import "./ui.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
};

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn btn--primary",
  secondary: "btn btn--secondary",
  ghost: "btn btn--ghost",
  danger: "btn btn--danger",
};

/**
 * Verb-first action button (UX-SPEC §7 Button spec). Variants map 1:1 onto
 * the four documented visual treatments; state styling (hover/focus-visible/
 * active/disabled) lives in `ui.css`. React 19 accepts `ref` as a plain prop
 * — no `forwardRef` needed.
 */
export function Button({
  variant = "primary",
  className,
  children,
  ref,
  ...rest
}: ButtonProps) {
  const classes = [VARIANT_CLASS[variant], className].filter(Boolean).join(" ");
  return (
    <button type="button" ref={ref} className={classes} {...rest}>
      {children}
    </button>
  );
}
