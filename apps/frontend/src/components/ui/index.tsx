import React from 'react';
import clsx from 'clsx';
import { IconAlert } from '@/components/icons';

// ─── Button ───────────────────────────────────────────────────────────────────

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, className, children, disabled, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-2 font-sans font-medium rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-aegis-accent focus-visible:ring-offset-2 focus-visible:ring-offset-aegis-bg disabled:opacity-40 disabled:cursor-not-allowed';
    const variants = {
      primary: 'bg-aegis-accent text-white hover:bg-aegis-accentDim active:scale-[0.98]',
      ghost: 'bg-transparent text-aegis-textMuted hover:bg-aegis-border hover:text-aegis-text',
      danger: 'bg-risk-critical/20 text-risk-critical hover:bg-risk-critical/30 border border-risk-critical/30',
    };
    const sizes = {
      sm: 'px-3 py-1.5 text-xs',
      md: 'px-4 py-2 text-sm',
      lg: 'px-6 py-3 text-base',
    };
    return (
      <button
        ref={ref}
        className={clsx(base, variants[variant], sizes[size], className)}
        disabled={disabled || loading}
        aria-busy={loading}
        {...props}
      >
        {loading && <Spinner size="sm" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

// ─── Badge ────────────────────────────────────────────────────────────────────

interface BadgeProps {
  children: React.ReactNode;
  className?: string;
}

export function Badge({ children, className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-medium uppercase tracking-wider border',
        className
      )}
    >
      {children}
    </span>
  );
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Spinner({ size = 'md', className }: SpinnerProps) {
  const sizes = { sm: 'w-3.5 h-3.5', md: 'w-5 h-5', lg: 'w-7 h-7' };
  return (
    <svg
      className={clsx('animate-spin text-aegis-accent', sizes[size], className)}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={clsx(
        'animate-pulse rounded-md bg-aegis-border/60',
        className
      )}
      aria-hidden="true"
    />
  );
}

// ─── Divider ─────────────────────────────────────────────────────────────────

export function Divider({ className }: { className?: string }) {
  return <hr className={clsx('border-aegis-border', className)} />;
}

// ─── EmptyState ───────────────────────────────────────────────────────────────

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 px-6 text-center">
      {icon && <div className="text-aegis-muted text-3xl">{icon}</div>}
      <p className="text-aegis-text font-sans font-medium text-sm">{title}</p>
      {description && <p className="text-aegis-textMuted text-xs leading-relaxed">{description}</p>}
      {action}
    </div>
  );
}

// ─── ErrorMessage ─────────────────────────────────────────────────────────────

interface ErrorMessageProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorMessage({ message, onRetry }: ErrorMessageProps) {
  return (
    <div className="rounded-lg border border-risk-critical/30 bg-risk-critical/10 p-4 flex flex-col gap-2" role="alert">
      <div className="flex items-center gap-2">
        <IconAlert className="w-4 h-4 text-risk-critical flex-shrink-0" />
        <p className="text-risk-critical text-xs font-mono">{message}</p>
      </div>
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

// ─── Tooltip ─────────────────────────────────────────────────────────────────

interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
}

export function Tooltip({ content, children }: TooltipProps) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-[220px] rounded-lg bg-aegis-card border border-aegis-border px-3 py-2 text-xs text-aegis-text shadow-xl opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 z-50"
      >
        {content}
      </span>
    </span>
  );
}
