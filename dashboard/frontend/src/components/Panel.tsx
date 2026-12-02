import { forwardRef } from 'react';

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const Panel = forwardRef<HTMLDivElement, PanelProps>(
  ({ title, subtitle, children, className = '', onClick, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`panel ${className} ${onClick ? 'cursor-pointer hover:border-bloomberg-accent/50 transition-colors' : ''}`}
        onClick={onClick}
        {...props}
      >
        {(title || subtitle) && (
          <div className="panel-header">
            <div>
              {title && <div className="panel-title">{title}</div>}
              {subtitle && <div className="text-xs text-bloomberg-textMuted font-mono">{subtitle}</div>}
            </div>
          </div>
        )}
        <div className="p-3">{children}</div>
      </div>
    );
  }
);

Panel.displayName = 'Panel';