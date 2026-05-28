import type { ReactNode } from "react";

type InfoTooltipProps = {
  tooltip: string;
  ariaLabel: string;
};

type InfoLabelProps = {
  children: ReactNode;
  tooltip: string;
  ariaLabel: string;
};

export function InfoTooltip({ tooltip, ariaLabel }: InfoTooltipProps) {
  return (
    <span className="info-tooltip">
      <button type="button" className="info-tooltip-trigger" aria-label={ariaLabel} title={tooltip}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 10.2v5.1" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
          <circle cx="12" cy="7.5" r="1" fill="currentColor" />
        </svg>
      </button>
      <span role="tooltip" className="info-tooltip-content">
        {tooltip}
      </span>
    </span>
  );
}

export function InfoLabel({ children, tooltip, ariaLabel }: InfoLabelProps) {
  return (
    <span className="label-with-tooltip">
      <span>{children}</span>
      <InfoTooltip tooltip={tooltip} ariaLabel={ariaLabel} />
    </span>
  );
}