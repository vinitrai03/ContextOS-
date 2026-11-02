import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'purple' | 'cyan';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  size = 'sm',
  icon,
  className = '',
}) => {
  const sizeStyles = {
    sm: 'px-2.5 py-0.5 text-[10px] gap-1',
    md: 'px-3 py-1 text-xs gap-1.5',
  };

  const dotColors: Record<string, string> = {
    success: 'bg-status-success',
    warning: 'bg-status-warning',
    error: 'bg-status-error',
    info: 'bg-neutral-400',
    purple: 'bg-neutral-300',
    cyan: 'bg-status-success',
    default: 'bg-neutral-400',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full font-mono uppercase tracking-widest border border-border bg-surface-hover/80 text-text-secondary select-none ${sizeStyles[size]} ${className}`}
    >
      {icon ? (
        icon
      ) : variant !== 'default' ? (
        <span className={`w-1.5 h-1.5 rounded-full ${dotColors[variant] || 'bg-neutral-400'}`} />
      ) : null}
      <span>{children}</span>
    </span>
  );
};

export default Badge;
