"use client";
/**
 * A switch between a few choices ("Day | Week", Main | Assistant). The chosen one is marked by
 * a white "window" that slides over to it. An option can have an icon next to its word, or (iconOnly)
 * just the icon, with the word as its name and tooltip.
 */
import type { CSSProperties } from "react";
import { Icon, type IconName } from "./icons";

type Option<T extends string> = { value: T; label: string; icon?: IconName; iconOnly?: boolean };

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const width = 100 / options.length;
  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid rounded-[9px] bg-fill p-0.5 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {/* The sliding window, under the labels. */}
      <span
        aria-hidden
        className="absolute top-0.5 bottom-0.5 start-0.5 translate-x-(--slide) rounded-[7px] bg-thumb shadow-[0_1px_3px_rgb(0_0_0/0.12)] transition-transform duration-200 ease-out motion-reduce:transition-none rtl:-translate-x-(--slide)"
        // --slide: the window moves toward the end of the row (right in English, left in Hebrew).
        style={{ width: `calc((100% - 4px) * ${width / 100})`, "--slide": `${index * 100}%` } as CSSProperties}
      />
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            aria-label={o.iconOnly ? o.label : undefined}
            title={o.iconOnly ? o.label : undefined}
            onClick={() => onChange(o.value)}
            className={`sd-press relative z-10 flex h-[1.875rem] items-center justify-center gap-1.5 rounded-[7px] px-2 text-sm ${
              active ? "font-semibold text-ink" : "text-[color-mix(in_srgb,var(--sd-ink-2)_85%,var(--sd-ink))]" /* a little darker: an open menu's shadow can fall on it */
            }`}
          >
            {o.icon && <Icon name={o.icon} size={18} weight={o.iconOnly ? 2.2 : 1.8} />}
            {!o.iconOnly && <span className="sd-press-text">{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
