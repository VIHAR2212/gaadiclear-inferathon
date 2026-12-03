"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, XCircle } from "lucide-react";

/**
 * Swizzled Astryx UI Primitives
 * Built on Astryx's open-internals philosophy: composable, accessible,
 * zero styling lock-in, and powered by paint-time CSS custom properties (--ax-*).
 */

export function AstryxSurface({
  children,
  className = "",
  as: Component = "div",
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  as?: "div" | "section" | "article" | "aside";
}) {
  return (
    <Component
      className={`gc-glass-surface border rounded-2xl ${className}`}
      {...rest}
    >
      {children}
    </Component>
  );
}

export type AstryxButtonVariant = "primary" | "secondary" | "positive" | "ghost";

export function AstryxButton({
  variant = "primary",
  className = "",
  children,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: AstryxButtonVariant;
}) {
  const variantClasses: Record<AstryxButtonVariant, string> = {
    primary:
      "bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-600 text-[#021810] border border-emerald-300/35 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.5),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 hover:-translate-y-[0.5px]",
    secondary:
      "bg-[var(--ax-surface-subtle)] text-[var(--ax-text-primary)] hover:bg-[var(--ax-surface-hover)] border border-[var(--ax-border-strong)]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-emerald-500/35",
    positive:
      "bg-gradient-to-b from-emerald-500 to-teal-600 text-white border border-emerald-300/30 shadow-[0_8px_22px_-6px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-105 hover:-translate-y-[0.5px]",
    ghost:
      "bg-transparent text-[var(--ax-text-secondary)] hover:text-[var(--ax-text-primary)] hover:bg-[var(--ax-surface-subtle)] border border-transparent",
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ax-canvas)] ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function AstryxSegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  size = "sm",
  fullWidth = false,
}: {
  ariaLabel: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: "xs" | "sm";
  fullWidth?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`${
        fullWidth ? "flex w-full" : "inline-flex"
      } items-center gap-1 p-1 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)]`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`${fullWidth ? "flex-1 justify-center" : ""} ${
              size === "xs"
                ? "min-h-[34px] px-2.5 py-1 text-xs"
                : "min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs sm:text-sm"
            } inline-flex items-center rounded-lg font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
              active
                ? "bg-[var(--ax-surface)] text-[var(--ax-text-primary)] shadow-[0_1px_3px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.08)] border border-[var(--ax-border-strong)]"
                : "text-[var(--ax-text-secondary)] hover:text-[var(--ax-text-primary)] border border-transparent"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function AstryxBanner({
  tone,
  title,
  description,
  role = "status",
}: {
  tone: "positive" | "warning" | "danger" | "info";
  title?: string;
  description: string;
  role?: "status" | "alert";
}) {
  const styles = {
    positive: {
      bg: "bg-[var(--ax-positive-subtle)]",
      text: "text-[var(--ax-positive)]",
      Icon: CheckCircle2,
    },
    warning: {
      bg: "bg-[var(--ax-warning-subtle)]",
      text: "text-[var(--ax-warning)]",
      Icon: AlertTriangle,
    },
    danger: {
      bg: "bg-[var(--ax-danger-subtle)]",
      text: "text-[var(--ax-danger)]",
      Icon: XCircle,
    },
    info: {
      bg: "bg-[var(--ax-surface-subtle)]",
      text: "text-[var(--ax-text-secondary)]",
      Icon: Info,
    },
  }[tone];

  const Icon = styles.Icon;

  return (
    <div
      role={role}
      className={`rounded-xl border border-[var(--ax-border)] px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-start gap-2.5 sm:gap-3 ${styles.bg}`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${styles.text}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <div className={`text-sm font-semibold ${styles.text}`}>{title}</div>}
        <p className="text-xs sm:text-sm text-[var(--ax-text-primary)] leading-relaxed">
          {description}
        </p>
      </div>
    </div>
  );
}

export interface StepperItem {
  id: string;
  label: string;
  state: "complete" | "current" | "blocked" | "upcoming";
}

export function AstryxStepper({ steps }: { steps: readonly StepperItem[] }) {
  return (
    <ol
      className="grid grid-cols-2 sm:flex sm:items-center gap-3 sm:gap-0"
      aria-label="Deal progress"
    >
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const nodeClass =
          step.state === "complete"
            ? "bg-emerald-500 text-[#021810] border-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.55)]"
            : step.state === "blocked"
            ? "bg-rose-500/20 text-rose-400 border-rose-500/80 shadow-[0_0_12px_rgba(244,63,94,0.4)]"
            : step.state === "current"
            ? "bg-emerald-500/15 text-[var(--ax-accent)] border-emerald-400/75 shadow-[0_0_12px_rgba(16,185,129,0.3)]"
            : "bg-[var(--ax-surface-subtle)] text-[var(--ax-text-muted)] border-[var(--ax-border-strong)]";

        const labelClass =
          step.state === "complete"
            ? "text-[var(--ax-positive)]"
            : step.state === "blocked"
            ? "text-[var(--ax-danger)]"
            : step.state === "current"
            ? "text-[var(--ax-text-primary)]"
            : "text-[var(--ax-text-muted)]";

        const connectorClass =
          step.state === "complete"
            ? "bg-gradient-to-r from-emerald-400 to-emerald-500/70 shadow-[0_0_8px_rgba(16,185,129,0.4)]"
            : step.state === "blocked"
            ? "bg-gradient-to-r from-rose-500/70 to-[var(--ax-border)]"
            : "bg-[var(--ax-border)]";

        return (
          <li
            key={step.id}
            className={`min-w-0 flex items-center ${isLast ? "sm:shrink-0" : "sm:flex-1"}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center justify-center w-6 h-6 rounded-full border text-[11px] font-mono font-bold tabular-nums shrink-0 transition-all duration-200 ${nodeClass}`}
              >
                {step.state === "complete" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                ) : step.state === "blocked" ? (
                  <XCircle className="w-3.5 h-3.5 stroke-[2.25]" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={`text-xs font-semibold truncate whitespace-nowrap transition-colors ${labelClass}`}
              >
                {step.label}
              </span>
            </div>

            {!isLast && (
              <div
                aria-hidden="true"
                className={`hidden sm:block h-[2px] flex-1 mx-2.5 rounded-full transition-all duration-200 ${connectorClass}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function AstryxDisclosure({
  title,
  summaryText,
  defaultOpen = false,
  children,
}: {
  title: string;
  summaryText?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="pt-5 border-t border-[var(--ax-border)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 py-1 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] rounded-md"
      >
        <div className="min-w-0">
          <span className="text-sm font-semibold text-[var(--ax-text-primary)]">{title}</span>
          {summaryText && (
            <span className="ml-2 text-xs text-[var(--ax-text-muted)]">{summaryText}</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--ax-text-muted)] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}
