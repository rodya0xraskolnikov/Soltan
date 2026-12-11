"use client";

type LiveOrderFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  step?: string;
  disabled?: boolean;
  suffix?: string;
  compactLabel?: boolean;
  quickActionLabel?: string;
  onQuickAction?: () => void;
};

export function LiveOrderField({
  label,
  value,
  onChange,
  placeholder = "—",
  step = "0.01",
  disabled = false,
  suffix,
  compactLabel = false,
  quickActionLabel,
  onQuickAction,
}: LiveOrderFieldProps) {
  return (
    <label className="live-order-field">
      {!compactLabel || quickActionLabel ? (
        <span className="live-order-field-header">
          <span className={compactLabel ? "sr-only" : undefined}>{label}</span>
          {quickActionLabel && onQuickAction ? (
            <button
              type="button"
              className="live-field-fill-btn"
              onClick={(event) => {
                event.preventDefault();
                onQuickAction();
              }}
            >
              {quickActionLabel}
            </button>
          ) : null}
        </span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
      <div className="live-order-input-wrap">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="decimal"
          placeholder={placeholder}
          type="number"
          step={step}
          disabled={disabled}
        />
        {suffix ? <small>{suffix}</small> : null}
      </div>
    </label>
  );
}
