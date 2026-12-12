"use client";

import { Check, ChevronDown } from "lucide-react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../lib/cx";
import { moveFocus, usePopover, useWhenPlaced } from "../lib/use-popover";

export interface SelectItem<V extends string = string> {
  value: V;
  label: string;
  /** Small text on the right, e.g. a count. */
  hint?: ReactNode;
  /** Shown before the label (swatch, badge). */
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SelectProps<V extends string = string> {
  label: string;
  /** Hide the label visually (filters); still read by screen readers. */
  hideLabel?: boolean;
  value: V;
  options: Array<SelectItem<V>>;
  onValueChange: (value: V) => void;
  /** Text when the value matches no option. */
  placeholder?: string;
  /** Posts the value with a surrounding <form>. */
  name?: string;
  size?: "sm" | "md";
  disabled?: boolean;
  error?: ReactNode;
  hint?: ReactNode;
  className?: string;
  /** Classes for the button (width etc.). */
  buttonClassName?: string;
}

/**
 * Styled single-choice dropdown (ARIA listbox). Use instead of the native
 * <select> wherever the open list should match the design.
 */
export function Select<V extends string = string>({
  label,
  hideLabel,
  value,
  options,
  onValueChange,
  placeholder = "Choose…",
  name,
  size = "md",
  disabled,
  error,
  hint,
  className,
  buttonClassName,
}: SelectProps<V>) {
  const { open, setOpen, close, placed, style, root, trigger, panel } = usePopover({ matchWidth: true });
  const id = useId();
  const typed = useRef({ text: "", at: 0 });
  const current = options.find((o) => o.value === value);
  const optionEls = () => [...(panel.current?.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])') ?? [])];

  useWhenPlaced(open, placed, () => {
    const els = optionEls();
    (els.find((el) => el.dataset.value === value) ?? els[0])?.focus();
  });

  const choose = (v: V) => {
    close();
    if (v !== value) onValueChange(v);
  };

  // Type a few letters to jump to an option.
  const typeAhead = (key: string) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + key.toLowerCase(), at: now };
    optionEls()
      .find((el) => el.textContent?.trim().toLowerCase().startsWith(typed.current.text))
      ?.focus();
  };

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") setOpen(false);
    else if (moveFocus(optionEls(), e.key)) e.preventDefault();
    else if (e.key.length === 1 && /\S/.test(e.key)) typeAhead(e.key);
  };

  return (
    <div ref={root} className={cx("flex flex-col gap-1.5", className)}>
      <span id={`${id}-label`} className={cx("text-sm font-medium text-ink", hideLabel && "sr-only")}>
        {label}
      </span>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cx(
          "flex w-full items-center gap-2 border bg-field text-start text-ink transition",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          "hover:border-mute/50 disabled:cursor-not-allowed disabled:opacity-60",
          size === "sm" ? "h-9 rounded-segment px-3 text-sm" : "h-11 rounded-input px-3.5 text-md",
          error ? "border-red" : open ? "border-ink" : "border-line",
          buttonClassName,
        )}
      >
        {current?.icon ? <span aria-hidden className="flex shrink-0">{current.icon}</span> : null}
        <span id={`${id}-value`} className={cx("min-w-0 flex-1 truncate", !current && "text-mute")}>
          {current?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden className={cx("size-4 shrink-0 stroke-[1.75] text-mute transition-transform", open && "rotate-180")} />
      </button>
      {error ? <p className="text-xs font-medium text-red">{error}</p> : null}
      {hint ? <div className="text-xs text-mute">{hint}</div> : null}
      {open
        ? createPortal(
            <div
              ref={panel}
              id={`${id}-list`}
              role="listbox"
              aria-labelledby={`${id}-label`}
              onKeyDown={onListKey}
              style={style}
              className="z-[100] overflow-y-auto overscroll-contain rounded-row border border-line bg-card p-1.5 text-ink shadow-pop"
            >
              {options.map((o) => {
                const selected = o.value === value;
                return (
                  <div
                    key={o.value}
                    role="option"
                    data-value={o.value}
                    aria-selected={selected}
                    aria-disabled={o.disabled || undefined}
                    tabIndex={-1}
                    onClick={() => !o.disabled && choose(o.value)}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && !o.disabled) {
                        e.preventDefault();
                        choose(o.value);
                      }
                    }}
                    className={cx(
                      "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-input px-2.5 py-1.5 text-sm outline-none transition-colors",
                      o.disabled ? "cursor-not-allowed text-mute/60" : "hover:bg-sand/70 focus-visible:bg-sand/70",
                      selected && "font-semibold",
                    )}
                  >
                    {o.icon ? <span aria-hidden className="flex shrink-0">{o.icon}</span> : null}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.hint !== undefined ? <span className="font-mono text-xs text-mute">{o.hint}</span> : null}
                    <Check aria-hidden className={cx("size-4 shrink-0 text-green", !selected && "invisible")} />
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
