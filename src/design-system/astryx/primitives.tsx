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
      className={`bg-[var(--ax-surface)] border border-[var(--ax-border)] rounded-xl shadow-[0_1px_2px_rgba(23,25,28,0.04)] ${className}`}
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
      "bg-[var(--ax-accent)] text-[var(--ax-accent-fg)] hover:bg-[var(--ax-accent-hover)] border border-transparent",
    secondary:
      "bg-[var(--ax-surface)] text-[var(--ax-text-primary)] hover:bg-[var(--ax-surface-hover)] border border-[var(--ax-border)]",
    positive:
      "bg-[var(--ax-positive)] text-white hover:opacity-90 border border-transparent",
    ghost:
      "bg-transparent text-[var(--ax-text-secondary)] hover:text-[var(--ax-text-primary)] hover:bg-[var(--ax-surface-subtle)] border border-transparent",
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ax-canvas)] ${variantClasses[variant]} ${className}`}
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
            } inline-flex items-center rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
              active
                ? "bg-[var(--ax-surface)] text-[var(--ax-text-primary)] shadow-sm border border-[var(--ax-border)]"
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

export function AstryxStepper({
  steps,
  activeStepId,
  onStepSelect,
}: {
  steps: readonly StepperItem[];
  activeStepId?: string;
  onStepSelect?: (stepId: string) => void;
}) {
  return (
    <ol
      className="grid grid-cols-2 sm:grid-cols-4 gap-x-2.5 gap-y-2 sm:gap-3"
      aria-label="Deal progress"
    >
      {steps.map((step, index) => {
        const isActive = activeStepId ? step.id === activeStepId : false;

        const indicatorColor = isActive
          ? "text-[var(--ax-text-primary)]"
          : step.state === "complete"
          ? "text-[var(--ax-positive)]"
          : step.state === "blocked"
          ? "text-[var(--ax-danger)]"
          : step.state === "current"
          ? "text-[var(--ax-text-primary)]"
          : "text-[var(--ax-text-muted)]";

        const barColor = isActive
          ? step.state === "blocked"
            ? "bg-[var(--ax-danger)]"
            : "bg-[var(--ax-accent)]"
          : step.state === "complete"
          ? "bg-[var(--ax-positive)]"
          : step.state === "blocked"
          ? "bg-[var(--ax-danger)]"
          : step.state === "current"
          ? "bg-[var(--ax-text-primary)]"
          : "bg-[var(--ax-border)]";

        const inner = (
          <>
            <div
              className={`h-[3px] w-full rounded-full mb-1.5 transition-colors ${barColor} ${
                isActive ? "opacity-100" : "opacity-80"
              }`}
            />
            <div
              className={`flex items-center gap-1.5 text-xs ${
                isActive ? "font-bold" : "font-semibold"
              } ${indicatorColor}`}
            >
              {step.state === "complete" ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[var(--ax-positive)]" aria-hidden="true" />
              ) : step.state === "blocked" ? (
                <XCircle className="w-3.5 h-3.5 shrink-0 text-[var(--ax-danger)]" aria-hidden="true" />
              ) : (
                <span className="font-mono text-[11px] opacity-80 shrink-0 tabular-nums">
                  {index + 1}.
                </span>
              )}
              <span className="truncate">{step.label}</span>
            </div>
          </>
        );

        return (
          <li key={step.id} className="min-w-0">
            {onStepSelect ? (
              <button
                type="button"
                aria-current={isActive ? "step" : undefined}
                onClick={() => onStepSelect(step.id)}
                className={`w-full text-left rounded-lg px-2 py-1.5 -mx-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                  isActive
                    ? "bg-[var(--ax-surface-subtle)]"
                    : "hover:bg-[var(--ax-surface-subtle)]"
                }`}
              >
                {inner}
              </button>
            ) : (
              inner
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
