import type { TextareaHTMLAttributes } from "react";
import "./Field.css";
import "./TextArea.css";

export function TextArea({ invalid = false, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea className={["ui-input", "ui-textarea", className ?? ""].join(" ").trim()} aria-invalid={invalid || undefined} {...rest} />;
}
