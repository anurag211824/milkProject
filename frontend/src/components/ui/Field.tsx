import type { ReactNode } from "react";
import "./Field.css";

export interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string | undefined;
  optional?: boolean;
  children: ReactNode;
}

/** Label above, input, then a hint or a plain-language error that says what to fix. */
export function Field({ label, htmlFor, hint, error, optional = false, children }: FieldProps) {
  return (
    <div className="ui-field" data-invalid={error ? "true" : undefined}>
      <label className="ui-field__label" htmlFor={htmlFor}>
        {label}
        {optional && <span className="ui-field__optional"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p className="ui-field__error" id={`${htmlFor}-error`} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p className="ui-field__hint" id={`${htmlFor}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}
