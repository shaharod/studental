"use client";
/**
 * An on/off switch, blue when on, grey when off. Sizes set right here (not in
 * globals.css): phones may hold an old cached stylesheet.
 */
export function Switch({
  on,
  onClick,
  labelledBy,
  disabled,
  title,
  "aria-label": ariaLabel,
}: {
  on: boolean;
  onClick: () => void;
  labelledBy: string;
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={ariaLabel ? undefined : labelledBy}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={onClick}
      style={{
        display: "block",
        position: "relative",
        flex: "none",
        width: 51,
        height: 31,
        borderRadius: 16,
        background: on ? "var(--sd-accent)" : "var(--sd-fill)",
        opacity: disabled ? 0.5 : 1,
        transition: "background-color 150ms",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: 2,
          insetInlineStart: on ? 22 : 2,
          width: 27,
          height: 27,
          borderRadius: 14,
          background: "var(--sd-on-accent)",
          boxShadow: "0 2px 4px rgb(0 0 0 / 0.2)",
          transition: "inset-inline-start 150ms",
        }}
      />
    </button>
  );
}
