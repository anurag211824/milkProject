import type { InputHTMLAttributes } from "react";
import "./Field.css";

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export function TextInput({ invalid = false, className, ...rest }: TextInputProps) {
  return <input className={["ui-input", className ?? ""].join(" ").trim()} aria-invalid={invalid || undefined} {...rest} />;
}
