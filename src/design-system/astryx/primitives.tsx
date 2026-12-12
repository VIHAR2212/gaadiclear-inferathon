"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, ChevronDown, Info, Lock, X } from "lucide-react";

/**
 * Editorial flat-surface UI primitives powered by GaadiClear RC Paper / Matte Cluster tokens.
 * - Zero box-shadows on static cards
 * - Zero green action buttons (primary CTAs always use --cta-bg / --cta-ink)
 * - Zero font-weight shifts on hover/active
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
      className={`bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl ${className}`}
      {...rest}
    >
      {children}
    </Component>
  );
}

export type AstryxButtonVariant = "primary" | "secondary" | "positive" | "info" | "ghost";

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
    primary: "bg-[var(--cta-bg)] text-[var(--cta-ink)] border border-transparent gc-hover-cta",
    positive: "bg-[var(--cta-bg)] text-[var(--cta-ink)] border border-transparent gc-hover-cta",
    info: "bg-[var(--cta-bg)] text-[var(--cta-ink)] border border-transparent gc-hover-cta",
    secondary:
      "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] gc-hover-surface",
    ghost:
      "bg-transparent text-[var(--ink-secondary)] border border-transparent gc-hover-surface gc-hover-ink",
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-[10px] text-sm font-medium whitespace-nowrap shrink-0 transition-[background-color,color,opacity] duration-150 disabled:opacity-45 disabled:cursor-not-allowed ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  ariaLabel?: string;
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
      } items-center gap-0.5 p-[3px] rounded-[9px] bg-[var(--bg-subtle)] border border-[var(--border)]`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.ariaLabel}
            onClick={() => onChange(option.value)}
            className={`${fullWidth ? "flex-1 justify-center" : ""} ${
              size === "xs"
                ? "h-[26px] px-2 text-[12px]"
                : "min-h-[36px] px-3 py-1 text-xs sm:text-sm"
            } inline-flex items-center rounded-[6px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              active
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border)]"
                : "text-[var(--ink-secondary)] border border-transparent gc-hover-ink"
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
      rail: "border-l-[var(--ok-ink)]",
      text: "text-[var(--ok-ink)]",
      Icon: Check,
    },
    warning: {
      rail: "border-l-[var(--warn-ink)]",
      text: "text-[var(--warn-ink)]",
      Icon: AlertTriangle,
    },
    danger: {
      rail: "border-l-[var(--danger-ink)]",
      text: "text-[var(--danger-ink)]",
      Icon: X,
    },
    info: {
      rail: "border-l-[var(--ink-primary)]",
      text: "text-[var(--ink-primary)]",
      Icon: Info,
    },
  }[tone];

  const Icon = styles.Icon;

  return (
    <div
      role={role}
      className={`rounded-xl border border-[var(--border)] border-l-[3px] ${styles.rail} bg-[var(--bg-surface)] px-3.5 py-3 flex items-start gap-2.5`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${styles.text}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <div className={`text-[13px] font-semibold ${styles.text}`}>{title}</div>}
        <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-relaxed">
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
  hideIndex?: boolean;
  showGreenDot?: boolean;
  disabled?: boolean;
  disabledTooltip?: string;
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
  const gridColsClass =
    steps.length === 5
      ? "grid-cols-5"
      : steps.length === 3
      ? "grid-cols-3"
      : "grid-cols-4";

  // Zone 3: Flush full-width underline tab strip with 2.5px Signal Ochre active underline
  return (
    <ol
      className={`grid ${gridColsClass} border-b border-[var(--border)]`}
      aria-label="Deal progress"
    >
      {steps.map((step, index) => {
        const isActive = activeStepId ? step.id === activeStepId : false;

        const buttonClasses = step.disabled
          ? "text-[var(--ink-muted)] opacity-60 cursor-not-allowed"
          : isActive
          ? "text-[var(--ink-primary)]"
          : "text-[var(--ink-secondary)] gc-hover-ink";

        const indicator = step.disabled ? (
          <Lock
            className="w-3 h-3 text-amber-500 shrink-0"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        ) : step.hideIndex ? null : !isActive && step.state === "complete" ? (
          <Check
            className="w-3.5 h-3.5 text-[var(--ok-ink)] shrink-0"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        ) : !isActive && step.state === "blocked" ? (
          <Lock
            className="w-3 h-3 text-[var(--danger-ink)] shrink-0"
            strokeWidth={2.25}
            aria-label="Locked"
          />
        ) : (
          <span
            aria-hidden="true"
            className={`font-mono text-[11.5px] font-semibold tabular-nums shrink-0 ${
              isActive ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
            }`}
          >
            {index + 1}
          </span>
        );

        const content = (
          <>
            <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
              {indicator}
              <span className="text-[12px] sm:text-[12.5px] font-medium leading-none">
                {step.label}
              </span>
              {step.showGreenDot && !step.disabled && (
                <span
                  aria-label="Receipt ready"
                  data-testid={`stepper-green-dot-${step.id}`}
                  className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                />
              )}
            </span>
            {isActive && !step.disabled && (
              <span
                aria-hidden="true"
                className="absolute inset-x-1.5 bottom-[-1px] h-[2.5px] rounded-t-full bg-[var(--accent)]"
              />
            )}
          </>
        );

        return (
          <li key={step.id} className="min-w-0">
            {onStepSelect ? (
              <button
                type="button"
                disabled={Boolean(step.disabled)}
                title={step.disabled ? step.disabledTooltip : undefined}
                aria-disabled={step.disabled || undefined}
                data-testid={`stepper-tab-${step.id}`}
                aria-current={isActive ? "step" : undefined}
                onClick={() => {
                  if (step.disabled) return;
                  onStepSelect(step.id);
                }}
                className={`relative w-full flex items-center justify-center px-1 pt-1.5 pb-2.5 min-h-[40px] transition-colors ${buttonClasses}`}
              >
                {content}
              </button>
            ) : (
              <div
                title={step.disabled ? step.disabledTooltip : undefined}
                className={`relative w-full flex items-center justify-center px-1 pt-1.5 pb-2.5 min-h-[40px] ${buttonClasses}`}
              >
                {content}
              </div>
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
  borderless = false,
  children,
}: {
  title: string;
  summaryText?: string;
  defaultOpen?: boolean;
  borderless?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={borderless ? "py-3" : "pt-4 border-t border-[var(--border)]"}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 py-1 text-left rounded-md"
      >
        <div className="min-w-0">
          <span className="text-sm font-medium text-[var(--ink-primary)]">{title}</span>
          {summaryText && (
            <span className="ml-2 text-xs text-[var(--ink-muted)]">{summaryText}</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--ink-muted)] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}
