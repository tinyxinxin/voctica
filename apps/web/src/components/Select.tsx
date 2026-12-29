import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon.js";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface BaseProps {
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

interface SingleProps extends BaseProps {
  multiple?: false;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  options: SelectOption[];
  /** Allow clearing to null (renders a leading empty option). */
  nullable?: boolean;
  emptyOptionLabel?: string;
}

interface MultiProps extends BaseProps {
  multiple: true;
  value: string[];
  onChange: (value: string[]) => void;
  options: SelectOption[];
}

export type SelectProps = SingleProps | MultiProps;

/**
 * Accessible custom select. Renders a button-like control with its own dropdown
 * so it matches the app's theme instead of the browser's native widget.
 * Handles single and multiple selection, keyboard navigation and outside clicks.
 */
export function Select(props: SelectProps) {
  const { options, className = "", placeholder = "Select…", disabled = false, ariaLabel } = props;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedValues = useMemo<string[]>(() => {
    if (props.multiple) return props.value ?? [];
    return props.value ? [props.value] : [];
  }, [props]);

  const labelFor = useCallback(
    (value: string) => options.find((o) => o.value === value)?.label ?? value,
    [options]
  );

  const summary = useMemo(() => {
    if (selectedValues.length === 0) {
      if (!props.multiple && props.nullable && props.emptyOptionLabel) return props.emptyOptionLabel;
      return placeholder;
    }
    if (props.multiple) {
      if (selectedValues.length === 1) return labelFor(selectedValues[0]);
      return `${labelFor(selectedValues[0])} +${selectedValues.length - 1}`;
    }
    return labelFor(selectedValues[0]);
  }, [selectedValues, options, placeholder, props]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [open]);

  const toggle = (value: string) => {
    if (props.multiple) {
      const cur = props.value ?? [];
      props.onChange(cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]);
    } else {
      props.onChange(value);
      setOpen(false);
    }
  };

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (props.multiple) props.onChange([]);
    else props.onChange(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(Math.max(0, options.findIndex((o) => o.value === selectedValues[0])));
      } else if (options[activeIndex]) {
        toggle(options[activeIndex].value);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActiveIndex((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    }
  };

  const isPlaceholder = selectedValues.length === 0;
  const showClear = !disabled && selectedValues.length > 0 && (props.multiple || props.nullable);

  return (
    <div className={`sel ${className}`} ref={rootRef}>
      <button
        type="button"
        className={`sel-trigger ${open ? "is-open" : ""} ${isPlaceholder ? "is-placeholder" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((o) => !o);
          setActiveIndex(Math.max(0, options.findIndex((o) => o.value === selectedValues[0])));
        }}
        onKeyDown={onKeyDown}
      >
        <span className="sel-value">{summary}</span>
        {showClear && (
          <span className="sel-clear" role="button" aria-label="Clear" onClick={clear}>
            <Icon name="x" size={13} />
          </span>
        )}
        <Icon name="chevronDown" size={15} className="sel-caret" />
      </button>

      {open && (
        <div className="sel-menu" role="listbox" aria-multiselectable={props.multiple || undefined}>
          {!props.multiple && props.nullable && (
            <div
              role="option"
              aria-selected={!props.value}
              className={`sel-option ${!props.value ? "is-selected" : ""}`}
              onClick={() => {
                props.onChange(null);
                setOpen(false);
              }}
            >
              <span>{props.emptyOptionLabel ?? placeholder}</span>
            </div>
          )}
          {options.map((opt, i) => {
            const selected = selectedValues.includes(opt.value);
            return (
              <div
                key={opt.value}
                role="option"
                aria-selected={selected}
                aria-disabled={opt.disabled || undefined}
                className={`sel-option ${selected ? "is-selected" : ""} ${i === activeIndex ? "is-active" : ""} ${opt.disabled ? "is-disabled" : ""}`}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => {
                  if (opt.disabled) return;
                  toggle(opt.value);
                }}
              >
                {props.multiple && <span className={`sel-check ${selected ? "is-on" : ""}`}>{selected && <Icon name="check" size={12} />}</span>}
                <span className="sel-option-label">{opt.label}</span>
                {!props.multiple && selected && <Icon name="check" size={14} className="sel-tick" />}
              </div>
            );
          })}
          {options.length === 0 && <div className="sel-empty">—</div>}
        </div>
      )}
    </div>
  );
}
