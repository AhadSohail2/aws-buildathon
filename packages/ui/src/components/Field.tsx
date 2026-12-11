import { ChevronDown } from "lucide-react";
import { useId, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cx } from "../lib/cx";

interface FieldShellProps {
  label: ReactNode;
  /** Hide the label visually (still read by screen readers). */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  /** Red outline without a message (the row already explains the problem). */
  invalid?: boolean;
  /** Green outline, e.g. a city that couriers recognise. */
  valid?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  /** JetBrains Mono for IDs, keys and account numbers. */
  mono?: boolean;
  /** sm: compact rows (city mapping). md: forms. */
  size?: "sm" | "md";
  /** pill: search bars. */
  shape?: "input" | "pill";
  className?: string;
}

function boxClass({
  error,
  valid,
  multiline,
  size = "md",
  shape = "input",
}: {
  error?: ReactNode;
  valid?: boolean;
  multiline?: boolean;
  size?: "sm" | "md";
  shape?: "input" | "pill";
}) {
  return cx(
    "flex w-full gap-2 border bg-field text-ink transition",
    "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
    "has-[input:disabled,select:disabled,textarea:disabled]:opacity-60",
    shape === "pill" ? "rounded-pill" : size === "sm" ? "rounded-segment" : "rounded-input",
    size === "sm" ? "px-3 text-sm" : "px-3.5 text-md",
    multiline ? "items-start py-3" : size === "sm" ? "h-9 items-center" : "h-12 items-center",
    error ? "border-red" : valid ? "border-green" : "border-line",
  );
}

const controlClass =
  "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-mute disabled:cursor-not-allowed";

function useFieldIds(hint?: ReactNode, error?: ReactNode) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return {
    id,
    describedBy: [errorId, hintId].filter(Boolean).join(" ") || undefined,
    hintId,
    errorId,
  };
}

function FieldFrame({
  id,
  label,
  hideLabel,
  hint,
  hintId,
  error,
  errorId,
  className,
  children,
}: {
  id: string;
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  hintId?: string;
  error?: ReactNode;
  errorId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cx("text-sm font-medium text-ink", hideLabel && "sr-only")}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="text-xs font-medium text-red">
          {error}
        </p>
      ) : null}
      {hint ? (
        <div id={hintId} className="text-xs text-mute">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

const affixClass = "flex shrink-0 items-center text-mute [&_svg]:size-4 [&_svg]:stroke-[1.75]";

export type FieldProps = FieldShellProps & Omit<ComponentPropsWithoutRef<"input">, "prefix" | "size">;

/** Text input with label, optional prefix/suffix, hint and error. */
export function Field({
  label,
  hideLabel,
  hint,
  error,
  invalid,
  valid,
  prefix,
  suffix,
  mono,
  size,
  shape,
  className,
  id: idProp,
  ...input
}: FieldProps) {
  const ids = useFieldIds(hint, error);
  const id = idProp ?? ids.id;
  return (
    <FieldFrame id={id} label={label} hideLabel={hideLabel} hint={hint} hintId={ids.hintId} error={error} errorId={ids.errorId} className={className}>
      <div data-field="" className={boxClass({ error: error || invalid, valid, size, shape })}>
        {prefix ? <span className={affixClass}>{prefix}</span> : null}
        <input
          id={id}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cx(controlClass, mono && "font-mono text-base")}
          {...input}
        />
        {suffix ? <span className={affixClass}>{suffix}</span> : null}
      </div>
    </FieldFrame>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export type SelectFieldProps = FieldShellProps &
  Omit<ComponentPropsWithoutRef<"select">, "prefix" | "size"> & {
    options: SelectOption[];
    placeholder?: string;
  };

export function SelectField({
  label,
  hideLabel,
  hint,
  error,
  invalid,
  valid,
  prefix,
  suffix,
  mono,
  size,
  shape,
  className,
  options,
  placeholder,
  id: idProp,
  ...select
}: SelectFieldProps) {
  const ids = useFieldIds(hint, error);
  const id = idProp ?? ids.id;
  return (
    <FieldFrame id={id} label={label} hideLabel={hideLabel} hint={hint} hintId={ids.hintId} error={error} errorId={ids.errorId} className={className}>
      <div data-field="" className={cx(boxClass({ error: error || invalid, valid, size, shape }), "relative")}>
        {prefix ? <span className={affixClass}>{prefix}</span> : null}
        <select
          id={id}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cx(controlClass, "h-full cursor-pointer appearance-none", mono && "font-mono text-base")}
          {...select}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {suffix ? <span className={cx(affixClass, "pointer-events-none")}>{suffix}</span> : null}
        <ChevronDown aria-hidden className="pointer-events-none size-4 shrink-0 stroke-[1.75] text-mute" />
      </div>
    </FieldFrame>
  );
}

export type TextareaFieldProps = FieldShellProps & ComponentPropsWithoutRef<"textarea">;

export function TextareaField({
  label,
  hideLabel,
  hint,
  error,
  invalid,
  valid,
  mono,
  size,
  className,
  rows = 3,
  id: idProp,
  ...textarea
}: TextareaFieldProps) {
  const ids = useFieldIds(hint, error);
  const id = idProp ?? ids.id;
  return (
    <FieldFrame id={id} label={label} hideLabel={hideLabel} hint={hint} hintId={ids.hintId} error={error} errorId={ids.errorId} className={className}>
      <div data-field="" className={boxClass({ error: error || invalid, valid, multiline: true, size })}>
        <textarea
          id={id}
          rows={rows}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cx(controlClass, "resize-y", mono && "font-mono text-base")}
          {...textarea}
        />
      </div>
    </FieldFrame>
  );
}
